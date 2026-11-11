import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { compareEmbeddings } from "../../shared/faceVerification.ts";
import { getTeacherDescriptor } from "../../shared/faceDescriptors.ts";

// Server-side face embedding comparison (no Gemini, no AI API).
// Compares a client-provided selfie embedding against the teacher's stored
// stored face descriptor. This is a pure math operation — no integration credits used.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_embedding } = await req.json();

    if (!teacher_id || !selfie_embedding || !Array.isArray(selfie_embedding)) {
      return Response.json({ error: 'Missing teacher_id or selfie_embedding' }, { status: 400 });
    }

    // Fetch teacher record
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];

    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Security: verify the caller owns this teacher record
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json({ error: 'Not authorized to verify this teacher' }, { status: 403 });
    }

    const descriptor = await getTeacherDescriptor(base44, teacher.id);
    if (!descriptor?.embedding) {
      return Response.json({ error: 'No face descriptor set for this teacher. Please set up face recognition first.' }, { status: 400 });
    }

    const result = compareEmbeddings(descriptor.embedding, selfie_embedding);
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}