import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveAuthorizationContext } from '../../shared/authorization.ts';

// Returns the signed-in account's authorization context: the single source of
// truth every shell, route guard and permission check reads.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) {
      return Response.json({ authenticated: false, context: null });
    }

    const body = await req.json().catch(() => ({}));
    const { context, patch } = await resolveAuthorizationContext(base44, user, {
      force: body?.force === true,
    });

    if (patch && Object.keys(patch).length) {
      // Persisted with the service role: the account holder can never write these.
      await base44.asServiceRole.entities.User.update(user.id, patch).catch(() => ({}));
    }

    return Response.json({ authenticated: true, context });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}