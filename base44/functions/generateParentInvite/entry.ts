import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `PAR-${suffix}`;
}

async function isSchoolAdminFor(svc: any, schoolId: string, user: any): Promise<{ ok: boolean; school: any }> {
  const rows = await svc.entities.School.filter({ id: schoolId }).catch(() => []);
  const school = rows?.[0] || null;
  if (!school) return { ok: false, school: null };
  if (user.role === 'admin' || school.created_by_id === user.id) return { ok: true, school };

  const adminRecords = await svc.entities.SchoolAdmin.filter({ school_id: school.id, status: 'active' }).catch(() => []);
  const stamped = (adminRecords || []).some(
    (r: any) =>
      (r.user_id === user.id || String(r.email || '').toLowerCase() === String(user.email || '').toLowerCase()) &&
      (!school.created_by_id || r.created_by_id === school.created_by_id)
  );
  return { ok: stamped, school };
}

function buildWhatsAppUrl(phone: string | undefined, schoolName: string, studentName: string, code: string, inviteUrl: string): string {
  const message =
    `Hello! ${schoolName} has invited you to join Sqool Pilot Parent Portal to view ${studentName}'s attendance, grades, report cards, and fees.\n\n` +
    `Register directly with this link:\n${inviteUrl}\n\n` +
    `Or enter invite code: ${code}\n` +
    `(Valid for 14 days, single-use)`;
  const digits = String(phone || '').replace(/\D/g, '');
  let waPhone = '';
  if (digits.startsWith('0') && digits.length === 11) waPhone = '234' + digits.slice(1);
  else if (digits.startsWith('234') && digits.length === 13) waPhone = digits;
  const encoded = encodeURIComponent(message);
  return waPhone ? `https://wa.me/${waPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const schoolId = String(body.school_id || user.school_id || '').trim();
    const studentId = String(body.student_id || '').trim();
    const classId = String(body.class_id || '').trim();
    const relationship = ['Father', 'Mother', 'Guardian'].includes(body.relationship) ? body.relationship : 'Guardian';
    const expiresDays = Math.min(Math.max(Number(body.expires_days) || 14, 1), 60);
    const rawOrigin = String(body.origin || '').trim().replace(/\/+$/, '');
    const origin = /^https?:\/\//i.test(rawOrigin) ? rawOrigin : 'https://sqoolpilot.com';

    if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });
    if (!studentId && !classId) {
      return Response.json({ error: 'Provide either student_id or class_id' }, { status: 400 });
    }

    const { ok, school } = await isSchoolAdminFor(svc, schoolId, user);
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });
    if (!ok) return Response.json({ error: 'You do not have permission to generate parent invites for this school.' }, { status: 403 });

    const inviteBlocked = await requireSchoolFeature(svc, schoolId, 'parentInviteCodesAutoMatch', 'Parent invite codes & auto-matching');
    if (inviteBlocked) return inviteBlocked;

    let students: any[] = [];
    if (studentId) {
      const rows = await svc.entities.Student.filter({ id: studentId, school_id: schoolId });
      students = rows || [];
    } else if (classId) {
      const rows = await svc.entities.Student.filter({ class_id: classId, school_id: schoolId });
      students = (rows || []).filter((s: any) => s.status !== 'withdrawn' && s.status !== 'graduated' && s.status !== 'deleted');
    }

    if (students.length === 0) {
      return Response.json({ error: 'No matching active students found.' }, { status: 404 });
    }

    // Resolve class names
    const classIds = Array.from(new Set(students.map((s) => s.class_id).filter(Boolean)));
    const classMap = new Map<string, string>();
    await Promise.all(
      classIds.map(async (cid) => {
        const rows = await svc.entities.ClassRoom.filter({ id: cid }).catch(() => []);
        if (rows?.[0]?.name) classMap.set(cid, rows[0].name);
      })
    );

    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiresDays * 24 * 60 * 60 * 1000).toISOString();
    const createdAt = now.toISOString();
    const invites: any[] = [];

    for (const student of students) {
      // Ensure code uniqueness
      let code = randomCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const dup = await svc.entities.ParentInviteCode.filter({ code }).catch(() => []);
        if (!dup || dup.length === 0) break;
        code = randomCode();
      }

      const className = classMap.get(student.class_id) || '';
      const record = await svc.entities.ParentInviteCode.create({
        code,
        school_id: schoolId,
        student_id: student.id,
        student_name: student.full_name || '',
        admission_number: student.admission_number || '',
        class_name: className,
        guardian_name: student.parent_name || '',
        relationship,
        expires_at: expiresAt,
        used: false,
        created_by: user.email || '',
        created_at: createdAt,
      });

      const inviteUrl = `${origin}/parent-register?code=${encodeURIComponent(code)}`;
      const whatsappUrl = buildWhatsAppUrl(
        student.parent_phone,
        school.name || 'Your school',
        student.full_name || 'your child',
        code,
        inviteUrl
      );

      invites.push({
        id: record.id,
        code,
        student_id: student.id,
        student_name: student.full_name || '',
        admission_number: student.admission_number || '',
        class_name: className,
        guardian_name: student.parent_name || '',
        guardian_phone: student.parent_phone || '',
        expires_at: expiresAt,
        invite_url: inviteUrl,
        whatsapp_url: whatsappUrl,
      });
    }

    return Response.json({
      success: true,
      school_name: school.name || '',
      invites,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Failed to generate invite code.' }, { status: 500 });
  }
}
