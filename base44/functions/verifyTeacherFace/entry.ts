import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { validateImageUrl, verifyFaceMatch } from "../../shared/faceVerification.ts";

// Compares a live selfie with the teacher's reference photo using a vision-capable
// LLM (InvokeLLM, automatic model) instead of AWS Rekognition. Both image URLs are
// passed to the LLM; the verdict is thresholded server-side.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_url } = await req.json();

    if (!teacher_id || !selfie_url) {
      return Response.json({ error: 'Missing teacher_id or selfie_url' }, { status: 400 });
    }

    // Validate both image URLs before any work
    validateImageUrl(selfie_url);

    // Fetch teacher record
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];

    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });
    if (!teacher.reference_photo_url) {
      return Response.json({ error: 'No reference photo set for this teacher. Please set up face recognition first.' }, { status: 400 });
    }

    validateImageUrl(teacher.reference_photo_url);

    const result = await verifyFaceMatch(base44, teacher.reference_photo_url, selfie_url);
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}