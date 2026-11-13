import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { validateImageUrl } from "../../shared/faceVerification.ts";
import { isR2Key, keyBelongsTo, headObject, deleteObject, MAX_PHOTO_BYTES } from "../../shared/r2Storage.ts";

// Handles a teacher's reference photo submission — the first photo or a replacement.
//
// Trust boundary: neither the photo nor the face template that guards clock-in is
// taken from the teacher's browser. Every submitted photo waits for a school admin
// to approve it, and the stored face descriptor is derived from that approved photo
// by the approving admin's session (see reviewTeacherPhoto). An embedding sent with
// this request is ignored, so a hand-crafted or borrowed vector can never become the
// template a teacher is later checked against.
//
// A replacement photo never interrupts clock-in: the current approved photo stays in
// place (and in use) until an admin approves the new one.
//
// All notifications are in-app only — no email sends.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_url } = await req.json();
    if (!teacher_id || !selfie_url) {
      return Response.json({ error: 'Missing teacher_id or selfie_url' }, { status: 400 });
    }

    // Fetch teacher record via service role (bypasses RLS)
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Security: verify the caller owns this teacher record
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json({ error: 'Not authorized to update this teacher' }, { status: 403 });
    }

    // The photo is either a private stored key (current flow) or a legacy hosted URL.
    const storedKey = isR2Key(selfie_url);
    if (storedKey) {
      if (!keyBelongsTo(selfie_url, teacher.school_id, teacher.id)) {
        return Response.json({ error: 'Invalid photo reference' }, { status: 403 });
      }
      const stored = await headObject(selfie_url);
      if (!stored.exists) {
        return Response.json({ error: 'The uploaded photo could not be found. Please try again.' }, { status: 400 });
      }
      if (stored.size > MAX_PHOTO_BYTES) {
        await deleteObject(selfie_url);
        return Response.json({ error: 'That photo is too large. Please take a new one.' }, { status: 400 });
      }
    } else {
      validateImageUrl(selfie_url);
    }

    // Fetch school + admin emails for the review notifications
    const schools = await base44.asServiceRole.entities.School.filter({ id: teacher.school_id });
    const school = schools[0];
    const schoolName = school?.name || 'your school';

    const admins = await base44.asServiceRole.entities.SchoolAdmin.filter({
      school_id: teacher.school_id,
      status: 'active',
    });
    const adminEmails = admins.map((a) => a.email).filter(Boolean);
    if (adminEmails.length === 0 && school?.admin_email) {
      adminEmails.push(school.admin_email);
    }

    // A replacement keeps the approved photo (and therefore clock-in) working until
    // an admin signs off on the new one.
    const hasApprovedPhoto = teacher.photo_status === 'approved' && !!teacher.reference_photo_url;
    const previousPending = teacher.pending_photo_url;

    await base44.asServiceRole.entities.Teacher.update(teacher.id, {
      pending_photo_url: selfie_url,
      photo_status: hasApprovedPhoto ? 'approved' : 'pending_approval',
    });

    // Drop a superseded, never-approved photo
    if (isR2Key(previousPending) && previousPending !== selfie_url) {
      await deleteObject(previousPending).catch(() => {});
    }

    // In-app notification for the teacher
    if (teacher.email) {
      await base44.asServiceRole.entities.Notification.create({
        school_id: teacher.school_id,
        recipient_email: teacher.email,
        recipient_role: 'teacher',
        type: 'photo',
        title: hasApprovedPhoto ? 'New reference photo submitted' : 'Reference photo submitted',
        message: hasApprovedPhoto
          ? `Your new face reference photo has been submitted to ${schoolName} for verification. Your current photo stays in use until an administrator approves it.`
          : `Your face reference photo has been submitted to ${schoolName} for verification. A school administrator will review and approve it shortly.`,
        ref_id: teacher.id,
        link: '/teacher/my-attendance',
        is_read: false,
      }).catch((e) => console.warn(`Teacher notification failed: ${e.message}`));
    }

    // In-app notification for all admins
    for (const email of adminEmails) {
      await base44.asServiceRole.entities.Notification.create({
        school_id: teacher.school_id,
        recipient_email: email,
        recipient_role: 'admin',
        type: 'photo',
        title: 'New photo awaiting approval',
        message: hasApprovedPhoto
          ? `${teacher.full_name} submitted a replacement face reference photo for review.`
          : `${teacher.full_name} submitted a face reference photo for review.`,
        ref_id: teacher.id,
        link: '/admin/teacher-attendance',
        is_read: false,
      }).catch((e) => console.warn(`Admin notification failed: ${e.message}`));
    }

    return Response.json({ status: hasApprovedPhoto ? 'pending_update' : 'pending_approval' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}