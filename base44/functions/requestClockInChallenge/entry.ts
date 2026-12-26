import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { isTeacherBlocked } from '../../shared/attendanceHelpers.ts';

// Issues the single-use challenge a face clock-in must carry.
//
// A descriptor is computed in the browser, so on its own it can always be replayed
// by whoever holds it. Each clock-in therefore has to present a challenge the server
// issued moments earlier, for this teacher only, which is consumed on first use — a
// captured request cannot be sent again, and a stored vector has no value without a
// live handshake. The nonce is returned to the device once and only its hash is
// stored, so the challenge record itself can never be used to clock in.

const TTL_SECONDS = 120;

const sha256Hex = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id } = await req.json().catch(() => ({}));
    if (!teacher_id) return Response.json({ error: 'Missing teacher' }, { status: 400 });

    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers?.[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Only the teacher themselves may open a clock-in handshake.
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json(
        { error: 'You can only clock in for your own teacher account.', code: 'not_your_account' },
        { status: 403 },
      );
    }

    const blockedReason = isTeacherBlocked(teacher);
    if (blockedReason) {
      return Response.json({ error: blockedReason, code: 'teacher_inactive' }, { status: 403 });
    }

    if (teacher.photo_status !== 'approved' || !teacher.reference_photo_url) {
      return Response.json(
        { error: 'Your face recognition setup is not approved yet.', code: 'photo_not_approved' },
        { status: 403 },
      );
    }

    // One live challenge per teacher: a new request retires any earlier unused one.
    // Spent challenges are kept, because they carry the hash of the capture image
    // they were used with — that is what stops one saved selfie being replayed.
    const previous = await base44.asServiceRole.entities.ClockInChallenge.filter({ teacher_id: teacher.id });
    for (const record of previous || []) {
      if (!record.used_at) await base44.asServiceRole.entities.ClockInChallenge.delete(record.id);
    }

    const nonce = `${crypto.randomUUID().replace(/-/g, '')}${crypto.randomUUID().replace(/-/g, '')}`;
    const expires_at = new Date(Date.now() + TTL_SECONDS * 1000).toISOString();
    const forwarded = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '';
    const request_ip = forwarded.split(',')[0].trim();

    await base44.asServiceRole.entities.ClockInChallenge.create({
      school_id: teacher.school_id,
      teacher_id: teacher.id,
      nonce_hash: await sha256Hex(nonce),
      expires_at,
      request_ip,
    });

    return Response.json({ nonce, expires_at });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}