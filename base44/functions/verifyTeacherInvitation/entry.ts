import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import {
  clearInviteLookupAttempts,
  consumeInviteLookupAttempt,
  inviteLookupKey,
  INVITE_LOCK_MINUTES,
} from '../../shared/inviteLookupThrottle.ts';

// Public lookup — the invitation code itself is the secret, so it runs before
// the teacher has an account. Every attempt is counted per caller fingerprint
// and every failure returns the same message, so codes cannot be enumerated.

const GENERIC_ERROR = 'This invitation code is not valid. Check the code with your school administrator.';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const inviteCode = (body.inviteCode || '').toString().trim().toUpperCase();

    if (!inviteCode) {
      return Response.json({ error: 'Invitation code is required' }, { status: 400 });
    }
    if (!/^[A-Z0-9-]{4,32}$/.test(inviteCode)) {
      return Response.json({ error: GENERIC_ERROR }, { status: 400 });
    }

    const throttleKey = await inviteLookupKey(req);
    const limit = await consumeInviteLookupAttempt(base44, throttleKey);
    if (limit.blocked) {
      const minutes = limit.retryAfterMinutes || INVITE_LOCK_MINUTES;
      return Response.json(
        {
          error: `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        },
        { status: 429 },
      );
    }

    // Service role bypasses RLS since the teacher has no school_id yet.
    const codes = await base44.asServiceRole.entities.InvitationCode.filter({
      code: inviteCode,
      used: false,
    });

    const codeRecord = codes[0];
    const expired = codeRecord?.expiry_date
      ? new Date(codeRecord.expiry_date + 'T23:59:59') < new Date()
      : false;

    if (!codeRecord || expired) {
      // Invalid, already used and expired all read the same, so a guess reveals
      // nothing about whether a code ever existed.
      return Response.json({ error: GENERIC_ERROR }, { status: 400 });
    }

    // Get school name (only the name — don't expose other school data)
    const schools = await base44.asServiceRole.entities.School.filter({ id: codeRecord.school_id });
    const school = schools[0];

    if (!school) {
      return Response.json({ error: GENERIC_ERROR }, { status: 400 });
    }

    await clearInviteLookupAttempts(base44, throttleKey);

    return Response.json({
      success: true,
      school_name: school.name,
      teacher_name: codeRecord.teacher_name || '',
      role: 'teacher',
      code: codeRecord.code,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}