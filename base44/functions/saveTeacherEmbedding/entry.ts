import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { saveTeacherDescriptor } from "../../shared/faceDescriptors.ts";

// Saves a locally-generated face descriptor for the signed-in teacher.
// Used when a teacher has an approved reference photo but no descriptor yet:
// the browser generates it from that photo and sends it here for storage.
//
// The descriptor is written to the admin-only TeacherFaceDescriptor entity —
// never onto the teacher record. No AI API is called.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, embedding } = await req.json().catch(() => ({}));
    if (!teacher_id || !Array.isArray(embedding) || embedding.length !== 128) {
      return Response.json({ error: 'Missing teacher_id or a valid 128-value descriptor' }, { status: 400 });
    }

    const teacherRes = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teacherRes?.[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Security: verify the caller owns this teacher record
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json({ error: 'Not authorized to update this teacher' }, { status: 403 });
    }

    // Only save a descriptor for an approved reference photo
    if (teacher.photo_status !== 'approved' || !teacher.reference_photo_url) {
      return Response.json({ error: 'Reference photo not approved' }, { status: 400 });
    }

    await saveTeacherDescriptor(base44, {
      school_id: teacher.school_id,
      teacher_id: teacher.id,
      embedding,
      source: 'backfill',
    });

    return Response.json({ status: 'saved' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}