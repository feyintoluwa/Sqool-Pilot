// Platform administration: who may act, what the plans cost, and the
// append-only audit writer every platform mutation goes through.
//
// A platform administrator is recognised only by server-set fields: the
// platform-assigned built-in role, or the account type resolved for platform
// staff. Nothing here reads a route, a request body or a client claim.

export const PLAN_CATALOG = {
  basic: { id: 'basic', name: 'Basic', monthly: 8000, annual: 75000 },
  pro: { id: 'pro', name: 'Pro', monthly: 20000, annual: 190000 },
  max: { id: 'max', name: 'Max', monthly: 45000, annual: 420000 },
};

export const PLATFORM_ACTION_LABELS = {
  SCHOOL_SUSPENDED: 'School suspended',
  SCHOOL_ACTIVATED: 'School reactivated',
  SCHOOL_INSPECTED: 'Troubleshooting view opened',
  SUBSCRIPTION_PLAN_CHANGED: 'Subscription plan changed',
  SUBSCRIPTION_EXTENDED: 'Subscription extended',
  SUBSCRIPTION_GRANTED: 'Free access granted',
  SUBSCRIPTION_ACTIVATED: 'Subscription activated',
  SUBSCRIPTION_APPROVED: 'Payment approved',
  SUBSCRIPTION_REJECTED: 'Payment rejected',
  SUBSCRIPTION_SUSPENDED: 'Subscription suspended',
  SUBSCRIPTION_EXPIRED: 'Subscription expired',
  PLATFORM_SETTINGS_CHANGED: 'Platform settings changed',
};

export const ADMIN_SCHOOL_ROLES = [
  'owner',
  'admin',
  'principal',
  'vice_principal',
  'accountant',
  'hr',
  'custom_subadmin',
];

export const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Administrator',
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  accountant: 'Accountant',
  hr: 'HR Manager',
  custom_subadmin: 'Sub-admin',
  teacher: 'Teacher',
  parent: 'Parent',
  student: 'Student',
};

export function isPlatformAdmin(user) {
  if (!user) return false;
  return user.role === 'admin' || user.account_type === 'platform_admin';
}

/** Monthly value of a subscription's plan, used for recurring-revenue totals. */
export function monthlyValueOf(subscription) {
  const plan = PLAN_CATALOG[subscription?.current_plan];
  if (!plan) return 0;
  if (subscription?.billing_mode === 'annual') return Math.round(plan.annual / 12);
  return plan.monthly;
}

export function addMonths(fromISO, months) {
  const start = fromISO ? new Date(fromISO) : new Date();
  const base = Number.isNaN(start.getTime()) ? new Date() : start;
  const today = new Date();
  const from = base > today ? base : today;
  const next = new Date(from.getTime());
  next.setMonth(next.getMonth() + months);
  return next.toISOString().split('T')[0];
}

export function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function lastMonths(count) {
  const now = new Date();
  const months = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    months.push({
      key: monthKey(date),
      label: `${date.toLocaleString('en-NG', { month: 'short' })} ${String(date.getFullYear()).slice(2)}`,
    });
  }
  return months;
}

/** Last N calendar days, oldest first, as YYYY-MM-DD keys. */
export function lastDays(count) {
  const days = [];
  const now = new Date();
  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - index);
    days.push(date.toISOString().split('T')[0]);
  }
  return days;
}

export function requestMeta(req) {
  const forwarded = req?.headers?.get('x-forwarded-for') || '';
  return {
    ip_address: forwarded.split(',')[0].trim() || req?.headers?.get('cf-connecting-ip') || '',
    user_agent: (req?.headers?.get('user-agent') || '').slice(0, 300),
  };
}

/**
 * Writes one immutable platform audit record. Called with the service role so
 * a failed write never blocks the action it describes from being reported.
 */
export async function recordPlatformAudit(base44, { user, req, action, category = 'school', school, targetType, targetId, targetName, details, previous, next }) {
  const meta = requestMeta(req);
  const payload = {
    actor_id: user?.id || '',
    actor_name: user?.full_name || `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || user?.email || '',
    actor_email: user?.email || '',
    action,
    category,
    target_type: targetType || (school ? 'School' : ''),
    target_id: targetId || school?.id || '',
    target_name: targetName || school?.name || '',
    school_id: school?.id || '',
    school_name: school?.name || '',
    details: details || '',
    ip_address: meta.ip_address,
    user_agent: meta.user_agent,
  };
  if (previous) payload.previous_value = JSON.stringify(previous).slice(0, 2000);
  if (next) payload.new_value = JSON.stringify(next).slice(0, 2000);

  await base44.asServiceRole.entities.PlatformAuditLog.create(payload);
  return payload;
}