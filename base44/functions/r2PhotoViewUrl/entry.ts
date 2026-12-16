import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isR2Key, presignObject, schoolIdFromKey, getObjectDataUrl } from '../../shared/r2Storage.ts';

// Turns stored teacher photo keys into short-lived viewing links.
// Teacher reference photos are biometric enrollment images, so links are only
// issued to the platform admin, to the school's own administrators, and to a
// teacher for their own photo. Parents and students never receive them.

const teacherIdFromKey = (key: string): string | null => key.split('/')[2] || null;

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const requested = Array.isArray(body?.keys) ? body.keys : [];
    // "include_data" also returns the photo bytes inline, for face detection in
    // the browser (a storage link's pixels cannot be read cross-origin).
    const includeData = body?.include_data === true;
    const limit = includeData ? 5 : 50;
    const keys = [...new Set(requested.filter((k: unknown) => isR2Key(k)))].slice(0, limit) as string[];
    if (keys.length === 0) return Response.json({ urls: {}, data: {} });

    const isPlatformAdmin = user.role === 'admin';
    const appRole = user.data?.app_role || user.app_role;
    const schoolId = user.data?.school_id || user.school_id;
    const isSchoolAdmin = appRole === 'admin' && !!schoolId;

    // A teacher may view their own reference photo (e.g. while re-submitting).
    let ownTeacherId: string | null = null;
    if (!isPlatformAdmin && !isSchoolAdmin && schoolId) {
      const teachers = await base44.asServiceRole.entities.Teacher.filter({
        user_id: user.id,
        school_id: schoolId,
      });
      ownTeacherId = teachers[0]?.id || null;
    }

    const urls: Record<string, string> = {};
    const data: Record<string, string> = {};

    for (const key of keys) {
      const keySchoolId = schoolIdFromKey(key);
      const isStudentPhoto = key.split('/')[2] === 'students';
      const studentIdInKey = isStudentPhoto ? key.split('/')[3] || null : null;
      const parentStudentIds = Array.isArray(user.data?.student_ids || user.student_ids)
        ? (user.data?.student_ids || user.student_ids)
        : [];
      const allowed =
        isPlatformAdmin ||
        (isSchoolAdmin && keySchoolId === schoolId) ||
        (!!ownTeacherId && keySchoolId === schoolId && teacherIdFromKey(key) === ownTeacherId) ||
        (isStudentPhoto && appRole === 'teacher' && keySchoolId === schoolId) ||
        (isStudentPhoto && appRole === 'parent' && !!studentIdInKey && parentStudentIds.includes(studentIdInKey));
      if (!allowed) continue;
      if (includeData) {
        const inline = await getObjectDataUrl(key).catch(() => null);
        if (inline) data[key] = inline;
        continue;
      }
      urls[key] = await presignObject(key, 'GET', 300);
    }

    return Response.json(includeData ? { urls, data } : { urls });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}