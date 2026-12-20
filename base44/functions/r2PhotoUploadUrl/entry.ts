import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { buildPhotoKey, presignObject, MAX_PHOTO_BYTES } from '../../shared/r2Storage.ts';
import { requireSchoolStorageQuota } from '../../shared/subscriptionGates.ts';

// Issues a short-lived presigned PUT link so the browser can upload a teacher
// reference photo straight into private R2 storage. The object key is always
// generated here, scoped to the school and teacher — never supplied by the client.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const teacherId = body?.teacher_id;
    if (!teacherId) return Response.json({ error: 'teacher_id is required' }, { status: 400 });

    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacherId });
    const teacher = teachers?.[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    const isOwnTeacherRecord = teacher.user_id === user.id || teacher.email === user.email;
    const isSchoolAdmin = user.app_role === 'admin' && !!teacher.school_id && teacher.school_id === user.school_id;
    const isPlatformAdmin = user.role === 'admin';
    if (!isOwnTeacherRecord && !isSchoolAdmin && !isPlatformAdmin) {
      return Response.json({ error: 'Not authorized to upload a photo for this teacher' }, { status: 403 });
    }

    if (teacher.school_id && !isPlatformAdmin) {
      const quotaBlocked = await requireSchoolStorageQuota(base44.asServiceRole, teacher.school_id, MAX_PHOTO_BYTES);
      if (quotaBlocked) return quotaBlocked;
    }

    const key = buildPhotoKey(teacher.school_id, teacher.id);
    const expiresIn = 300;
    const uploadUrl = await presignObject(key, 'PUT', expiresIn, 'image/jpeg');

    return Response.json({ key, upload_url: uploadUrl, content_type: 'image/jpeg', expires_in: expiresIn });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}