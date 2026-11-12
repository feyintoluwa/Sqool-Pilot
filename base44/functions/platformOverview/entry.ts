import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  ADMIN_SCHOOL_ROLES,
  isPlatformAdmin,
  lastDays,
  lastMonths,
  monthKey,
  monthlyValueOf,
} from '../../shared/platform.ts';

const asList = (result) =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

const dayOf = (value) => (value ? String(value).slice(0, 10) : '');

/**
 * Platform-wide metrics. Every figure is counted from records; anything the
 * database does not store is returned in `unavailable` instead of guessed.
 */
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isPlatformAdmin(user)) {
      return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
    }

    const svc = base44.asServiceRole;
    const activitySince = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

    const [schoolsRaw, subscriptionsRaw, usersRaw, paymentsRaw, suspendedCount, studentsTotal, teachersTotal, auditRaw] =
      await Promise.all([
        svc.entities.School.list('-created_date', 1000).catch(() => []),
        svc.entities.Subscription.list('-created_date', 1000).catch(() => []),
        svc.entities.User.list().catch(() => []),
        svc.entities.SubscriptionPayment.filter({ status: 'paid' }, '-created_date', 1000).catch(() => []),
        svc.entities.School.count({ platform_status: 'suspended' }).catch(() => 0),
        svc.entities.Student.count({}).catch(() => null),
        svc.entities.Teacher.count({}).catch(() => null),
        svc.entities.PlatformAuditLog.filter({ created_date: { $gte: activitySince } }, '-created_date', 500).catch(() => []),
      ]);

    const schools = asList(schoolsRaw);
    const subscriptions = asList(subscriptionsRaw);
    const users = asList(usersRaw);
    const payments = asList(paymentsRaw);
    const audit = asList(auditRaw);

    const now = Date.now();
    const in30Days = now + 30 * 24 * 60 * 60 * 1000;

    const schoolNameById = new Map(schools.map((school) => [school.id, school.name]));

    // A school can hold a history of subscription records; its standing comes
    // from the newest one only, so no school is counted twice.
    const latestBySchool = new Map();
    subscriptions.forEach((sub) => {
      const current = latestBySchool.get(sub.school_id);
      if (!current) {
        latestBySchool.set(sub.school_id, sub);
        return;
      }
      const currentAt = new Date(current.updated_date || current.created_date || 0).getTime();
      const nextAt = new Date(sub.updated_date || sub.created_date || 0).getTime();
      if (nextAt >= currentAt) latestBySchool.set(sub.school_id, sub);
    });
    const currentSubscriptions = [...latestBySchool.values()];

    const activeSubscriptions = currentSubscriptions.filter((sub) => sub.subscription_status === 'active');
    const trialSubscriptions = currentSubscriptions.filter((sub) => sub.subscription_status === 'trial');
    const pendingSubscriptions = currentSubscriptions.filter((sub) => sub.subscription_status === 'pending_payment');
    const expiring = currentSubscriptions.filter((sub) => {
      if (!sub.expiry_date) return false;
      if (!['active', 'trial'].includes(sub.subscription_status)) return false;
      const expiry = new Date(sub.expiry_date).getTime();
      return expiry > now && expiry <= in30Days;
    });

    const mrr = activeSubscriptions.reduce((total, sub) => total + monthlyValueOf(sub), 0);

    const parents = users.filter((account) => account.school_role === 'parent' || account.app_role === 'parent');
    const admins = users.filter((account) => ADMIN_SCHOOL_ROLES.includes(account.school_role) || account.app_role === 'admin');

    // ── Trends ────────────────────────────────────────────────────────────
    const months = lastMonths(6);
    const countByMonth = (records) => {
      const buckets = new Map(months.map((month) => [month.key, 0]));
      records.forEach((record) => {
        const key = monthKey(new Date(record.created_date || Date.now()));
        if (buckets.has(key)) buckets.set(key, buckets.get(key) + 1);
      });
      return months.map((month) => ({ month: month.key, label: month.label, count: buckets.get(month.key) || 0 }));
    };

    const revenueBuckets = new Map(months.map((month) => [month.key, 0]));
    payments.forEach((payment) => {
      const key = monthKey(new Date(payment.paid_at || payment.created_date || Date.now()));
      if (revenueBuckets.has(key)) {
        revenueBuckets.set(key, revenueBuckets.get(key) + Math.round(Number(payment.amount_kobo || 0) / 100));
      }
    });

    const days = lastDays(14);
    const dayBuckets = new Map(days.map((day) => [day, { registrations: 0, payments: 0, platform_actions: 0 }]));
    const bump = (day, field) => {
      const bucket = dayBuckets.get(day);
      if (bucket) bucket[field] += 1;
    };
    schools.forEach((school) => bump(dayOf(school.created_date), 'registrations'));
    payments.forEach((payment) => bump(dayOf(payment.paid_at || payment.created_date), 'payments'));
    audit.forEach((entry) => bump(dayOf(entry.created_date), 'platform_actions'));

    // ── Recent activity ───────────────────────────────────────────────────
    const activity = [
      ...schools.slice(0, 6).map((school) => ({
        id: `school-${school.id}`,
        type: 'school_registered',
        title: `${school.name} registered`,
        description: school.admin_email || school.username || 'New school on the platform',
        at: school.created_date,
        school_id: school.id,
        school_name: school.name,
      })),
      ...pendingSubscriptions.slice(0, 6).map((sub) => ({
        id: `sub-pending-${sub.id}`,
        type: 'subscription_request',
        title: `${schoolNameById.get(sub.school_id) || 'A school'} submitted a payment`,
        description: sub.requested_plan ? `Requested the ${sub.requested_plan} plan` : 'Awaiting manual confirmation',
        at: sub.created_date,
        school_id: sub.school_id,
        school_name: schoolNameById.get(sub.school_id) || '',
      })),
      ...payments.slice(0, 6).map((payment) => ({
        id: `payment-${payment.id}`,
        type: 'payment_received',
        title: `Payment received — ₦${Math.round(Number(payment.amount_kobo || 0) / 100).toLocaleString('en-NG')}`,
        description: payment.reference || 'Subscription payment',
        at: payment.paid_at || payment.created_date,
        school_id: payment.school_id,
      })),
      ...audit.slice(0, 6).map((entry) => ({
        id: `audit-${entry.id}`,
        type: 'platform_action',
        title: entry.details || entry.action,
        description: entry.actor_name || entry.actor_email || 'Platform administrator',
        at: entry.created_date,
        school_id: entry.school_id,
      })),
    ]
      .filter((item) => item.at)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 12);

    return Response.json({
      generated_at: new Date().toISOString(),
      stats: {
        schools_total: schools.length,
        schools_active: Math.max(schools.length - Number(suspendedCount || 0), 0),
        schools_suspended: Number(suspendedCount || 0),
        schools_trial: trialSubscriptions.length,
        users_total: users.length,
        admins_total: admins.length,
        parents_total: parents.length,
        students_total: studentsTotal,
        teachers_total: teachersTotal,
        subscriptions_active: activeSubscriptions.length,
        subscriptions_total: currentSubscriptions.length,
        expiring_30d: expiring.length,
        pending_activations: pendingSubscriptions.length,
        mrr_naira: mrr,
        mrr_available: activeSubscriptions.length === 0 || mrr > 0,
      },
      series: {
        schools: countByMonth(schools),
        users: countByMonth(users),
        subscriptions: countByMonth(subscriptions),
        revenue: months.map((month) => ({
          month: month.key,
          label: month.label,
          amount: revenueBuckets.get(month.key) || 0,
        })),
        activity: days.map((day) => ({ date: day, label: day.slice(5), ...dayBuckets.get(day) })),
      },
      activity,
      unavailable: [
        {
          key: 'last_login',
          label: 'Last login per account',
          reason: 'Sign-in timestamps are not stored on user records.',
        },
        {
          key: 'failed_transactions',
          label: 'Failed payment transactions',
          reason: 'Only completed payments are recorded; declined attempts are not persisted.',
        },
        {
          key: 'integration_usage',
          label: 'Integration credit consumption',
          reason: 'Credit usage is not exposed by any source this app can query.',
        },
      ],
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}