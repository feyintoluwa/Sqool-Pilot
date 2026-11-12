import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { validateImageUrl, compareEmbeddings } from "../../shared/faceVerification.ts";
import { getTeacherDescriptor, saveTeacherDescriptor } from "../../shared/faceDescriptors.ts";
import { isR2Key, keyBelongsTo, headObject, deleteObject, MAX_PHOTO_BYTES } from "../../shared/r2Storage.ts";

// Handles teacher reference photo submission with two flows:
// 1. INITIAL (no reference_photo_url yet): stores as pending_photo_url and
//    sets photo_status to "pending_approval" — admin must approve before use.
//    The client also sends a face descriptor generated locally from the selfie.
// 2. UPDATE (reference_photo_url exists): the client sends a selfie_embedding
//    generated locally. Server compares it against the stored descriptor
//    (pure cosine similarity — no AI API). If matched, updates photo + embedding.
//
// All notifications are in-app only — no email sends.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_url, selfie_embedding } = await req.json();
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
      await base44.asServiceRole.entities.Teacher.update(teacher.id, {
        pending_photo_url: selfie_url,
        photo_status: 'pending_approval' as const,
      });

      // The descriptor is stored in the admin-only TeacherFaceDescriptor entity,
      // never on the teacher record. It becomes usable once the photo is approved.
      if (selfie_embedding && Array.isArray(selfie_embedding)) {
        await saveTeacherDescriptor(base44, {
          school_id: teacher.school_id,
          teacher_id: teacher.id,
          embedding: selfie_embedding,
          source: 'enrollment',
        });
      }

      // In-app notification for the teacher
      if (teacher.email) {
        await base44.asServiceRole.entities.Notification.create({
          school_id: teacher.school_id,
          recipient_email: teacher.email,
          recipient_role: 'teacher',
          type: 'photo',
          title: 'Reference photo submitted',
          message: `Your face reference photo has been submitted to ${schoolName} for verification. A school administrator will review and approve it shortly.`,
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
          message: `${teacher.full_name} submitted a face reference photo for review.`,
          ref_id: teacher.id,
          link: '/admin/teacher-attendance',
          is_read: false,
        }).catch((e) => console.warn(`Admin notification failed: ${e.message}`));
      }

      return Response.json({ status: 'pending_approval' });
    }

    // ── UPDATE — compare embeddings server-side (no AI API) ──
    if (!selfie_embedding || !Array.isArray(selfie_embedding)) {
      if (storedKey) await deleteObject(selfie_url);
      return Response.json({ error: 'Missing selfie_embedding for verification' }, { status: 400 });
    }

    const current = await getTeacherDescriptor(base44, teacher.id);
    if (!current?.embedding) {
      if (storedKey) await deleteObject(selfie_url);
      return Response.json({ error: 'No existing face descriptor to verify against. Please contact your school administrator.' }, { status: 400 });
    }

    const result = compareEmbeddings(current.embedding, selfie_embedding);

    if (!result.matched) {
      // The shot was not the teacher — it is never kept.
      if (storedKey) await deleteObject(selfie_url);
      return Response.json({
        error: 'Face verification failed. The captured photo does not match your current reference photo. If you are unable to update your photo, please contact your school administrator.',
        similarity: result.similarity,
      }, { status: 403 });
    }

    // Face matched — update the reference photo and embedding
    const previousPhoto = teacher.reference_photo_url;
    await base44.asServiceRole.entities.Teacher.update(teacher.id, {
      reference_photo_url: selfie_url,
    });

    // Drop the photo this one replaced
    if (isR2Key(previousPhoto) && previousPhoto !== selfie_url) {
      await deleteObject(previousPhoto);
    }

    await saveTeacherDescriptor(base44, {
      school_id: teacher.school_id,
      teacher_id: teacher.id,
      embedding: selfie_embedding,
      source: 'photo_update',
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

    // In-app notification for all admins about the photo update
    for (const email of adminEmails) {
      await base44.asServiceRole.entities.Notification.create({
        school_id: teacher.school_id,
        recipient_email: email,
        recipient_role: 'admin',
        type: 'photo',
        title: 'Face reference photo updated',
        message: `${teacher.full_name} updated their face reference photo on ${schoolName}. The new photo was verified with ${result.similarity}% confidence.`,
        ref_id: teacher.id,
        link: '/admin/teacher-attendance',
        is_read: false,
      }).catch((e) => console.warn(`Admin notification failed: ${e.message}`));
    }

    return Response.json({ status: 'updated', similarity: result.similarity });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}