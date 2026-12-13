import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const ALLOWED_ACTIONS = new Set([
  'viewed',
  'support_viewed',
  'stage_changed',
  'note_added',
  'message_sent',
  'document_requested',
  'hired',
]);

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const isSuperAdmin = user.role === 'admin';
    const isSchoolAdmin = user.app_role === 'admin' && Boolean(user.school_id);
    if (!isSuperAdmin && !isSchoolAdmin) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const mode = String(body.mode || 'log').trim().toLowerCase();
    const applicationId = String(body.applicationId || '').trim();
    if (!applicationId) {
      return Response.json({ error: 'Application ID is required.' }, { status: 400 });
    }

    const svc = base44.asServiceRole;
    const apps = await svc.entities.Application.filter({ id: applicationId });
    const app = (apps || [])[0];
    if (!app) {
      return Response.json({ error: 'Application not found.' }, { status: 404 });
    }

    const isOwnSchoolAdmin = isSchoolAdmin && app.school_id === user.school_id;
    if (!isOwnSchoolAdmin && !isSuperAdmin) {
      return Response.json(
        { error: 'Forbidden: you can only access applications for your own school.' },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();

    // Super admin support view — requires explicit support reason and always logs
    if (mode === 'support_view') {
      if (!isSuperAdmin) {
        return Response.json({ error: 'Forbidden: super admins only.' }, { status: 403 });
      }
      const supportReason = String(body.supportReason || '').trim().slice(0, 400);
      if (supportReason.length < 5) {
        return Response.json(
          { error: 'A support reason (at least 5 characters) is required to view applicant data.' },
          { status: 400 }
        );
      }

      await svc.entities.ApplicationAuditLog.create({
        application_id: app.id,
        school_id: app.school_id,
        actor_user_id: user.id,
        actor_email: user.email || user.full_name || user.id,
        actor_role: 'super_admin_support',
        action: 'support_viewed',
        details: `Support view: ${supportReason}`,
        created_at: nowIso,
      });

      return Response.json({ application: app }, { status: 200 });
    }

    // Standard audit log recording
    const action = String(body.action || 'viewed').trim();
    if (!ALLOWED_ACTIONS.has(action)) {
      return Response.json({ error: 'Invalid audit action.' }, { status: 400 });
    }

    const details = String(body.details || '').trim().slice(0, 600);
    const actorRole = isOwnSchoolAdmin ? 'school_admin' : 'super_admin_support';
    const effectiveAction =
      actorRole === 'super_admin_support' && action === 'viewed' ? 'support_viewed' : action;

    await svc.entities.ApplicationAuditLog.create({
      application_id: app.id,
      school_id: app.school_id,
      actor_user_id: user.id,
      actor_email: user.email || user.full_name || user.id,
      actor_role: actorRole,
      action: effectiveAction,
      details: details || `${effectiveAction.replace('_', ' ')} application`,
      created_at: nowIso,
    });

    return Response.json({ success: true }, { status: 200 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not record audit log.' },
      { status: 500 }
    );
  }
}
