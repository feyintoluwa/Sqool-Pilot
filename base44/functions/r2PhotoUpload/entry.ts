import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { buildPhotoKey, buildStudentPhotoKey, presignObject, MAX_PHOTO_BYTES } from '../../shared/r2Storage.ts';
import { requireSchoolStorageQuota, recordSchoolStorageDelta } from '../../shared/subscriptionGates.ts';

// Uploads a teacher photo through the server. Browsers block a direct PUT to
// private storage unless the bucket allows this app's origin, so the photo is
// sent here and written to R2 server-side instead. The object key is always
// generated here, scoped to the school and teacher — never supplied by the client.

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Plain decoder so the upload does not depend on a global atob.
function base64ToBytes(input: string): Uint8Array {
  const clean = input.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const value = BASE64_ALPHABET.indexOf(clean[i]);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const teacherId = body?.teacher_id;
    const studentId = body?.student_id;
    const raw = typeof body?.image_base64 === 'string' ? body.image_base64 : '';
    if ((!teacherId && !studentId) || !raw) {
      return Response.json({ error: 'teacher_id or student_id and image_base64 are required' }, { status: 400 });
    }

    const isPlatformAdmin = user.role === 'admin';
    let key = '';
    let targetSchoolId = '';

    if (studentId) {
      const students = await base44.asServiceRole.entities.Student.filter({ id: studentId });
      const student = students?.[0];
      if (!student) return Response.json({ error: 'Student not found' }, { status: 404 });

      const userSchoolId = user.data?.school_id || user.school_id;
      const appRole = user.data?.app_role || user.app_role;
      const isSchoolAdmin = appRole === 'admin' && !!student.school_id && student.school_id === userSchoolId;
      let isAssignedTeacher = false;
      if (!isSchoolAdmin && !isPlatformAdmin && appRole === 'teacher' && student.school_id === userSchoolId) {
        const myClasses = user.data?.my_class_ids || user.my_class_ids || [];
        isAssignedTeacher = Array.isArray(myClasses) && myClasses.includes(student.class_id);
      }
      if (!isSchoolAdmin && !isPlatformAdmin && !isAssignedTeacher) {
        return Response.json({ error: 'Not authorized to upload a photo for this student' }, { status: 403 });
      }
      key = buildStudentPhotoKey(student.school_id, student.id);
      targetSchoolId = student.school_id;
    } else {
      const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacherId });
      const teacher = teachers?.[0];
      if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

      const isOwnTeacherRecord = teacher.user_id === user.id || teacher.email === user.email;
      const isSchoolAdmin = user.app_role === 'admin' && !!teacher.school_id && teacher.school_id === user.school_id;
      if (!isOwnTeacherRecord && !isSchoolAdmin && !isPlatformAdmin) {
        return Response.json({ error: 'Not authorized to upload a photo for this teacher' }, { status: 403 });
      }
      key = buildPhotoKey(teacher.school_id, teacher.id);
      targetSchoolId = teacher.school_id;
    }

    // Accept either a bare base64 payload or a data URL.
    const base64 = raw.includes(',') ? raw.slice(raw.indexOf(',') + 1) : raw;
    const bytes = base64ToBytes(base64);

    if (bytes.length === 0) {
      return Response.json({ error: 'The photo is empty. Please try again.' }, { status: 400 });
    }
    if (bytes.length > MAX_PHOTO_BYTES) {
      return Response.json({ error: 'That photo is too large. Please use an image under 2MB.' }, { status: 400 });
    }

    if (targetSchoolId && !isPlatformAdmin) {
      const quotaBlocked = await requireSchoolStorageQuota(base44.asServiceRole, targetSchoolId, bytes.length);
      if (quotaBlocked) return quotaBlocked;
    }

    const uploadUrl = await presignObject(key, 'PUT', 120, 'image/jpeg');
    const put = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: bytes,
      signal: AbortSignal.timeout(20000),
    });
    if (!put.ok) {
      return Response.json({ error: 'The photo could not be saved. Please try again.' }, { status: 502 });
    }

    if (targetSchoolId) {
      await recordSchoolStorageDelta(base44.asServiceRole, targetSchoolId, bytes.length);
    }

    return Response.json({ key });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}