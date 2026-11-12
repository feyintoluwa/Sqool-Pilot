import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveAuthorizationContext } from '../../shared/authorization.ts';

// One-time (and repeatable) migration of existing accounts into the explicit
// authorization structure. Nothing is deleted and no school record is touched:
// each account is mapped to the account type, school and role its existing
// records already prove, and anything ambiguous is flagged for the owner.
//
// Runs in slices so it never times out: pass the returned next_skip back in,
// and optionally an `emails` list to migrate only those accounts.
async function runBatch(base44, batch, nextSkip, total) {
  const svc = base44.asServiceRole;
  const summary = {
    total,
    scanned: 0,
    platform_admins: 0,
    school_users: 0,
    needs_owner_review: 0,
    unassigned: 0,
    failed: 0,
    review_reasons: {},
    errors: [],
  };

  for (const user of batch) {
    summary.scanned += 1;
    try {
      const { context, patch } = await resolveAuthorizationContext(base44, user, { force: true });
      if (patch && Object.keys(patch).length) {
        await svc.entities.User.update(user.id, patch);
      }
      if (context.account_type === 'platform_admin') summary.platform_admins += 1;
      else if (context.auth_state === 'needs_owner_review') {
        summary.needs_owner_review += 1;
        const reason = context.review_reason || 'unknown';
        summary.review_reasons[reason] = (summary.review_reasons[reason] || 0) + 1;
      } else if (context.account_type === 'school_user') summary.school_users += 1;
      else summary.unassigned += 1;
    } catch (error) {
      summary.failed += 1;
      if (summary.errors.length < 5) summary.errors.push(`${user.email}: ${error.message}`);
    }
  }

  return Response.json({ success: true, summary, next_skip: nextSkip });
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const caller = await base44.auth.me().catch(() => null);
    if (!caller) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (caller.role !== 'admin' && caller.account_type !== 'platform_admin') {
      return Response.json({ error: 'Only a platform admin can run this migration' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const skip = Math.max(Number(body.skip) || 0, 0);
    const limit = Math.min(Math.max(Number(body.limit) || 20, 1), 40);

    const svc = base44.asServiceRole;
    const all = await svc.entities.User.list();
    const users = Array.isArray(all) ? all : all?.items || [];

    const targets = Array.isArray(body.emails)
      ? body.emails.map((value) => String(value || '').trim().toLowerCase()).filter(Boolean)
      : null;

    if (targets) {
      const matched = users.filter((user) => targets.includes(String(user.email || '').toLowerCase()));
      const batch = matched.slice(skip, skip + limit);
      const nextSkip = skip + batch.length < matched.length ? skip + batch.length : null;
      return await runBatch(base44, batch, nextSkip, matched.length);
    }

    const batch = users.slice(skip, skip + limit);
    const nextSkip = skip + batch.length < users.length ? skip + batch.length : null;
    return await runBatch(base44, batch, nextSkip, users.length);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}