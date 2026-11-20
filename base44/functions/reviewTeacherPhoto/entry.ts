import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { deleteTeacherDescriptor, saveTeacherDescriptor } from "../../shared/faceDescriptors.ts";
import { isR2Key, deleteObject } from "../../shared/r2Storage.ts";

// Admin-only: approves or rejects a teacher's pending reference photo.
// Approve moves pending_photo_url → reference_photo_url and sets status to "approved".
// Reject clears pending_photo_url and sets status to "rejected".
//
// This is where an approved photo's template is certified: the approving admin's
// browser derives the descriptor from the photo being approved and sends it here, so
// the template a teacher is checked against always matches the photo the school
// signed off on. A teacher's face setup already created a working descriptor, so a
// photo that cannot be read here simply keeps the template already in place.
// All notifications are in-app only — no email sends.

const isValidDescriptor = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length === 128 &&
  value.every((v) => typeof v === 'number' && Number.isFinite(v));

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

    const { teacher_id, action, embedding } = await req.json();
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

    // A first photo waits as "pending_approval"; a replacement keeps the teacher's
    // existing approved photo live and is only flagged by pending_photo_url.
    if (!teacher.pending_photo_url) {
      return Response.json({ error: 'No pending photo to review' }, { status: 400 });
    }

    // Fetch school name for the notification
    const schools = await base44.asServiceRole.entities.School.filter({ id: teacher.school_id });
    const schoolName = schools[0]?.name || 'your school';

    if (action === 'approve') {
      const previousPhoto = teacher.reference_photo_url;
      const approvedPhoto = teacher.pending_photo_url;

      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        reference_photo_url: approvedPhoto,
        pending_photo_url: null,
        photo_status: 'approved',
      });

      // Store the template the admin's browser derived from this exact photo.
      // Without one, the teacher has no face template and cannot clock in until
      // the school generates it (Teachers page → Face descriptors).
      const descriptor = isValidDescriptor(embedding) ? embedding : null;
      if (descriptor) {
        await saveTeacherDescriptor(base44, {
          school_id: teacher.school_id,
          teacher_id: teacher.id,
          embedding: descriptor,
          source: 'enrollment',
          certified: true,
        });
      }

      // Drop the approved photo this one replaced
      if (isR2Key(previousPhoto) && previousPhoto !== approvedPhoto) {
        await deleteObject(previousPhoto).catch(() => {});
      }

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
        details: JSON.stringify({
          approved_photo: approvedPhoto,
          descriptor_generated: !!descriptor,
        }),
      });

      return Response.json({ status: 'approved', descriptor: !!descriptor });
    } else {
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        pending_photo_url: null,
        // A rejected replacement leaves the photo already in use (and clock-in) untouched.
        photo_status: teacher.reference_photo_url ? 'approved' : 'rejected',
      });

      // A rejected first photo leaves no usable descriptor behind — but a rejected
      // replacement must not wipe the template of the photo still in use.
      if (!teacher.reference_photo_url) {
        await deleteTeacherDescriptor(base44, teacher.id);
      }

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
          message: teacher.reference_photo_url
            ? `Your new face reference photo was not approved by ${schoolName}. Your current photo stays in use — you can submit a clearer one any time.`
            : `Your face reference photo was not approved by ${schoolName}. Please submit a new, clear photo.`,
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