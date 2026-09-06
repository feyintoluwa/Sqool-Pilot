import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { validateImageUrl, verifyFaceMatch } from "../../shared/faceVerification.ts";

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

    if (!teacher.reference_photo_url) {
      // ── INITIAL submission — goes to pending approval ──
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        pending_photo_url: selfie_url,
        photo_status: 'pending_approval',
      });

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

    // Email school admins about the change (fire-and-forget)
    const admins = await base44.asServiceRole.entities.SchoolAdmin.filter({
      school_id: teacher.school_id,
      status: 'active',
    });
    const adminEmails = admins.map((a) => a.email).filter(Boolean);

    if (adminEmails.length > 0) {
      const schools = await base44.asServiceRole.entities.School.filter({ id: teacher.school_id });
      const schoolName = schools[0]?.name || 'your school';

      for (const email of adminEmails) {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: email,
          subject: `Face Reference Photo Updated — ${teacher.full_name}`,
          body: [
            `Hi,`,
            ``,
            `This is to notify you that ${teacher.full_name} has updated their face reference photo on ${schoolName}'s Sqool Pilot account.`,
            ``,
            `The new photo was automatically verified against their previous photo with ${result.similarity}% confidence before the change was applied.`,
            ``,
            `If you did not expect this change, please contact the teacher to confirm.`,
            ``,
            `— Sqool Pilot`,
          ].join('\n'),
        });
      }
    }

    return Response.json({ status: 'updated', similarity: result.similarity });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}