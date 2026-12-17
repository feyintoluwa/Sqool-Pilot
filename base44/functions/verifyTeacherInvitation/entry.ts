import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import {
  clearInviteLookupAttempts,
  consumeInviteLookupAttempt,
  inviteLookupKey,
  INVITE_LOCK_MINUTES,
} from '../../shared/inviteLookupThrottle.ts';

// Public lookup — the invitation code or link token itself is the secret, so it
// runs before the teacher has an account. Every attempt is counted per caller
// fingerprint to prevent brute-forcing.

const GENERIC_CODE_ERROR =
  'This invitation code is not valid. Check the code with your school administrator.';
const GENERIC_LINK_ERROR =
  'This invitation link is not valid. Please ask your school administrator for a new link.';

function isExpired(record: any): boolean {
  if (record?.expires_at) {
    const ts = Date.parse(record.expires_at);
    if (!Number.isNaN(ts) && ts <= Date.now()) return true;
  }
  if (record?.expiry_date) {
    if (new Date(record.expiry_date + 'T23:59:59') < new Date()) return true;
  }
  return false;
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const rawToken = (body.inviteToken || '').toString().trim();
    const rawCode = (body.inviteCode || '').toString().trim();
    const isLinkLookup = Boolean(rawToken);

    if (!rawToken && !rawCode) {
      return Response.json({ error: 'Invitation code is required' }, { status: 400 });
    }

    // Validate format before touching DB
    if (isLinkLookup) {
      if (!/^[A-Za-z0-9_-]{32,128}$/.test(rawToken)) {
        return Response.json(
          { error: GENERIC_LINK_ERROR, status_reason: 'invalid' },
          { status: 400 }
        );
      }
    } else {
      const normalized = rawCode.toUpperCase();
      if (!/^[A-Z0-9-]{4,32}$/.test(normalized)) {
        return Response.json(
          { error: GENERIC_CODE_ERROR, status_reason: 'invalid' },
          { status: 400 }
        );
      }
    }

    const throttleKey = await inviteLookupKey(req);
    const limit = await consumeInviteLookupAttempt(base44, throttleKey);
    if (limit.blocked) {
      const minutes = limit.retryAfterMinutes || INVITE_LOCK_MINUTES;
      return Response.json(
        {
          error: `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
          status_reason: 'rate_limited',
        },
        { status: 429 }
      );
    }

    const lookupValue = isLinkLookup ? rawToken : rawCode.toUpperCase();

    // Service role bypasses RLS since the teacher has no school_id yet.
    const codes = await base44.asServiceRole.entities.InvitationCode.filter({
      code: lookupValue,
    });
    const codeRecord = Array.isArray(codes) ? codes[0] : null;

    // Ensure link lookup only matches link records and code lookup doesn't accept link tokens
    const recordType = codeRecord?.invitation_type || 'code';
    if (!codeRecord || (isLinkLookup && recordType !== 'link') || (!isLinkLookup && recordType === 'link')) {
      return Response.json(
        {
          error: isLinkLookup ? GENERIC_LINK_ERROR : GENERIC_CODE_ERROR,
          status_reason: 'invalid',
        },
        { status: 400 }
      );
    }

    const expired = isExpired(codeRecord);

    if (codeRecord.used || codeRecord.revoked || expired) {
      if (!isLinkLookup) {
        // For short manual codes, invalid, used, revoked, and expired all read the same
        // so a guess reveals nothing about whether a code ever existed.
        return Response.json(
          { error: GENERIC_CODE_ERROR, status_reason: 'invalid' },
          { status: 400 }
        );
      }

      // For genuine 256-bit temporary link tokens (unpredictable), return clear state
      // without exposing any school or user data.
      if (codeRecord.used) {
        return Response.json(
          {
            error:
              'This invitation link has already been used. Contact your school administrator if you need a new invitation.',
            status_reason: 'used',
          },
          { status: 400 }
        );
      }
      if (codeRecord.revoked) {
        return Response.json(
          {
            error:
              'This invitation link has been revoked by your school administrator. Please request a new registration link.',
            status_reason: 'revoked',
          },
          { status: 400 }
        );
      }
      return Response.json(
        {
          error:
            'This invitation link has expired. Please ask your school administrator to generate a new link.',
          status_reason: 'expired',
        },
        { status: 400 }
      );
    }

    // Get school name (only the name — don't expose other school data)
    const schools = await base44.asServiceRole.entities.School.filter({ id: codeRecord.school_id });
    const school = Array.isArray(schools) ? schools[0] : null;

    if (!school) {
      return Response.json(
        {
          error: isLinkLookup ? GENERIC_LINK_ERROR : GENERIC_CODE_ERROR,
          status_reason: 'invalid',
        },
        { status: 400 }
      );
    }

    await clearInviteLookupAttempts(base44, throttleKey);

    return Response.json({
      success: true,
      school_name: school.name,
      teacher_name: codeRecord.teacher_name || '',
      role: 'teacher',
      code: codeRecord.code,
      invitation_type: recordType,
      expires_at: codeRecord.expires_at || null,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal server error' }, { status: 500 });
  }
}
