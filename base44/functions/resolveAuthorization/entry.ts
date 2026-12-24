import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveAuthorizationContext } from '../../shared/authorization.ts';

// Returns the signed-in account's authorization context (including sub-admin
// campus level scoping, Teacher-shell Admin Duties, and departed-staff guards):
// the single source of truth every shell, route guard and permission check reads.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) {
      return Response.json({ authenticated: false, context: null });
    }

    const body = await req.json().catch(() => ({}));
    const isPlatformAdmin = user.role === 'admin' || user.account_type === 'platform_admin';

    // Platform staff may inspect another account (support and verification only).
    let target = user;
    if (typeof body.user_id === 'string' && body.user_id && body.user_id !== user.id) {
      if (!isPlatformAdmin) {
        return Response.json({ error: 'Only a platform admin can inspect another account' }, { status: 403 });
      }
      const rows = await base44.asServiceRole.entities.User.filter({ id: body.user_id }, '-created_date', 1, 0);
      target = (Array.isArray(rows) ? rows : rows?.items || [])[0] || null;
      if (!target) return Response.json({ error: 'Account not found' }, { status: 404 });
    }

    const action = String(body?.action || '').trim();

    if (action === 'switch_school') {
      const requestedSchoolId = String(body?.school_id || '').trim();
      if (!requestedSchoolId) {
        return Response.json({ error: 'school_id is required' }, { status: 400 });
      }
      const { context, patch } = await resolveAuthorizationContext(base44, target, {
        force: true,
        preferredSchoolId: requestedSchoolId,
      });
      if (context?.school_id !== requestedSchoolId) {
        return Response.json(
          { error: 'You do not have access to that school.' },
          { status: 403 }
        );
      }
      await base44.asServiceRole.entities.User.update(target.id, {
        ...(patch || {}),
        my_class_ids: [],
      }).catch(() => ({}));
      return Response.json({ authenticated: true, context });
    }

    const { context, patch } = await resolveAuthorizationContext(base44, target, {
      force: body?.force === true,
    });

    if (patch && Object.keys(patch).length) {
      // Persisted with the service role: the account holder can never write these.
      await base44.asServiceRole.entities.User.update(target.id, patch).catch(() => ({}));
    }

    return Response.json({ authenticated: true, context });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}