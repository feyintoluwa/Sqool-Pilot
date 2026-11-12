import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { deleteTeacherDescriptor } from "../../shared/faceDescriptors.ts";
import { isR2Key, deleteObject } from "../../shared/r2Storage.ts";

// Admin-only: approves or rejects a teacher's pending reference photo.
// Approve moves pending_photo_url → reference_photo_url and sets status to "approved".
// Reject clears pending_photo_url and sets status to "rejected".
// All notifications are in-app only — no email sends.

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

    // Fetch school name for the notification
    const schools = await base44.asServiceRole.entities.School.filter({ id: teacher.school_id });
    const schoolName = schools[0]?.name || 'your school';

    if (action === 'approve') {
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        reference_photo_url: teacher.pending_photo_url,
        pending_photo_url: null,
        photo_status: 'approved',
      });

      // In-app notification for the teacher
      if (teacher.email) {
        await base44.asServiceRole.entities.Notification.create({
          school_id: teacher.school_id,
          recipient_email: teacher.email,
          recipient_role: 'teacher',
          type: 'photo',
          title: 'Reference photo approved',
          message: `Your face reference photo has been approved by ${schoolName}. You can now clock in with face recognition.`,
          ref_id: teacher.id,
          link: '/teacher/my-attendance',
          is_read: false,
        }).catch((e) => console.warn(`Notification create failed: ${e.message}`));
      }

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

      // A rejected photo leaves no usable descriptor behind.
      await deleteTeacherDescriptor(base44, teacher.id);

      // Remove the rejected photo from private storage.
      if (isR2Key(teacher.pending_photo_url)) {
        await deleteObject(teacher.pending_photo_url);
      }

      // In-app notification for the teacher
      if (teacher.email) {
        await base44.asServiceRole.entities.Notification.create({
          school_id: teacher.school_id,
          recipient_email: teacher.email,
          recipient_role: 'teacher',
          type: 'photo',
          title: 'Reference photo rejected',
          message: `Your face reference photo was not approved by ${schoolName}. Please submit a new, clear photo.`,
          ref_id: teacher.id,
          link: '/teacher/my-attendance',
          is_read: false,
        }).catch((e) => console.warn(`Notification create failed: ${e.message}`));
      }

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