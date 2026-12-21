import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isR2Key, presignObject } from '../../shared/r2Storage.ts';

const toArray = (r: any) => (Array.isArray(r) ? r : r?.items || []);

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));

    const type = String(body.type || 'student').trim().toLowerCase();
    const id = String(body.id || '').trim();

    if (!id || (type !== 'student' && type !== 'staff')) {
      return Response.json({ error: 'Invalid ID verification link.' }, { status: 400 });
    }

    let person: any = null;
    let schoolId = '';
    let identifier = '';
    let subtitle = '';
    let status = 'active';
    let valid = false;
    let rawPhoto = '';

    if (type === 'student') {
      const rows = toArray(await svc.entities.Student.filter({ id }).catch(() => []));
      person = rows[0];
      if (!person) return Response.json({ error: 'Student ID record not found.' }, { status: 404 });

      schoolId = person.school_id || '';
      identifier = person.admission_number || '—';
      rawPhoto = person.photo_url || '';
      status = person.is_archived ? 'archived' : person.status || 'active';
      valid = !person.is_archived && person.status === 'active';

      if (person.class_id) {
        const clsRows = toArray(await svc.entities.Class.filter({ id: person.class_id }).catch(() => []));
        subtitle = clsRows[0]?.name || 'Student';
      } else {
        subtitle = 'Student';
      }
    } else {
      const rows = toArray(await svc.entities.Teacher.filter({ id }).catch(() => []));
      person = rows[0];
      if (!person) return Response.json({ error: 'Staff ID record not found.' }, { status: 404 });

      schoolId = person.school_id || '';
      identifier = person.staff_id || person.employee_id || `STF-${String(person.id).slice(-5).toUpperCase()}`;
      subtitle = person.role_title || person.subject_specialty || 'Teaching Staff';
      rawPhoto = person.reference_photo_url || person.photo_url || '';
      status = person.is_archived ? 'archived' : person.status || 'active';
      valid = !person.is_archived && person.status !== 'inactive';
    }

    const schoolRows = schoolId
      ? toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []))
      : [];
    const school = schoolRows[0] || {};

    const [signedPhoto, signedLogo] = await Promise.all([
      rawPhoto && isR2Key(rawPhoto)
        ? presignObject({ method: 'GET', key: rawPhoto, expiresSeconds: 900 }).catch(() => '')
        : Promise.resolve(rawPhoto || ''),
      school.logo_url && isR2Key(school.logo_url)
        ? presignObject({ method: 'GET', key: school.logo_url, expiresSeconds: 900 }).catch(() => '')
        : Promise.resolve(school.logo_url || ''),
    ]);

    return Response.json({
      valid,
      status,
      type,
      full_name: person.full_name || 'Unknown',
      identifier,
      subtitle,
      photo_url: signedPhoto || '',
      school: {
        name: school.name || 'School',
        motto: school.motto || '',
        phone: school.phone || school.admin_phone || '',
        address: school.address || '',
        logo_url: signedLogo || '',
      },
      verified_at: new Date().toISOString(),
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Verification failed' }, { status: 500 });
  }
}
