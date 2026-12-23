import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  computeEffectiveExpiryDate,
  getEffectiveSubStatus,
} from '../../shared/subscriptionGates.ts';
import { isPlatformAdmin } from '../../shared/platform.ts';

const toArray = (r: any): any[] => (Array.isArray(r) ? r : r?.items || []);
const PLAN_ORDER = ['basic', 'pro', 'max'];
const PLAN_LABELS: Record<string, string> = {
  basic: 'Basic',
  pro: 'Pro',
  max: 'Max',
};

const HISTORY_AUDIT_ACTIONS = new Set([
  'SUBSCRIPTION_ACTIVATED',
  'SUBSCRIPTION_APPROVED',
  'SUBSCRIPTION_EXTENDED',
  'SUBSCRIPTION_DOWNGRADE_SCHEDULED',
  'SUBSCRIPTION_DOWNGRADE_CANCELLED',
  'SUBSCRIPTION_DOWNGRADE_APPLIED',
  'REFERRAL_REWARD_APPLIED',
  'REFERRAL_REWARD_BANKED',
]);

async function verifySchoolAdmin(svc: any, user: any, schoolId: string): Promise<boolean> {
  if (isPlatformAdmin(user)) return true;
  if (!user || !schoolId) return false;
  const appRole = user.data?.app_role || user.app_role;
  const callerSchoolId = String(user.data?.school_id || user.school_id || '').trim();
  if (appRole === 'admin' && callerSchoolId === schoolId) return true;

  const school = await svc.entities.School.get(schoolId).catch(() => null);
  if (school && school.created_by_id && school.created_by_id === user.id) return true;

  const admins = toArray(
    await svc.entities.SchoolAdmin.filter({
      school_id: schoolId,
      user_id: user.id,
      status: 'active',
    }).catch(() => [])
  );
  return admins.length > 0;
}

function parseDetails(raw: any): { obj: Record<string, any> | null; text: string } {
  if (!raw) return { obj: null, text: '' };
  if (typeof raw === 'object') return { obj: raw, text: '' };
  const s = String(raw).trim();
  if (s.startsWith('{')) {
    try {
      return { obj: JSON.parse(s), text: s };
    } catch {
      return { obj: null, text: s };
    }
  }
  return { obj: null, text: s };
}

function formatPlanLabel(planId: any): string {
  const key = String(planId || '').trim().toLowerCase();
  return PLAN_LABELS[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Plan');
}

async function syncOneSubscription(svc: any, sub: any) {
  if (!sub) return { updated: false, subscription: null };
  const rawStatus = String(sub.subscription_status || 'trial');
  if (rawStatus !== 'trial' && rawStatus !== 'active') {
    return { updated: false, subscription: sub };
  }

  const effectiveExpiry = computeEffectiveExpiryDate(sub);
  const effectiveStatus = getEffectiveSubStatus(sub);
  const todayStr = new Date().toISOString().slice(0, 10);
  const patch: Record<string, any> = {};

  // Backfill missing 7-day expiry_date on legacy trial records
  if (rawStatus === 'trial' && !sub.expiry_date && effectiveExpiry) {
    patch.expiry_date = effectiveExpiry;
  }

  // Apply scheduled downgrade once the current paid period has passed its expiry date
  let downgradeAppliedInfo: { from: string; to: string } | null = null;
  if (
    sub.scheduled_plan &&
    PLAN_ORDER.includes(sub.scheduled_plan) &&
    (effectiveStatus === 'expired' || (effectiveExpiry && String(effectiveExpiry).slice(0, 10) < todayStr))
  ) {
    downgradeAppliedInfo = { from: sub.current_plan, to: sub.scheduled_plan };
    patch.current_plan = sub.scheduled_plan;
    patch.billing_mode = sub.scheduled_billing_mode || sub.billing_mode || 'monthly';
    patch.scheduled_plan = null;
    patch.scheduled_billing_mode = null;
    patch.scheduled_change_at = null;
  }

  // Persist expired status once trial ends (0 grace) or paid plan passes 3-day grace
  if (effectiveStatus === 'expired' && rawStatus !== 'expired') {
    patch.subscription_status = 'expired';
  }

  if (Object.keys(patch).length === 0) {
    return { updated: false, subscription: sub };
  }

  const updated = await svc.entities.Subscription.update(sub.id, patch);

  if (downgradeAppliedInfo) {
    await svc.entities.AuditLog.create({
      school_id: sub.school_id,
      actor_id: 'system',
      actor_name: 'Sqool Pilot System',
      actor_email: 'system',
      action: 'SUBSCRIPTION_DOWNGRADE_APPLIED',
      target_type: 'Subscription',
      target_id: sub.id,
      target_name: `${formatPlanLabel(downgradeAppliedInfo.from)} → ${formatPlanLabel(downgradeAppliedInfo.to)}`,
      details: JSON.stringify({
        from_plan: downgradeAppliedInfo.from,
        to_plan: downgradeAppliedInfo.to,
        billing_mode: patch.billing_mode,
        effective_date: effectiveExpiry || todayStr,
      }),
    }).catch(() => null);
  }

  return { updated: true, subscription: updated || { ...sub, ...patch } };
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
    const action = String(body.action || 'sync_school').trim();

    // Platform Admin bulk sweep across all schools
    if (action === 'sync_all') {
      if (!isPlatformAdmin(user)) {
        return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
      }
      const allSubs = toArray(await svc.entities.Subscription.list('-created_date', 500).catch(() => []));
      let updatedCount = 0;
      let expiredCount = 0;
      for (const sub of allSubs) {
        const res = await syncOneSubscription(svc, sub).catch(() => ({ updated: false, subscription: sub }));
        if (res.updated) {
          updatedCount += 1;
          if (res.subscription?.subscription_status === 'expired') expiredCount += 1;
        }
      }
      return Response.json({ success: true, scanned: allSubs.length, updated: updatedCount, expired: expiredCount });
    }

    const callerSchoolId = String(user.data?.school_id || user.school_id || '').trim();
    const targetSchoolId = String(body.school_id || callerSchoolId).trim();
    if (!targetSchoolId) {
      return Response.json({ error: 'school_id is required' }, { status: 400 });
    }

    // ── Schedule end-of-cycle downgrade ────────────────────────────────────────
    if (action === 'schedule_downgrade') {
      const allowed = await verifySchoolAdmin(svc, user, targetSchoolId);
      if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

      const targetPlan = String(body.target_plan || '').trim().toLowerCase();
      const billingMode = body.billing_mode === 'annual' ? 'annual' : 'monthly';
      if (!PLAN_ORDER.includes(targetPlan)) {
        return Response.json({ error: 'Invalid target plan.' }, { status: 400 });
      }

      const rows = toArray(await svc.entities.Subscription.filter({ school_id: targetSchoolId }).catch(() => []));
      const sub = rows[0];
      if (!sub) {
        return Response.json({ error: 'Subscription not found.' }, { status: 404 });
      }
      if (sub.subscription_status !== 'active') {
        return Response.json({ error: 'Only an active subscription can schedule a downgrade.' }, { status: 409 });
      }
      const currentIdx = PLAN_ORDER.indexOf(sub.current_plan);
      const targetIdx = PLAN_ORDER.indexOf(targetPlan);
      const isCycleDowngrade =
        targetIdx === currentIdx &&
        (sub.billing_mode || 'monthly') === 'annual' &&
        billingMode === 'monthly';
      if (currentIdx < 0 || (targetIdx >= currentIdx && !isCycleDowngrade)) {
        return Response.json({ error: 'Choose a lower tier or switch from Annual to Monthly to schedule a downgrade.' }, { status: 400 });
      }

      const patch = {
        scheduled_plan: targetPlan,
        scheduled_billing_mode: billingMode || sub.billing_mode || 'monthly',
        scheduled_change_at: new Date().toISOString(),
      };
      const updated = await svc.entities.Subscription.update(sub.id, patch);

      await svc.entities.AuditLog.create({
        school_id: targetSchoolId,
        actor_id: user.id || user.email || 'admin',
        actor_name: user.full_name || user.email || 'School Admin',
        actor_email: user.email || '',
        action: 'SUBSCRIPTION_DOWNGRADE_SCHEDULED',
        target_type: 'Subscription',
        target_id: sub.id,
        target_name: `${formatPlanLabel(sub.current_plan)} → ${formatPlanLabel(targetPlan)}`,
        details: JSON.stringify({
          from_plan: sub.current_plan,
          to_plan: targetPlan,
          billing_mode: patch.scheduled_billing_mode,
          effective_date: sub.expiry_date || null,
        }),
      }).catch(() => null);

      return Response.json({ success: true, subscription: updated || { ...sub, ...patch } });
    }

    // ── Cancel a scheduled downgrade ───────────────────────────────────────────
    if (action === 'cancel_scheduled_downgrade') {
      const allowed = await verifySchoolAdmin(svc, user, targetSchoolId);
      if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

      const rows = toArray(await svc.entities.Subscription.filter({ school_id: targetSchoolId }).catch(() => []));
      const sub = rows[0];
      if (!sub) {
        return Response.json({ error: 'Subscription not found.' }, { status: 404 });
      }
      const previousScheduled = sub.scheduled_plan || null;
      const patch = {
        scheduled_plan: null,
        scheduled_billing_mode: null,
        scheduled_change_at: null,
      };
      const updated = await svc.entities.Subscription.update(sub.id, patch);

      if (previousScheduled) {
        await svc.entities.AuditLog.create({
          school_id: targetSchoolId,
          actor_id: user.id || user.email || 'admin',
          actor_name: user.full_name || user.email || 'School Admin',
          actor_email: user.email || '',
          action: 'SUBSCRIPTION_DOWNGRADE_CANCELLED',
          target_type: 'Subscription',
          target_id: sub.id,
          target_name: `${formatPlanLabel(previousScheduled)} cancelled`,
          details: JSON.stringify({
            cancelled_plan: previousScheduled,
            kept_plan: sub.current_plan,
          }),
        }).catch(() => null);
      }

      return Response.json({ success: true, subscription: updated || { ...sub, ...patch } });
    }

    // ── Unified subscription & billing history ─────────────────────────────────
    if (action === 'get_history') {
      const allowed = await verifySchoolAdmin(svc, user, targetSchoolId);
      if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

      const [paymentsRaw, auditRaw, subsRaw] = await Promise.all([
        svc.entities.SubscriptionPayment.filter({ school_id: targetSchoolId }, '-created_date', 100).catch(() => []),
        svc.entities.AuditLog.filter({ school_id: targetSchoolId }, '-created_date', 150).catch(() => []),
        svc.entities.Subscription.filter({ school_id: targetSchoolId }).catch(() => []),
      ]);

      const payments = toArray(paymentsRaw);
      const audits = toArray(auditRaw);
      const sub = toArray(subsRaw)[0] || null;
      const nowMs = Date.now();
      const history: any[] = [];

      for (const p of payments) {
        const createdMs = Date.parse(p.created_date || '') || 0;
        // Hide stale abandoned pending checkouts older than 24 hours
        if (p.status === 'pending' && createdMs && nowMs - createdMs > 86400_000) continue;
        const planLabel = formatPlanLabel(p.plan_id);
        const cycleLabel = p.billing_mode === 'annual' ? 'Annual' : 'Monthly';
        history.push({
          id: `pay-${p.id}`,
          date: p.paid_at || p.created_date || '',
          type: 'payment',
          plan: p.plan_id || '',
          billing_mode: p.billing_mode || 'monthly',
          amount_ngn: Math.round((Number(p.amount_kobo) || 0) / 100),
          method: 'Paystack',
          reference: p.reference || '',
          status: p.status === 'paid' ? 'paid' : p.status === 'test_paid' ? 'test' : 'pending',
          summary: `${planLabel} Plan (${cycleLabel})`,
        });
      }

      for (const a of audits) {
        if (!HISTORY_AUDIT_ACTIONS.has(a.action)) continue;
        const { obj, text } = parseDetails(a.details);
        let status = 'applied';
        let method = 'Manual / Admin';
        let summary = a.target_name || a.action.replace(/_/g, ' ');
        let plan = obj?.to_plan || obj?.plan || '';

        if (a.action === 'SUBSCRIPTION_DOWNGRADE_SCHEDULED') {
          status = 'scheduled';
          method = 'System';
          const eff = obj?.effective_date ? ` (on ${String(obj.effective_date).slice(0, 10)})` : '';
          summary = `Downgrade scheduled: ${formatPlanLabel(obj?.from_plan)} → ${formatPlanLabel(obj?.to_plan)}${eff}`;
        } else if (a.action === 'SUBSCRIPTION_DOWNGRADE_CANCELLED') {
          status = 'cancelled';
          method = 'System';
          summary = `Scheduled downgrade cancelled (kept ${formatPlanLabel(obj?.kept_plan)})`;
        } else if (a.action === 'SUBSCRIPTION_DOWNGRADE_APPLIED') {
          status = 'applied';
          method = 'System';
          summary = `Downgrade applied: ${formatPlanLabel(obj?.from_plan)} → ${formatPlanLabel(obj?.to_plan)}`;
        } else if (a.action === 'REFERRAL_REWARD_APPLIED') {
          status = 'applied';
          method = 'Referral Reward';
          const days = Number(obj?.reward_days_earned) || 30;
          summary = `Referral reward: +${days} free ${days === 1 ? 'day' : 'days'}${a.target_name ? ` (${a.target_name})` : ''}`;
        } else if (a.action === 'REFERRAL_REWARD_BANKED') {
          status = 'scheduled';
          method = 'Referral Reward';
          const days = Number(obj?.reward_days_earned) || 30;
          summary = `Referral reward banked: +${days} free ${days === 1 ? 'day' : 'days'}`;
        } else if (a.action === 'SUBSCRIPTION_ACTIVATED' || a.action === 'SUBSCRIPTION_APPROVED' || a.action === 'SUBSCRIPTION_EXTENDED') {
          status = 'paid';
          method = 'Manual / Admin';
          summary = text || summary;
        }

        history.push({
          id: `audit-${a.id}`,
          date: a.created_date || '',
          type: 'event',
          plan,
          billing_mode: obj?.billing_mode || '',
          amount_ngn: null,
          method,
          reference: '',
          status,
          summary,
        });
      }

      // Fallback so existing schools with no logged events still see their active subscription
      if (history.length === 0 && sub && (sub.approved_at || sub.start_date)) {
        const planLabel = formatPlanLabel(sub.current_plan);
        const cycleLabel = sub.billing_mode === 'annual' ? 'Annual' : 'Monthly';
        history.push({
          id: `sub-${sub.id}`,
          date: sub.approved_at || sub.start_date || sub.created_date || '',
          type: 'subscription',
          plan: sub.current_plan || '',
          billing_mode: sub.billing_mode || 'monthly',
          amount_ngn: null,
          method: sub.payment_method === 'paystack' ? 'Paystack' : 'Manual / Admin',
          reference: sub.payment_reference || '',
          status: sub.subscription_status === 'active' ? 'active' : sub.subscription_status || 'active',
          summary: `${planLabel} Plan (${cycleLabel})`,
        });
      }

      history.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      return Response.json({ success: true, history: history.slice(0, 50) });
    }

    // Default single-school sync (scoped to caller's school unless platform admin)
    if (!isPlatformAdmin(user) && callerSchoolId && targetSchoolId !== callerSchoolId) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rows = toArray(await svc.entities.Subscription.filter({ school_id: targetSchoolId }).catch(() => []));
    const sub = rows[0];
    if (!sub) {
      return Response.json({ success: true, updated: false, subscription: null });
    }

    const result = await syncOneSubscription(svc, sub);
    return Response.json({ success: true, ...result });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Subscription sync failed' }, { status: 500 });
  }
}
