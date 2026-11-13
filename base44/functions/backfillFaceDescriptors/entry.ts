import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { saveTeacherDescriptor } from "../../shared/faceDescriptors.ts";

// Admin-only backfill for teacher face descriptors.
//
// The face model runs in the browser, so this function cannot generate a
// descriptor itself. It does two things:
//   action: "status"         — lists the school's teachers who have an approved
//                              reference photo but no descriptor yet.
//   action: "save_generated" — stores a descriptor the admin's browser produced
//                              from that teacher's approved reference photo.
//
// Every write is scoped to the caller's school and only accepted for teachers
// whose photo was already approved.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const isPlatformAdmin = user.role === 'admin';
    const isSchoolAdmin = user.app_role === 'admin' && !!user.school_id;
    if (!isPlatformAdmin && !isSchoolAdmin) {
      return Response.json({ error: 'Only school admins can manage face descriptors' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'status';

    const schoolId = isPlatformAdmin && body.school_id ? body.school_id : user.school_id;
    if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });

    if (action === 'status') {
      const teacherRes = await base44.asServiceRole.entities.Teacher.filter({ school_id: schoolId });
      const teachers = teacherRes?.items || teacherRes || [];
      const descriptorRes = await base44.asServiceRole.entities.TeacherFaceDescriptor.filter({ school_id: schoolId });
      const descriptors = descriptorRes?.items || descriptorRes || [];

      // A descriptor only counts as ready once it was derived from the photo the
      // school approved. Older templates came from a browser-submitted vector, so
      // they are listed here too and regenerated from the approved photo.
      const byTeacher = new Map(descriptors.map((d) => [d.teacher_id, d]));
      const isReady = (t) => !!byTeacher.get(t.id)?.certified_at;
      const missing = teachers.filter(
        (t) => !isReady(t) && t.photo_status === 'approved' && t.reference_photo_url,
      );

      return Response.json({
        total: teachers.length,
        covered: teachers.filter((t) => isReady(t)).length,
        withoutPhoto: teachers.filter((t) => !t.reference_photo_url).length,
        missing: missing.map((t) => ({
          id: t.id,
          full_name: t.full_name,
          reference_photo_url: t.reference_photo_url,
          had_template: byTeacher.has(t.id),
        })),
      });
    }

    if (action === 'save_generated') {
      const { teacher_id, embedding } = body;
      if (!teacher_id || !Array.isArray(embedding) || embedding.length !== 128) {
        return Response.json({ error: 'Missing teacher_id or a valid 128-value descriptor' }, { status: 400 });
      }

      const teacherRes = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
      const teacher = teacherRes?.[0];
      if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });
      if (teacher.school_id !== schoolId) {
        return Response.json({ error: 'Not authorized for this teacher' }, { status: 403 });
      }
      if (teacher.photo_status !== 'approved' || !teacher.reference_photo_url) {
        return Response.json({ error: 'This teacher has no approved reference photo' }, { status: 400 });
      }

      await saveTeacherDescriptor(base44, {
        school_id: teacher.school_id,
        teacher_id: teacher.id,
        embedding,
        source: 'backfill',
        certified: true,
      });

      return Response.json({ status: 'saved', teacher_id: teacher.id });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}