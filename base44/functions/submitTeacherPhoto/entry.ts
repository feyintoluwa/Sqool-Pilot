import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { validateImageUrl, verifyFaceMatch } from "../../shared/faceVerification.ts";

// Fire-and-forget email — never throws (a bad recipient won't break the flow)
// Pass `html` to send an HTML email (with the photo embedded); otherwise `body` is plain text.
async function sendEmailSafe(base44, to, subject, body, html) {
  try {
    const payload = html ? { to, subject, html } : { to, subject, body };
    await base44.asServiceRole.integrations.Core.SendEmail(payload);
  } catch (e) {
    console.warn(`Email to ${to} failed: ${e.message}`);
  }
}

// Handles teacher reference photo submission with two flows:
// 1. INITIAL (no reference_photo_url yet): stores as pending_photo_url and
//    sets photo_status to "pending_approval" — admin must approve before use.
// 2. UPDATE (reference_photo_url exists): verifies the new selfie matches the
//    current reference photo first. If matched, updates immediately and emails
//    the school admin. If not matched, rejects (prevents account takeover).

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_url } = await req.json();
    if (!teacher_id || !selfie_url) {
      return Response.json({ error: 'Missing teacher_id or selfie_url' }, { status: 400 });
    }

    validateImageUrl(selfie_url);

    // Fetch teacher record via service role (bypasses RLS)
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Security: verify the caller owns this teacher record
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json({ error: 'Not authorized to update this teacher' }, { status: 403 });
    }

    // Fetch school + admin emails once (used by both flows)
    const schools = await base44.asServiceRole.entities.School.filter({ id: teacher.school_id });
    const school = schools[0];
    const schoolName = school?.name || 'your school';

    const admins = await base44.asServiceRole.entities.SchoolAdmin.filter({
      school_id: teacher.school_id,
      status: 'active',
    });
    const adminEmails = admins.map((a) => a.email).filter(Boolean);
    // Fallback: if no SchoolAdmin records, use the school's registered admin email
    if (adminEmails.length === 0 && school?.admin_email) {
      adminEmails.push(school.admin_email);
    }

    if (!teacher.reference_photo_url) {
      // ── INITIAL submission — goes to pending approval ──
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        pending_photo_url: selfie_url,
        photo_status: 'pending_approval',
      });

      // Notify the teacher that their photo is pending admin verification
      if (teacher.email) {
        await sendEmailSafe(base44, teacher.email,
          `Reference Photo Submitted — Pending Verification`,
          [
            `Hi ${teacher.full_name},`,
            ``,
            `Your face reference photo has been submitted to ${schoolName} for verification.`,
            ``,
            `A school administrator will review and approve it shortly. You will be able to clock in with face recognition once it is approved.`,
            ``,
            `— Sqool Pilot`,
          ].join('\n'));
      }

      // Notify school admin(s) that a photo is awaiting review
      for (const email of adminEmails) {
        await sendEmailSafe(base44, email,
          `New Reference Photo Awaiting Approval — ${teacher.full_name}`,
          [
            `Hi,`,
            ``,
            `${teacher.full_name} has submitted a face reference photo for approval on ${schoolName}'s Sqool Pilot account.`,
            ``,
            `Please review and approve it in the Teacher Attendance page so they can start clocking in with face recognition.`,
            ``,
            `— Sqool Pilot`,
          ].join('\n'));

        // In-app notification for the admin
        await base44.asServiceRole.entities.Notification.create({
          school_id: teacher.school_id,
          recipient_email: email,
          recipient_role: 'admin',
          type: 'photo',
          title: 'New photo awaiting approval',
          message: `${teacher.full_name} submitted a face reference photo for review.`,
          ref_id: teacher.id,
          link: '/admin/teacher-attendance',
          is_read: false,
        }).catch((e) => console.warn(`Notification create failed: ${e.message}`));
      }

      return Response.json({ status: 'pending_approval' });
    }

    // ── UPDATE — must match current face first ──
    validateImageUrl(teacher.reference_photo_url);
    const result = await verifyFaceMatch(base44, teacher.reference_photo_url, selfie_url);

    if (!result.matched) {
      return Response.json({
        error: 'Face verification failed. The captured photo does not match your current reference photo. If you are unable to update your photo, please contact your school administrator.',
        similarity: result.similarity,
      }, { status: 403 });
    }

    // Face matched — update the reference photo immediately
    await base44.asServiceRole.entities.Teacher.update(teacher.id, {
      reference_photo_url: selfie_url,
    });

    // Audit log
    await base44.asServiceRole.entities.AuditLog.create({
      school_id: teacher.school_id,
      actor_id: user.id,
      actor_name: user.full_name || user.email,
      actor_email: user.email,
      action: 'UPDATE_REFERENCE_PHOTO',
      target_type: 'Teacher',
      target_id: teacher.id,
      target_name: teacher.full_name,
      details: JSON.stringify({ similarity: result.similarity }),
    });

    // Email school admins about the change — include the new photo so they can see it
    for (const email of adminEmails) {
      await sendEmailSafe(base44, email,
        `Face Reference Photo Updated — ${teacher.full_name}`,
        null,
        [
          `<p>Hi,</p>`,
          `<p>This is to notify you that <strong>${teacher.full_name}</strong> has updated their face reference photo on ${schoolName}'s Sqool Pilot account.</p>`,
          `<p>The new photo was automatically verified against their previous photo with ${result.similarity}% confidence before the change was applied.</p>`,
          `<p style="margin-top:12px;"><img src="${selfie_url}" alt="New reference photo" style="max-width:280px;border-radius:8px;border:1px solid #ddd;" /></p>`,
          `<p style="color:#666;font-size:12px;">If you did not expect this change, please contact the teacher to confirm.</p>`,
          `<p style="color:#666;font-size:12px;">— Sqool Pilot</p>`,
        ].join(''));
    }

    return Response.json({ status: 'updated', similarity: result.similarity });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}