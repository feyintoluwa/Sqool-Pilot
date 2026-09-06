import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

// Admin-only: approves or rejects a teacher's pending reference photo.
// Approve moves pending_photo_url → reference_photo_url and sets status to "approved".
// Reject clears pending_photo_url and sets status to "rejected".

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Only school admins or platform admins can review
    const isAdmin = user.app_role === 'admin' || user.role === 'admin';
    if (!isAdmin) {
      return Response.json({ error: 'Only admins can review photos' }, { status: 403 });
    }

    const { teacher_id, action } = await req.json();
    if (!teacher_id || !['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'Invalid request' }, { status: 400 });
    }

    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // School admin can only review teachers in their own school
    if (user.role !== 'admin' && teacher.school_id !== user.school_id) {
      return Response.json({ error: 'Not authorized' }, { status: 403 });
    }

    if (teacher.photo_status !== 'pending_approval' || !teacher.pending_photo_url) {
      return Response.json({ error: 'No pending photo to review' }, { status: 400 });
    }

    if (action === 'approve') {
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        reference_photo_url: teacher.pending_photo_url,
        pending_photo_url: null,
        photo_status: 'approved',
      });

      await base44.asServiceRole.entities.AuditLog.create({
        school_id: teacher.school_id,
        actor_id: user.id,
        actor_name: user.full_name || user.email,
        actor_email: user.email,
        action: 'APPROVE_REFERENCE_PHOTO',
        target_type: 'Teacher',
        target_id: teacher.id,
        target_name: teacher.full_name,
        details: JSON.stringify({ approved_photo: teacher.pending_photo_url }),
      });

      return Response.json({ status: 'approved' });
    } else {
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        pending_photo_url: null,
        photo_status: 'rejected',
      });

      await base44.asServiceRole.entities.AuditLog.create({
        school_id: teacher.school_id,
        actor_id: user.id,
        actor_name: user.full_name || user.email,
        actor_email: user.email,
        action: 'REJECT_REFERENCE_PHOTO',
        target_type: 'Teacher',
        target_id: teacher.id,
        target_name: teacher.full_name,
      });

      return Response.json({ status: 'rejected' });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}