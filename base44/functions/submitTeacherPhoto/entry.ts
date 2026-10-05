import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { validateImageUrl, compareEmbeddings } from "../../shared/faceVerification.ts";

// Fire-and-forget email — never throws (a bad recipient won't break the flow)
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
//    The client also sends a face_embedding generated locally from the selfie.
// 2. UPDATE (reference_photo_url exists): the client sends a selfie_embedding
//    generated locally. Server compares it against the stored face_embedding
//    (pure cosine similarity — no AI API). If matched, updates photo + embedding.
//
// No Gemini or other paid AI API is called — all face recognition is local.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_url, selfie_embedding } = await req.json();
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
    if (adminEmails.length === 0 && school?.admin_email) {
      adminEmails.push(school.admin_email);
    }

    if (!teacher.reference_photo_url) {
      // ── INITIAL submission — goes to pending approval ──
      // Store the embedding now so it's ready when admin approves
      const updateData = {
        pending_photo_url: selfie_url,
        photo_status: 'pending_approval' as const,
      };
      // Only store embedding if provided
      if (selfie_embedding && Array.isArray(selfie_embedding)) {
        Object.assign(updateData, {
          face_embedding: selfie_embedding,
          face_embedding_model: 'facenet-v1',
          face_embedding_date: new Date().toISOString(),
        });
      }
      await base44.asServiceRole.entities.Teacher.update(teacher.id, updateData);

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

    // ── UPDATE — compare embeddings server-side (no AI API) ──
    if (!selfie_embedding || !Array.isArray(selfie_embedding)) {
      return Response.json({ error: 'Missing selfie_embedding for verification' }, { status: 400 });
    }

    if (!teacher.face_embedding || !Array.isArray(teacher.face_embedding)) {
      return Response.json({ error: 'No existing face embedding to verify against. Please contact your school administrator.' }, { status: 400 });
    }

    const result = compareEmbeddings(teacher.face_embedding, selfie_embedding);

    if (!result.matched) {
      return Response.json({
        error: 'Face verification failed. The captured photo does not match your current reference photo. If you are unable to update your photo, please contact your school administrator.',
        similarity: result.similarity,
      }, { status: 403 });
    }

    // Face matched — update the reference photo and embedding
    await base44.asServiceRole.entities.Teacher.update(teacher.id, {
      reference_photo_url: selfie_url,
      face_embedding: selfie_embedding,
      face_embedding_model: 'facenet-v1',
      face_embedding_date: new Date().toISOString(),
    });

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