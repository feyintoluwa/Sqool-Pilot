import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

// Admin-only: approves or rejects a teacher's pending reference photo.
// Approve moves pending_photo_url → reference_photo_url and sets status to "approved".
// Reject clears pending_photo_url and sets status to "rejected".

// Fire-and-forget email — never throws (a bad recipient won't break the flow)
async function sendEmailSafe(base44, to, subject, body) {
  try {
    await base44.asServiceRole.integrations.Core.SendEmail({ to, subject, body });
  } catch (e) {
    console.warn(`Email to ${to} failed: ${e.message}`);
  }
}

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

    // Fetch school name for the email
    const schools = await base44.asServiceRole.entities.School.filter({ id: teacher.school_id });
    const schoolName = schools[0]?.name || 'your school';

    if (action === 'approve') {
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        reference_photo_url: teacher.pending_photo_url,
        pending_photo_url: null,
        photo_status: 'approved',
      });

      // Notify the teacher their photo was approved
      if (teacher.email) {
        await sendEmailSafe(base44, teacher.email,
          `Reference Photo Approved`,
          [
            `Hi ${teacher.full_name},`,
            ``,
            `Your face reference photo has been approved by ${schoolName}.`,
            ``,
            `You can now clock in for attendance using face recognition.`,
            ``,
            `— Sqool Pilot`,
          ].join('\n'));

        // In-app notification for the teacher
        await base44.asServiceRole.entities.Notification.create({
          school_id: teacher.school_id,
          recipient_email: teacher.email,
          recipient_role: 'teacher',
          type: 'photo',
          title: 'Reference photo approved',
          message: 'Your face reference photo was approved. You can now clock in with face recognition.',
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
        face_embedding: null,
        face_embedding_model: null,
        face_embedding_date: null,
      });

      // Notify the teacher their photo was rejected
      if (teacher.email) {
        await sendEmailSafe(base44, teacher.email,
          `Reference Photo Rejected`,
          [
            `Hi ${teacher.full_name},`,
            ``,
            `Your face reference photo submission was not approved by ${schoolName}.`,
            ``,
            `Please submit a new, clear photo for verification. Make sure your face is well-lit, centered, and clearly visible.`,
            ``,
            `— Sqool Pilot`,
          ].join('\n'));

        // In-app notification for the teacher
        await base44.asServiceRole.entities.Notification.create({
          school_id: teacher.school_id,
          recipient_email: teacher.email,
          recipient_role: 'teacher',
          type: 'photo',
          title: 'Reference photo rejected',
          message: 'Your face reference photo was not approved. Please submit a new, clear photo.',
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