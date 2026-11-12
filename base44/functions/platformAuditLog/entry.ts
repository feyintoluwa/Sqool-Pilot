import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { PLATFORM_ACTION_LABELS, isPlatformAdmin } from '../../shared/platform.ts';

const asList = (result) =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

const CATEGORIES = ['school', 'subscription', 'inspection', 'settings', 'access'];

/** The append-only platform audit trail, newest first. */
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isPlatformAdmin(user)) {
      return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const limit = Math.min(Math.max(Number(body.limit) || 25, 1), 50);
    const search = String(body.search || '').trim();
    const category = String(body.category || 'all');

    const clauses = [];
    if (CATEGORIES.includes(category)) clauses.push({ category });
    if (search) {
      clauses.push({
        $or: [
          { actor_name: { $regex: search } },
          { actor_email: { $regex: search } },
          { action: { $regex: search } },
          { school_name: { $regex: search } },
          { target_name: { $regex: search } },
          { details: { $regex: search } },
        ],
      });
    }
    const query = clauses.length === 1 ? clauses[0] : clauses.length ? { $and: clauses } : {};

    const svc = base44.asServiceRole;
    const page = await svc.entities.PlatformAuditLog.filter(query, {
      sort: '-created_date',
      limit,
      cursor: body.cursor || null,
    });
    const records = asList(page);
    const total = await svc.entities.PlatformAuditLog.count(query).catch(() => records.length);

    return Response.json({
      items: records.map((record) => ({
        ...record,
        action_label: PLATFORM_ACTION_LABELS[record.action] || record.action,
      })),
      total,
      has_more: !!page?.has_more,
      next_cursor: page?.next_cursor || null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}