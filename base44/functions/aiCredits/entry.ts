import { createClientFromRequest } from 'npm:@base44/sdk@0.8.71';
import {
  PLAN_DEFAULT_ALLOWANCES,
  currentCycleKey,
  ensureFeaturePricing,
  ensureSchoolWallet,
  getWalletAvailable,
  toArray,
  todayLagos,
} from '../../shared/aiCredits.ts';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';
import { fetchAllRows } from '../../shared/feeHelpers.ts';
import {
  currentMonthKey,
  getBase44CreditCostUsd,
  getBase44MonthlyQuota,
} from '../../shared/base44Usage.ts';

async function isSchoolAdminFor(svc: any, schoolId: string, user: any): Promise<boolean> {
  if (user.role === 'admin') return true;
  const userSchoolId = user.school_id || user.data?.school_id;
  const userAppRole = user.app_role || user.data?.app_role;
  if (userAppRole === 'admin' && userSchoolId === schoolId) return true;

  const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = schools[0];
  if (!school) return false;
  if (school.created_by_id && school.created_by_id === user.id) return true;
  const email = String(user.email || '').trim().toLowerCase();
  if (email && String(school.owner_email || '').trim().toLowerCase() === email) return true;

  const admins = toArray(
    await svc.entities.SchoolAdmin.filter({ school_id: schoolId, status: 'active' }).catch(() => [])
  );
  return admins.some(
    (a: any) =>
      a.user_id === user.id || (email && String(a.email || '').trim().toLowerCase() === email)
  );
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();
    const isPlatformAdmin = user.role === 'admin';

    // ── SCHOOL ADMIN ENDPOINTS ──────────────────────────────────────────────
    if (
      action === 'school_overview' ||
      action === 'update_school_defaults' ||
      action === 'update_teacher_allowance' ||
      action === 'request_topup'
    ) {
      const schoolId = String(body.school_id || user.school_id || user.data?.school_id || '').trim();
      if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });
      const allowed = await isSchoolAdminFor(svc, schoolId, user);
      if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

      const wallet = await ensureSchoolWallet(svc, schoolId);

      if (action === 'school_overview') {
        const [pricing, teachers, allowances, txs] = await Promise.all([
          ensureFeaturePricing(svc),
          svc.entities.Teacher.filter({ school_id: schoolId }).then(toArray).catch(() => []),
          svc.entities.AiTeacherAllowance.filter({ school_id: schoolId }).then(toArray).catch(() => []),
          svc.entities.AiCreditTransaction.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        ]);

        const cycleKey = currentCycleKey(wallet.cycle_start);
        const today = todayLagos();
        const activeTeachers = teachers.filter((t: any) => !t.is_archived);
        const allowanceByTeacher = new Map(allowances.map((a: any) => [a.teacher_id, a]));

        const sortedTxs = [...txs].sort((a: any, b: any) =>
          String(b.created_date || '').localeCompare(String(a.created_date || ''))
        );
        const cycleDeductions = sortedTxs.filter(
          (t: any) => t.type === 'deduction' && t.status === 'settled' && (!t.cycle_key || t.cycle_key === cycleKey)
        );

        // Usage by teacher
        const usageByTeacher = activeTeachers.map((t: any) => {
          const ov = allowanceByTeacher.get(t.id);
          const mine = cycleDeductions.filter(
            (tx: any) =>
              tx.teacher_id === t.id ||
              (t.email && String(tx.teacher_email || '').toLowerCase() === String(t.email).toLowerCase())
          );
          const usedToday = mine
            .filter((tx: any) => tx.date_key === today)
            .reduce((s: number, tx: any) => s + (Number(tx.credits) || 0), 0);
          const usedCycle = mine.reduce((s: number, tx: any) => s + (Number(tx.credits) || 0), 0);
          return {
            teacher_id: t.id,
            full_name: t.full_name || 'Teacher',
            email: t.email || '',
            ai_enabled: ov ? ov.ai_enabled !== false : true,
            daily_limit:
              ov && typeof ov.daily_credit_limit === 'number'
                ? ov.daily_credit_limit
                : Number(wallet.default_teacher_daily_limit ?? 15),
            monthly_limit:
              ov && typeof ov.monthly_credit_limit === 'number'
                ? ov.monthly_credit_limit
                : Number(wallet.default_teacher_monthly_limit ?? 100),
            allocated_bonus_credits: Number(ov?.allocated_bonus_credits || 0),
            used_today: usedToday,
            used_cycle: usedCycle,
            generations: mine.length,
          };
        });

        // Usage by feature
        const featureMap = new Map<string, { feature_key: string; label: string; credits: number; count: number }>();
        for (const tx of cycleDeductions) {
          const k = tx.feature_key || 'other';
          const prev = featureMap.get(k) || {
            feature_key: k,
            label: tx.feature_label || k,
            credits: 0,
            count: 0,
          };
          prev.credits += Number(tx.credits) || 0;
          prev.count += 1;
          featureMap.set(k, prev);
        }

        const totalPool = (Number(wallet.monthly_allowance) || 0) + (Number(wallet.purchased_credits) || 0);
        const used = Number(wallet.used_credits) || 0;
        const available = getWalletAvailable(wallet);
        const pct = totalPool > 0 ? Math.min(100, Math.round((used / totalPool) * 100)) : 0;

        return Response.json({
          wallet: { ...wallet, available_credits: available, usage_percent: pct },
          pricing,
          usage_by_teacher: usageByTeacher.sort((a: any, b: any) => b.used_cycle - a.used_cycle),
          usage_by_feature: Array.from(featureMap.values()).sort((a, b) => b.credits - a.credits),
          transactions: sortedTxs.slice(0, 100),
        });
      }

      if (action === 'update_school_defaults') {
        if (user.role !== 'admin') {
          const blocked = await requireSchoolFeature(svc, schoolId, 'aiTeacherAllowances', 'Per-teacher AI allowances');
          if (blocked) return blocked;
        }
        const daily = Math.max(0, Number(body.default_teacher_daily_limit) || 0);
        const monthly = Math.max(0, Number(body.default_teacher_monthly_limit) || 0);
        const updated = await svc.entities.AiWallet.update(wallet.id, {
          default_teacher_daily_limit: daily,
          default_teacher_monthly_limit: monthly,
        });
        return Response.json({ success: true, wallet: updated });
      }

      if (action === 'update_teacher_allowance') {
        if (user.role !== 'admin') {
          const blocked = await requireSchoolFeature(svc, schoolId, 'aiTeacherAllowances', 'Per-teacher AI allowances');
          if (blocked) return blocked;
        }
        const teacherId = String(body.teacher_id || '').trim();
        if (!teacherId) return Response.json({ error: 'teacher_id is required' }, { status: 400 });

        const rows = toArray(
          await svc.entities.AiTeacherAllowance.filter({
            school_id: schoolId,
            teacher_id: teacherId,
          }).catch(() => [])
        );
        const payload = {
          school_id: schoolId,
          teacher_id: teacherId,
          teacher_name: String(body.teacher_name || '').trim(),
          teacher_email: String(body.teacher_email || '').trim(),
          ai_enabled: body.ai_enabled !== false,
          daily_credit_limit: Math.max(0, Number(body.daily_credit_limit) || 0),
          monthly_credit_limit: Math.max(0, Number(body.monthly_credit_limit) || 0),
          allocated_bonus_credits: Math.max(0, Number(body.allocated_bonus_credits) || 0),
        };
        const saved = rows[0]
          ? await svc.entities.AiTeacherAllowance.update(rows[0].id, payload)
          : await svc.entities.AiTeacherAllowance.create(payload);

        return Response.json({ success: true, allowance: saved });
      }

      if (action === 'request_topup') {
        const requestedCredits = Math.max(50, Math.min(10000, Number(body.credits) || 200));
        const note = String(body.note || '').trim().slice(0, 300);
        const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
        const schoolName = schools[0]?.name || schoolId;

        await svc.entities.AuditLog.create({
          school_id: schoolId,
          actor_email: user.email || '',
          action: 'AI_TOPUP_REQUEST',
          target_type: 'AiWallet',
          target_id: wallet.id,
          details: `${schoolName} requested a top-up of ${requestedCredits} AI credits${note ? ` — ${note}` : ''}`,
        }).catch(() => {});

        return Response.json({
          success: true,
          message: `Top-up request for ${requestedCredits} credits submitted. A Sqool Pilot platform admin will credit your wallet once confirmed.`,
        });
      }
    }

    // ── PLATFORM SUPER ADMIN ENDPOINTS ──────────────────────────────────────
    if (!isPlatformAdmin) {
      return Response.json({ error: 'Platform administrator access required.' }, { status: 403 });
    }

    if (action === 'platform_overview') {
      const [schools, wallets, pricing, txs, integrationLogs] = await Promise.all([
        fetchAllRows(svc.entities.School, {}).catch(() => []),
        fetchAllRows(svc.entities.AiWallet, {}).catch(() => []),
        ensureFeaturePricing(svc),
        fetchAllRows(svc.entities.AiCreditTransaction, {}).catch(() => []),
        svc.entities.WorkspaceIntegrationLog
          ? fetchAllRows(svc.entities.WorkspaceIntegrationLog, {}).catch(() => [])
          : Promise.resolve([]),
      ]);

      const walletBySchool = new Map(wallets.map((w: any) => [w.school_id, w]));
      const schoolMap = new Map(schools.map((s: any) => [s.id, s]));
      const sortedTxs = [...txs].sort((a: any, b: any) =>
        String(b.created_date || '').localeCompare(String(a.created_date || ''))
      );

      const settledDeductions = sortedTxs.filter((t: any) => t.type === 'deduction' && t.status === 'settled');
      const totalCreditsUsed = settledDeductions.reduce((s: number, t: any) => s + (Number(t.credits) || 0), 0);
      const totalProviderCostUsd = settledDeductions.reduce(
        (s: number, t: any) => s + (Number(t.est_provider_cost_usd) || 0),
        0
      );
      const totalTopupCredits = sortedTxs
        .filter((t: any) => t.type === 'topup' && t.status === 'settled')
        .reduce((s: number, t: any) => s + (Number(t.credits) || 0), 0);

      // Base44 Workspace Integration Credit usage (current UTC month)
      const monthKey = currentMonthKey();
      const monthlyQuota = getBase44MonthlyQuota();
      const creditCostUsd = getBase44CreditCostUsd();
      const rawMode = (Deno.env.get('AI_PROVIDER') || 'auto').trim().toLowerCase();
      const aiProviderMode = rawMode === 'base44' || rawMode === 'gemini' ? rawMode : 'auto';
      const hasGeminiKey = Boolean((Deno.env.get('GEMINI_API_KEY') || '').trim());

      const sortedLogs = [...integrationLogs].sort((a: any, b: any) =>
        String(b.created_date || '').localeCompare(String(a.created_date || ''))
      );
      const monthLogs = sortedLogs.filter((l: any) => l.month_key === monthKey);

      let monthTotalCredits = 0;
      let monthAiCredits = 0;
      let monthEmailCredits = 0;
      let monthFallbackCount = 0;
      let monthEstCostUsd = 0;

      const perSchoolMap = new Map<string, any>();
      for (const l of monthLogs) {
        const sid = String(l.school_id || 'platform');
        const credits = Number(l.credits_used) || 1;
        const cost = Number(l.est_cost_usd) || credits * creditCostUsd;
        const isAi = l.integration_type === 'invoke_llm';
        const isEmail = l.integration_type === 'send_email';
        const isFallback = Boolean(l.fallback_from_gemini);

        monthTotalCredits += credits;
        if (isAi) monthAiCredits += credits;
        if (isEmail) monthEmailCredits += credits;
        if (isFallback) monthFallbackCount += 1;
        monthEstCostUsd += cost;

        const existing = perSchoolMap.get(sid) || {
          school_id: sid,
          school_name:
            sid === 'platform'
              ? 'Platform / System'
              : schoolMap.get(sid)?.name || sid,
          ai_credits: 0,
          email_credits: 0,
          other_credits: 0,
          total_credits: 0,
          fallback_count: 0,
          est_cost_usd: 0,
          calls: 0,
        };
        if (isAi) existing.ai_credits += credits;
        else if (isEmail) existing.email_credits += credits;
        else existing.other_credits += credits;
        existing.total_credits += credits;
        if (isFallback) existing.fallback_count += 1;
        existing.est_cost_usd += cost;
        existing.calls += 1;
        perSchoolMap.set(sid, existing);
      }

      const perSchoolBase44 = Array.from(perSchoolMap.values())
        .map((row) => ({
          ...row,
          est_cost_usd: Number(row.est_cost_usd.toFixed(4)),
        }))
        .sort((a, b) => b.total_credits - a.total_credits);

      const usagePct =
        monthlyQuota > 0
          ? Number(((monthTotalCredits / monthlyQuota) * 100).toFixed(1))
          : 0;

      const schoolRows = schools.map((s: any) => {
        const w = walletBySchool.get(s.id);
        const schoolTxs = settledDeductions.filter((t: any) => t.school_id === s.id);
        const estCost = schoolTxs.reduce((sum: number, t: any) => sum + (Number(t.est_provider_cost_usd) || 0), 0);
        return {
          school_id: s.id,
          school_name: s.name || 'Unnamed School',
          wallet_id: w?.id || null,
          plan_code: w?.plan_code || 'basic',
          status: w?.status || 'active',
          monthly_allowance: Number(w?.monthly_allowance ?? PLAN_DEFAULT_ALLOWANCES.basic),
          allowance_remaining: Number(w?.allowance_remaining ?? PLAN_DEFAULT_ALLOWANCES.basic),
          purchased_credits: Number(w?.purchased_credits ?? 0),
          used_credits: Number(w?.used_credits ?? 0),
          available_credits: w ? getWalletAvailable(w) : PLAN_DEFAULT_ALLOWANCES.basic,
          cycle_end: w?.cycle_end || null,
          est_provider_cost_usd: Number(estCost.toFixed(4)),
          generations: schoolTxs.length,
        };
      });

      return Response.json({
        pricing,
        schools: schoolRows.sort((a: any, b: any) => b.used_credits - a.used_credits),
        plan_defaults: PLAN_DEFAULT_ALLOWANCES,
        summary: {
          total_schools: schools.length,
          total_credits_used: totalCreditsUsed,
          total_topup_credits: totalTopupCredits,
          total_provider_cost_usd: Number(totalProviderCostUsd.toFixed(4)),
          total_generations: settledDeductions.length,
        },
        transactions: sortedTxs.slice(0, 150).map((t: any) => ({
          ...t,
          school_name: schoolMap.get(t.school_id)?.name || t.school_id,
        })),
        base44_usage: {
          month_key: monthKey,
          monthly_quota: monthlyQuota,
          credit_cost_usd: creditCostUsd,
          ai_provider_mode: aiProviderMode,
          has_gemini_key: hasGeminiKey,
          month_total_credits: monthTotalCredits,
          month_ai_credits: monthAiCredits,
          month_email_credits: monthEmailCredits,
          month_fallback_count: monthFallbackCount,
          month_est_cost_usd: Number(monthEstCostUsd.toFixed(4)),
          usage_pct: usagePct,
          per_school: perSchoolBase44,
          recent_logs: sortedLogs.slice(0, 100).map((l: any) => ({
            ...l,
            school_name:
              l.school_id === 'platform'
                ? 'Platform / System'
                : schoolMap.get(l.school_id)?.name || l.school_id,
          })),
        },
      });
    }

    if (action === 'update_pricing') {
      const featureKey = String(body.feature_key || '').trim();
      const creditCost = Math.max(0, Math.round(Number(body.credit_cost) || 0));
      const estCost = Math.max(0, Number(body.est_provider_cost_usd) || 0);
      const isActive = body.is_active !== false;
      if (!featureKey) return Response.json({ error: 'feature_key is required' }, { status: 400 });

      const rows = toArray(
        await svc.entities.AiFeaturePricing.filter({ feature_key: featureKey }).catch(() => [])
      );
      if (!rows[0]) return Response.json({ error: 'Feature pricing not found' }, { status: 404 });

      const updated = await svc.entities.AiFeaturePricing.update(rows[0].id, {
        credit_cost: creditCost,
        est_provider_cost_usd: estCost,
        is_active: isActive,
      });
      return Response.json({ success: true, pricing: updated });
    }

    if (action === 'allocate_credits') {
      const schoolId = String(body.school_id || '').trim();
      const credits = Number(body.credits) || 0;
      const bucket = body.bucket === 'allowance' ? 'allowance' : 'purchased';
      const note = String(body.note || 'Platform admin credit allocation').trim().slice(0, 300);
      if (!schoolId || credits === 0) {
        return Response.json({ error: 'school_id and non-zero credits are required' }, { status: 400 });
      }

      const wallet = await ensureSchoolWallet(svc, schoolId);
      const patch: Record<string, any> = {};
      if (bucket === 'allowance') {
        patch.allowance_remaining = Math.max(0, (Number(wallet.allowance_remaining) || 0) + credits);
      } else {
        patch.purchased_credits = Math.max(0, (Number(wallet.purchased_credits) || 0) + credits);
      }
      const updated = await svc.entities.AiWallet.update(wallet.id, patch);

      await svc.entities.AiCreditTransaction.create({
        school_id: schoolId,
        type: credits > 0 ? 'topup' : 'adjustment',
        credits,
        status: 'settled',
        cycle_key: currentCycleKey(wallet.cycle_start),
        date_key: todayLagos(),
        note,
      }).catch(() => {});

      return Response.json({ success: true, wallet: updated });
    }

    if (action === 'update_school_wallet') {
      const schoolId = String(body.school_id || '').trim();
      if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });
      const wallet = await ensureSchoolWallet(svc, schoolId);

      const patch: Record<string, any> = {};
      if (body.status === 'active' || body.status === 'paused') {
        patch.status = body.status;
        patch.paused_reason = body.status === 'paused' ? String(body.paused_reason || '').slice(0, 200) : '';
      }
      if (body.plan_code) patch.plan_code = String(body.plan_code).trim();
      if (typeof body.monthly_allowance === 'number') {
        patch.monthly_allowance = Math.max(0, Math.round(body.monthly_allowance));
      }
      if (typeof body.purchased_rollover === 'boolean') {
        patch.purchased_rollover = body.purchased_rollover;
      }

      const updated = await svc.entities.AiWallet.update(wallet.id, patch);
      return Response.json({ success: true, wallet: updated });
    }

    return Response.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal server error' }, { status: 500 });
  }
}
