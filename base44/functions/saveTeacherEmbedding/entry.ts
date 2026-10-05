import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

// Saves a locally-generated face embedding to the teacher's record.
// Used during legacy migration: when a teacher with an approved reference photo
// but no stored embedding visits attendance, the browser generates the embedding
// from the reference photo and sends it here for secure storage.
//
// No AI API is called — the embedding is generated client-side.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, embedding } = await req.json();
    if (!teacher_id || !embedding || !Array.isArray(embedding)) {
      return Response.json({ error: 'Missing teacher_id or embedding' }, { status: 400 });
    }

    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Security: verify the caller owns this teacher record
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json({ error: 'Not authorized to update this teacher' }, { status: 403 });
    }

    // Only save embedding if the teacher has an approved reference photo
    if (teacher.photo_status !== 'approved' || !teacher.reference_photo_url) {
      return Response.json({ error: 'Reference photo not approved' }, { status: 400 });
    }

    await base44.asServiceRole.entities.Teacher.update(teacher.id, {
      face_embedding: embedding,
      face_embedding_model: 'facenet-v1',
      face_embedding_date: new Date().toISOString(),
    });

    return Response.json({ status: 'saved' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}