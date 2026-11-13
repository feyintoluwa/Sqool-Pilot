import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { canManageParents } from '../../shared/schoolAdminAccess.ts';
import { syncParentStudentIds } from '../../shared/parentStudentIds.ts';

// A parent's self-claim (admission number + date of birth) only creates a
// PENDING link. This endpoint is where a school administrator approves or
// rejects it — the approval is what grants the parent access to the child,
// and only the school can give it.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 || e.status === 403 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const linkId = String(body.link_id || '').trim();
    const action = String(body.action || '').trim();

    if (!/^[a-f0-9]{24}$/i.test(linkId)) {
      return Response.json({ error: 'Link not found' }, { status: 404 });
    }
    if (action !== 'approve' && action !== 'reject') {
      return Response.json({ error: 'action must be approve or reject' }, { status: 400 });
    }

    const svc = base44.asServiceRole;
    const links = await svc.entities.ParentStudentLink.filter({ id: linkId });
    const link = links[0];
    if (!link) return Response.json({ error: 'Link not found' }, { status: 404 });

    if (!(await canManageParents(base44, user, link.school_id))) {
      return Response.json({ error: 'You cannot manage parents for this school' }, { status: 403 });
    }

    if ((link.status || 'approved') !== 'pending') {
      return Response.json({ error: 'This request has already been reviewed' }, { status: 400 });
    }

    const status = action === 'approve' ? 'approved' : 'rejected';
    await svc.entities.ParentStudentLink.update(link.id, {
      status,
      approved_by: user.email,
      approved_at: new Date().toISOString(),
      decision_note: typeof body.note === 'string' ? body.note.slice(0, 500) : null,
    });

    if (status === 'approved') {
      const parentUsers = await svc.entities.User.filter({ email: link.parent_email });
      const parent = parentUsers[0] || null;
      if (parent && parent.app_role !== 'admin' && parent.app_role !== 'teacher') {
        await svc.entities.User.update(parent.id, {
          app_role: 'parent',
          school_id: link.school_id,
        });
      }
    }

    // Access is derived from approved links only, so the parent's trusted
    // student_ids is rebuilt here.
    const studentIds = await syncParentStudentIds(base44, { email: link.parent_email });

    return Response.json({ success: true, status, student_ids: studentIds });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}