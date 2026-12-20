// Centralized AI Credit Wallet, Pricing, Allowance, Reservation & Ledger service.
// Every teacher-facing AI generation in Sqool Pilot routes through executeWithAiCredits.
import { notifySchoolAdmins } from './webPush.ts';

const LAGOS_TZ = 'Africa/Lagos';
const STALE_RESERVATION_MS = 5 * 60 * 1000; // 5 minutes
const USD_PER_1K_INPUT = 0.00015;
const USD_PER_1K_OUTPUT = 0.0006;

export const DEFAULT_FEATURE_PRICING = [
  { feature_key: 'ask_ai', label: 'Ask AI Teacher', credit_cost: 1, max_output_limit: 1200, est_provider_cost_usd: 0.0008, sort_order: 1 },
  { feature_key: 'explain_topic', label: 'Explain Topic', credit_cost: 2, max_output_limit: 2500, est_provider_cost_usd: 0.0015, sort_order: 2 },
  { feature_key: 'simplify_explanation', label: 'Simplify Explanation', credit_cost: 1, max_output_limit: 1200, est_provider_cost_usd: 0.0008, sort_order: 3 },
  { feature_key: 'lesson_note', label: 'Generate Lesson Note', credit_cost: 5, max_output_limit: 4000, est_provider_cost_usd: 0.003, sort_order: 4 },
  { feature_key: 'questions_10', label: 'Generate 10 Questions', credit_cost: 3, max_output_limit: 3000, est_provider_cost_usd: 0.002, sort_order: 5 },
  { feature_key: 'questions_50', label: 'Generate 50 Questions', credit_cost: 12, max_output_limit: 10000, est_provider_cost_usd: 0.008, sort_order: 6 },
  { feature_key: 'scheme_of_work', label: 'Generate Scheme of Work', credit_cost: 15, max_output_limit: 5000, est_provider_cost_usd: 0.004, sort_order: 7 },
  { feature_key: 'textbook_chapter', label: 'Generate Textbook Chapter', credit_cost: 20, max_output_limit: 8000, est_provider_cost_usd: 0.006, sort_order: 8 },
];

export const PLAN_DEFAULT_ALLOWANCES: Record<string, number> = {
  trial: 40,
  basic: 150,
  pro: 500,
  max: 1500,
  starter: 150,
  standard: 300,
  enterprise: 2000,
};

export function toArray(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}

export function todayLagos(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function currentCycleKey(dateIso?: string): string {
  const d = dateIso || new Date().toISOString();
  return d.slice(0, 7); // YYYY-MM
}

function addDaysIso(days: number, from = new Date()): string {
  return new Date(from.getTime() + days * 86400_000).toISOString();
}

export function estimateTokens(textOrObj: any): number {
  const str = typeof textOrObj === 'string' ? textOrObj : JSON.stringify(textOrObj || '');
  return Math.max(1, Math.ceil(str.length / 4));
}

export async function ensureFeaturePricing(svc: any): Promise<any[]> {
  let rows = toArray(await svc.entities.AiFeaturePricing.list().catch(() => []));
  if (rows.length === 0) {
    for (const def of DEFAULT_FEATURE_PRICING) {
      const created = await svc.entities.AiFeaturePricing.create({
        ...def,
        is_active: true,
      }).catch(() => null);
      if (created) rows.push(created);
    }
    if (rows.length === 0) rows = DEFAULT_FEATURE_PRICING.map((d) => ({ ...d, is_active: true }));
  } else {
    // Ensure any newly introduced default keys exist
    const existingKeys = new Set(rows.map((r: any) => r.feature_key));
    for (const def of DEFAULT_FEATURE_PRICING) {
      if (!existingKeys.has(def.feature_key)) {
        const created = await svc.entities.AiFeaturePricing.create({
          ...def,
          is_active: true,
        }).catch(() => null);
        if (created) rows.push(created);
      }
    }
  }
  return rows.sort((a: any, b: any) => (a.sort_order || 99) - (b.sort_order || 99));
}

export async function getFeaturePrice(svc: any, featureKey: string) {
  const pricing = await ensureFeaturePricing(svc);
  const found =
    pricing.find((p: any) => p.feature_key === featureKey) ||
    DEFAULT_FEATURE_PRICING.find((p) => p.feature_key === featureKey);
  if (!found) {
    return { feature_key: featureKey, label: featureKey, credit_cost: 1, est_provider_cost_usd: 0.001, is_active: true };
  }
  return found;
}

export async function ensureSchoolWallet(svc: any, schoolId: string): Promise<any> {
  const rows = toArray(await svc.entities.AiWallet.filter({ school_id: schoolId }).catch(() => []));
  let wallet = rows[0] || null;
  const now = new Date();

  if (!wallet) {
    // Infer initial plan from Subscription if present
    let planCode = 'basic';
    try {
      const subs = toArray(await svc.entities.Subscription.filter({ school_id: schoolId }).catch(() => []));
      const activeSub =
        subs.find((s: any) => s.subscription_status === 'active' || s.subscription_status === 'trial' || s.status === 'active' || s.status === 'trial') ||
        subs[0];
      const rawPlan = activeSub?.current_plan || activeSub?.plan || '';
      if (rawPlan) {
        const p = String(rawPlan).toLowerCase();
        if (activeSub?.subscription_status === 'trial' || p.includes('trial')) planCode = 'trial';
        else if (p === 'max' || p.includes('enterprise')) planCode = 'max';
        else if (p.includes('pro')) planCode = 'pro';
        else if (p.includes('basic') || p.includes('starter')) planCode = 'basic';
        else if (p.includes('standard')) planCode = 'standard';
      }
    } catch {
      // default basic
    }
    const allowance = PLAN_DEFAULT_ALLOWANCES[planCode] ?? 150;
    const cycleStart = now.toISOString();
    const cycleEnd = addDaysIso(30, now);

    wallet = await svc.entities.AiWallet.create({
      school_id: schoolId,
      plan_code: planCode,
      monthly_allowance: allowance,
      allowance_remaining: allowance,
      purchased_credits: 0,
      used_credits: 0,
      reserved_credits: 0,
      purchased_rollover: true,
      default_teacher_daily_limit: 15,
      default_teacher_monthly_limit: 100,
      cycle_start: cycleStart,
      cycle_end: cycleEnd,
      status: 'active',
      notified_thresholds: [],
    });

    await svc.entities.AiCreditTransaction.create({
      school_id: schoolId,
      type: 'monthly_grant',
      credits: allowance,
      status: 'settled',
      cycle_key: currentCycleKey(cycleStart),
      date_key: todayLagos(),
      note: `Initial monthly allowance (${planCode} plan)`,
    }).catch(() => {});
  }

  // Auto-renew billing cycle if expired
  if (wallet.cycle_end && Date.parse(wallet.cycle_end) <= now.getTime()) {
    const newStart = now.toISOString();
    const newEnd = addDaysIso(30, now);
    const allowance = Number(wallet.monthly_allowance) || 300;
    const nextPurchased = wallet.purchased_rollover !== false ? Number(wallet.purchased_credits) || 0 : 0;

    wallet = await svc.entities.AiWallet.update(wallet.id, {
      allowance_remaining: allowance,
      purchased_credits: nextPurchased,
      used_credits: 0,
      reserved_credits: 0,
      cycle_start: newStart,
      cycle_end: newEnd,
      notified_thresholds: [],
    });

    await svc.entities.AiCreditTransaction.create({
      school_id: schoolId,
      type: 'monthly_grant',
      credits: allowance,
      status: 'settled',
      cycle_key: currentCycleKey(newStart),
      date_key: todayLagos(),
      note: `Billing cycle renewal (${wallet.plan_code || 'standard'} plan)`,
    }).catch(() => {});
  }

  // Release any stale reservations (> 5 minutes old) so crashed functions never lock credits
  try {
    const reservedTx = toArray(
      await svc.entities.AiCreditTransaction.filter({
        school_id: schoolId,
        status: 'reserved',
      }).catch(() => [])
    );
    const stale = reservedTx.filter((t: any) => {
      const created = Date.parse(t.created_date || t.updated_date || '');
      return !Number.isNaN(created) && now.getTime() - created > STALE_RESERVATION_MS;
    });
    if (stale.length > 0) {
      let refundAllow = 0;
      let refundPurch = 0;
      let releaseRes = 0;
      for (const tx of stale) {
        await svc.entities.AiCreditTransaction.update(tx.id, {
          status: 'released',
          note: `${tx.note || ''} [Auto-released stale reservation]`.trim(),
        }).catch(() => {});
        refundAllow += Number(tx.allowance_deducted) || 0;
        refundPurch += Number(tx.purchased_deducted) || 0;
        releaseRes += Number(tx.credits) || 0;
      }
      wallet = await svc.entities.AiWallet.update(wallet.id, {
        allowance_remaining: (Number(wallet.allowance_remaining) || 0) + refundAllow,
        purchased_credits: (Number(wallet.purchased_credits) || 0) + refundPurch,
        reserved_credits: Math.max(0, (Number(wallet.reserved_credits) || 0) - releaseRes),
      });
    }
  } catch {
    // non-fatal
  }

  return wallet;
}

export async function getTeacherAllowanceInfo(
  svc: any,
  wallet: any,
  schoolId: string,
  teacherId: string | null,
  teacherEmail: string
) {
  const today = todayLagos();
  const cycleKey = currentCycleKey(wallet.cycle_start);

  let record: any = null;
  if (teacherId) {
    const rows = toArray(
      await svc.entities.AiTeacherAllowance.filter({
        school_id: schoolId,
        teacher_id: teacherId,
      }).catch(() => [])
    );
    record = rows[0] || null;
  }

  const aiEnabled = record ? record.ai_enabled !== false : true;
  const dailyLimit =
    record && typeof record.daily_credit_limit === 'number'
      ? record.daily_credit_limit
      : Number(wallet.default_teacher_daily_limit ?? 15);
  const baseMonthlyLimit =
    record && typeof record.monthly_credit_limit === 'number'
      ? record.monthly_credit_limit
      : Number(wallet.default_teacher_monthly_limit ?? 100);
  const bonus = Number(record?.allocated_bonus_credits || 0);
  const monthlyLimit = baseMonthlyLimit + bonus;

  const txs = toArray(
    await svc.entities.AiCreditTransaction.filter({
      school_id: schoolId,
      type: 'deduction',
    }).catch(() => [])
  );
  const mineActive = txs.filter(
    (t: any) =>
      (t.status === 'settled' || t.status === 'reserved') &&
      ((teacherId && t.teacher_id === teacherId) ||
        (teacherEmail && String(t.teacher_email || '').toLowerCase() === teacherEmail.toLowerCase()))
  );

  const usedToday = mineActive
    .filter((t: any) => t.date_key === today)
    .reduce((sum: number, t: any) => sum + (Number(t.credits) || 0), 0);
  const usedCycle = mineActive
    .filter((t: any) => !t.cycle_key || t.cycle_key === cycleKey)
    .reduce((sum: number, t: any) => sum + (Number(t.credits) || 0), 0);

  return {
    ai_enabled: aiEnabled,
    daily_limit: dailyLimit,
    daily_used: usedToday,
    daily_remaining: Math.max(0, dailyLimit - usedToday),
    monthly_limit: monthlyLimit,
    monthly_used: usedCycle,
    monthly_remaining: Math.max(0, monthlyLimit - usedCycle),
    override_id: record?.id || null,
    allocated_bonus_credits: bonus,
  };
}

export function getWalletAvailable(wallet: any): number {
  return Math.max(
    0,
    (Number(wallet?.allowance_remaining) || 0) + (Number(wallet?.purchased_credits) || 0)
  );
}

async function maybeNotifyThreshold(svc: any, wallet: any, schoolId: string) {
  const totalAllowance = Math.max(1, Number(wallet.monthly_allowance) || 1);
  const used = Number(wallet.used_credits) || 0;
  const pct = Math.round((used / totalAllowance) * 100);
  const already: number[] = Array.isArray(wallet.notified_thresholds)
    ? wallet.notified_thresholds
    : [];

  const toSend = [70, 90, 100].filter((th) => pct >= th && !already.includes(th));
  if (toSend.length === 0) return;

  const updatedThresholds = [...new Set([...already, ...toSend])];
  await svc.entities.AiWallet.update(wallet.id, {
    notified_thresholds: updatedThresholds,
  }).catch(() => {});

  const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = schools[0];
  const adminEmail = school?.owner_email || school?.admin_email || '';
  if (!adminEmail) return;

  const highest = Math.max(...toSend);
  const title =
    highest >= 100
      ? 'AI credits exhausted (100%)'
      : `AI credit usage reached ${highest}%`;
  const message =
    highest >= 100
      ? `Your school has used 100% of its monthly AI credit allowance. Saved teaching materials remain accessible, and new AI generations are paused until renewal or top-up.`
      : `Your school has used ${pct}% (${used}/${totalAllowance}) of its monthly AI credit allowance. Review usage or top up credits in AI Usage Dashboard.`;

  await notifySchoolAdmins(svc, {
    schoolId,
    type: 'system',
    title,
    message,
    link: '/admin/ai-usage',
    tag: `ai-credits-${highest}-${schoolId}`,
  }).catch(() => {});
}

export interface ExecuteAiParams {
  svc: any;
  schoolId: string;
  user: any;
  teacher: any;
  featureKey: string;
  idempotencyKey?: string;
  promptForEstimate: string;
  modelUsed?: string;
  note?: string;
  run: () => Promise<any>;
}

/**
 * Centralized AI generation wrapper:
 * 1. Resolves live credit price & wallet
 * 2. Deduplicates retries via idempotency_key
 * 3. Validates wallet status, school balance & teacher allowance
 * 4. Reserves credits (allowance first, then purchased) with optimistic re-read guard
 * 5. Executes AI call
 * 6. Settles transaction on success (logs est. tokens + provider cost + threshold alerts)
 * 7. Releases reservation on failure
 */
export async function executeWithAiCredits(params: ExecuteAiParams): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  code?: string;
  result?: any;
  credits_charged?: number;
  duplicate?: boolean;
  wallet_available?: number;
  teacher_allowance?: any;
}> {
  const { svc, schoolId, user, teacher, featureKey, idempotencyKey, promptForEstimate, run } = params;
  const price = await getFeaturePrice(svc, featureKey);
  if (price.is_active === false) {
    return {
      ok: false,
      status: 403,
      code: 'feature_disabled',
      error: `${price.label} is currently disabled by the platform administrator.`,
    };
  }
  const cost = Math.max(0, Number(price.credit_cost) || 0);
  const teacherId = teacher?.id || null;
  const teacherName = teacher?.full_name || user?.full_name || user?.email || 'Teacher';
  const teacherEmail = String(user?.email || '').trim();

  // 1. Check idempotency key to prevent duplicate charges on retries
  if (idempotencyKey) {
    const existing = toArray(
      await svc.entities.AiCreditTransaction.filter({
        school_id: schoolId,
        idempotency_key: idempotencyKey,
      }).catch(() => [])
    );
    const settled = existing.find((t: any) => t.status === 'settled');
    if (settled) {
      return {
        ok: false,
        status: 409,
        code: 'duplicate_request',
        duplicate: true,
        error: 'This exact request was already processed. Please refresh or modify your request before generating again.',
      };
    }
    const inFlight = existing.find((t: any) => t.status === 'reserved');
    if (inFlight) {
      return {
        ok: false,
        status: 409,
        code: 'request_in_progress',
        error: 'This generation is already in progress. Please wait a moment.',
      };
    }
  }

  // 2. Ensure wallet (handles auto-renewal & stale reservation release)
  let wallet = await ensureSchoolWallet(svc, schoolId);
  if (wallet.status === 'paused') {
    return {
      ok: false,
      status: 403,
      code: 'wallet_paused',
      error: 'AI generation is currently paused for your school. Saved materials remain available.',
    };
  }

  // 3. Check teacher allowance
  const allowanceInfo = await getTeacherAllowanceInfo(svc, wallet, schoolId, teacherId, teacherEmail);
  if (!allowanceInfo.ai_enabled) {
    return {
      ok: false,
      status: 403,
      code: 'teacher_ai_disabled',
      error: 'AI generation has been disabled for your account by your school administrator.',
      teacher_allowance: allowanceInfo,
    };
  }
  if (allowanceInfo.daily_remaining < cost) {
    return {
      ok: false,
      status: 429,
      code: 'teacher_daily_limit',
      error: `This action costs ${cost} credit(s), but you only have ${allowanceInfo.daily_remaining} credit(s) left in your daily allowance.`,
      teacher_allowance: allowanceInfo,
    };
  }
  if (allowanceInfo.monthly_remaining < cost) {
    return {
      ok: false,
      status: 429,
      code: 'teacher_monthly_limit',
      error: `This action costs ${cost} credit(s), but you only have ${allowanceInfo.monthly_remaining} credit(s) left in your monthly allowance.`,
      teacher_allowance: allowanceInfo,
    };
  }

  // 4. Check school available balance
  const allowBal = Number(wallet.allowance_remaining) || 0;
  const purchBal = Number(wallet.purchased_credits) || 0;
  const available = allowBal + purchBal;
  if (available < cost) {
    return {
      ok: false,
      status: 402,
      code: 'insufficient_credits',
      error: `Your school has ${available} AI credit(s) remaining, but ${price.label} requires ${cost} credits. Saved teaching materials remain available.`,
      wallet_available: available,
      teacher_allowance: allowanceInfo,
    };
  }

  // Split deduction: monthly allowance first, then purchased credits
  const fromAllowance = Math.min(allowBal, cost);
  const fromPurchased = cost - fromAllowance;
  const cycleKey = currentCycleKey(wallet.cycle_start);
  const dateKey = todayLagos();

  // 5. Reserve credits & write pending ledger row
  const tx = await svc.entities.AiCreditTransaction.create({
    school_id: schoolId,
    teacher_id: teacherId || '',
    teacher_name: teacherName,
    teacher_email: teacherEmail,
    type: 'deduction',
    feature_key: featureKey,
    feature_label: price.label,
    idempotency_key: idempotencyKey || `${schoolId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    credits: cost,
    allowance_deducted: fromAllowance,
    purchased_deducted: fromPurchased,
    status: 'reserved',
    model_used: params.modelUsed || 'base44-invoke-llm',
    cycle_key: cycleKey,
    date_key: dateKey,
    note: params.note || price.label,
  });

  const reservedWallet = await svc.entities.AiWallet.update(wallet.id, {
    allowance_remaining: allowBal - fromAllowance,
    purchased_credits: purchBal - fromPurchased,
    reserved_credits: (Number(wallet.reserved_credits) || 0) + cost,
  });

  // Optimistic concurrency guard: if a racing request drove either bucket negative, roll back immediately
  if (
    Number(reservedWallet.allowance_remaining) < 0 ||
    Number(reservedWallet.purchased_credits) < 0
  ) {
    await svc.entities.AiWallet.update(wallet.id, {
      allowance_remaining: (Number(reservedWallet.allowance_remaining) || 0) + fromAllowance,
      purchased_credits: (Number(reservedWallet.purchased_credits) || 0) + fromPurchased,
      reserved_credits: Math.max(0, (Number(reservedWallet.reserved_credits) || 0) - cost),
    }).catch(() => {});
    await svc.entities.AiCreditTransaction.update(tx.id, {
      status: 'released',
      note: 'Released due to concurrent balance conflict',
    }).catch(() => {});
    return {
      ok: false,
      status: 409,
      code: 'insufficient_credits',
      error: 'Another request just used the remaining credits. Please check your school balance and try again.',
    };
  }

  // 6. Execute the AI generation
  let rawRunResult: any;
  try {
    rawRunResult = await run();
  } catch (err: any) {
    // 7a. Failure: release reservation cleanly so school is NEVER charged
    const latestWallet = toArray(
      await svc.entities.AiWallet.filter({ id: wallet.id }).catch(() => [])
    )[0] || reservedWallet;

    await svc.entities.AiWallet.update(wallet.id, {
      allowance_remaining: (Number(latestWallet.allowance_remaining) || 0) + fromAllowance,
      purchased_credits: (Number(latestWallet.purchased_credits) || 0) + fromPurchased,
      reserved_credits: Math.max(0, (Number(latestWallet.reserved_credits) || 0) - cost),
    }).catch(() => {});

    await svc.entities.AiCreditTransaction.update(tx.id, {
      status: 'released',
      note: `${params.note || price.label} [Failed: ${err?.message || 'AI error'} — credits released]`,
    }).catch(() => {});

    return {
      ok: false,
      status: 502,
      code: 'generation_failed',
      error: err?.message || 'AI generation failed. Your reserved credits were released.',
    };
  }

  // Support both { data, usage } (exact provider telemetry) and plain object return
  const hasUsageEnvelope =
    rawRunResult &&
    typeof rawRunResult === 'object' &&
    'data' in rawRunResult &&
    'usage' in rawRunResult &&
    rawRunResult.usage &&
    typeof rawRunResult.usage === 'object';

  const result = hasUsageEnvelope ? rawRunResult.data : rawRunResult;
  const usageMeta = hasUsageEnvelope ? rawRunResult.usage : null;

  // 7b. Success: settle transaction, record exact or estimated token/cost telemetry & notify thresholds
  const inTokens =
    usageMeta && typeof usageMeta.input_tokens === 'number'
      ? usageMeta.input_tokens
      : estimateTokens(promptForEstimate);
  const outTokens =
    usageMeta && typeof usageMeta.output_tokens === 'number'
      ? usageMeta.output_tokens
      : estimateTokens(result);
  const estCostUsd =
    usageMeta && typeof usageMeta.provider_cost_usd === 'number'
      ? Number(usageMeta.provider_cost_usd.toFixed(6))
      : Number(
          ((inTokens / 1000) * USD_PER_1K_INPUT + (outTokens / 1000) * USD_PER_1K_OUTPUT).toFixed(6)
        );
  const modelUsed =
    (usageMeta && usageMeta.model) || params.modelUsed || 'gemini-3.5-flash-lite';

  const latestWallet = toArray(
    await svc.entities.AiWallet.filter({ id: wallet.id }).catch(() => [])
  )[0] || reservedWallet;

  const settledWallet = await svc.entities.AiWallet.update(wallet.id, {
    used_credits: (Number(latestWallet.used_credits) || 0) + cost,
    reserved_credits: Math.max(0, (Number(latestWallet.reserved_credits) || 0) - cost),
  });

  await svc.entities.AiCreditTransaction.update(tx.id, {
    status: 'settled',
    model_used: modelUsed,
    est_input_tokens: inTokens,
    est_output_tokens: outTokens,
    est_provider_cost_usd: estCostUsd,
  }).catch(() => {});

  await maybeNotifyThreshold(svc, settledWallet, schoolId).catch(() => {});

  const updatedAllowance = await getTeacherAllowanceInfo(
    svc,
    settledWallet,
    schoolId,
    teacherId,
    teacherEmail
  );

  return {
    ok: true,
    status: 200,
    result,
    credits_charged: cost,
    wallet_available: getWalletAvailable(settledWallet),
    teacher_allowance: updatedAllowance,
  };
}
