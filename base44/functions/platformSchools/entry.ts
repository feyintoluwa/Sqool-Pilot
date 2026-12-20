import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isPlatformAdmin } from '../../shared/platform.ts';

const asList = (result) =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

const STATUS_TO_SUBSCRIPTION = {
  trial: 'trial',
  active_plan: 'active',
  pending_payment: 'pending_payment',
  expired: 'expired',
  suspended_plan: 'suspended',
};

const newest = (a, b) => {
  const first = a ? new Date(a).getTime() : 0;
  const second = b ? new Date(b).getTime() : 0;
  return first >= second ? a : b;
};

/**
 * School directory: search, filters, sorting and pagination all run in the
 * database, then the matching subscriptions and owner names are joined onto
 * the page only.
 */
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isPlatformAdmin(user)) {
      return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const limit = Math.min(Math.max(Number(body.limit) || 20, 1), 50);
    const search = String(body.search || '').trim();
    const status = String(body.status || 'all');
    const plan = String(body.plan || 'all');
    const sort = String(body.sort || 'recent');
    const svc = base44.asServiceRole;

    // Subscription-based filters resolve to a set of school ids first.
    const subscriptionQuery = {};
    if (['basic', 'pro', 'max'].includes(plan)) subscriptionQuery.current_plan = plan;
    if (STATUS_TO_SUBSCRIPTION[status]) subscriptionQuery.subscription_status = STATUS_TO_SUBSCRIPTION[status];

    let restrictToSchoolIds = null;
    if (Object.keys(subscriptionQuery).length) {
      const matched = asList(await svc.entities.Subscription.filter(subscriptionQuery, '-created_date', 2000));
      restrictToSchoolIds = [...new Set(matched.map((sub) => sub.school_id).filter(Boolean))];
      if (!restrictToSchoolIds.length) {
        return Response.json({ items: [], total: 0, has_more: false, next_cursor: null });
      }
    }

    const clauses = [];
    if (restrictToSchoolIds) clauses.push({ id: { $in: restrictToSchoolIds.slice(0, 500) } });
    if (status === 'suspended') clauses.push({ platform_status: 'suspended' });
    if (status === 'active') {
      clauses.push({ $or: [{ platform_status: 'active' }, { platform_status: { $exists: false } }] });
    }
    if (search) {
      clauses.push({
        $or: [
          { name: { $regex: search } },
          { username: { $regex: search } },
          { admin_email: { $regex: search } },
          { admin_phone: { $regex: search } },
        ],
      });
    }
    const query = clauses.length === 1 ? clauses[0] : clauses.length ? { $and: clauses } : {};

    const decorate = async (schools) => {
      const ids = schools.map((school) => school.id);
      if (!ids.length) return [];
      const [subscriptionsRaw, adminsRaw] = await Promise.all([
        svc.entities.Subscription.filter({ school_id: { $in: ids } }, '-created_date', 200).catch(() => []),
        svc.entities.SchoolAdmin.filter({ school_id: { $in: ids } }, '-created_date', 200).catch(() => []),
      ]);
      const subscriptions = asList(subscriptionsRaw);
      const admins = asList(adminsRaw);

      const subscriptionBySchool = new Map();
      subscriptions.forEach((sub) => {
        if (!subscriptionBySchool.has(sub.school_id)) subscriptionBySchool.set(sub.school_id, sub);
      });

      return schools.map((school) => {
        const subscription = subscriptionBySchool.get(school.id) || null;
        const owner =
          admins.find((record) => record.school_id === school.id && record.user_id && record.user_id === school.created_by_id) ||
          admins.find((record) => record.school_id === school.id && record.is_owner) ||
          admins.find((record) => record.school_id === school.id);
        return {
          id: school.id,
          name: school.name,
          username: school.username,
          school_type: school.school_type,
          city: school.city,
          state: school.state,
          admin_email: school.admin_email,
          admin_phone: school.admin_phone,
          created_date: school.created_date,
          platform_status: school.platform_status || 'active',
          owner_name: owner?.full_name || '',
          last_activity: newest(school.updated_date, subscription?.updated_date),
          subscription: subscription
            ? {
                id: subscription.id,
                plan: subscription.current_plan,
                status: subscription.subscription_status,
                expiry_date: subscription.expiry_date,
                billing_mode: subscription.billing_mode,
              }
            : null,
        };
      });
    };

    // Expiry order needs the joined subscription, so it pages an ordered slice.
    if (sort === 'expiry') {
      const allSchools = asList(await svc.entities.School.filter(query, '-created_date', 500));
      const rows = await decorate(allSchools);
      rows.sort((a, b) => {
        const first = a.subscription?.expiry_date ? new Date(a.subscription.expiry_date).getTime() : Number.MAX_SAFE_INTEGER;
        const second = b.subscription?.expiry_date ? new Date(b.subscription.expiry_date).getTime() : Number.MAX_SAFE_INTEGER;
        return first - second;
      });
      const offset = Math.max(Number(body.cursor) || 0, 0);
      const items = rows.slice(offset, offset + limit);
      return Response.json({
        items,
        total: rows.length,
        has_more: offset + limit < rows.length,
        next_cursor: offset + limit < rows.length ? String(offset + limit) : null,
        capped: allSchools.length >= 500,
      });
    }

    const sortSpec = sort === 'name' ? 'name' : '-created_date';
    const page = await svc.entities.School.filter(query, {
      sort: sortSpec,
      limit,
      cursor: body.cursor || null,
    });
    const schools = asList(page);
    const total = await svc.entities.School.count(query).catch(() => schools.length);

    return Response.json({
      items: await decorate(schools),
      total,
      has_more: !!page?.has_more,
      next_cursor: page?.next_cursor || null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}