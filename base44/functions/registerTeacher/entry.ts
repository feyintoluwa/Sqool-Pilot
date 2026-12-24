import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { requireSchoolLimit } from '../../shared/subscriptionGates.ts';
import { resolveAuthorizationContext } from '../../shared/authorization.ts';

const toList = (res: any): any[] => (Array.isArray(res) ? res : res?.items || []);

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
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const firstName = (body.firstName || '').toString().trim();
    const lastName = (body.lastName || '').toString().trim();
    const fullName = (body.fullName || '').toString().trim();
    const phone = (body.phone || '').toString().trim();

    const rawToken = (body.inviteToken || '').toString().trim();
    const rawCode = (body.inviteCode || '').toString().trim();
    const isLinkReg = Boolean(rawToken);

    if (!rawToken && !rawCode) {
      return Response.json(
        { error: 'Invitation code is required', field: 'inviteCode', status_reason: 'invalid' },
        { status: 400 }
      );
    }

    // Derive teacher name from request or fall back to user's existing name
    const composedName = firstName || lastName ? `${firstName} ${lastName}`.trim() : fullName;
    const teacherName = (
      composedName ||
      user.full_name ||
      `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
      user.email
    ).toUpperCase();

    // 1. Look up the invitation directly (service role bypasses RLS —
    //    the teacher may not have school_id yet)
    const lookupValue = isLinkReg ? rawToken : rawCode.toUpperCase();
    const codes = await base44.asServiceRole.entities.InvitationCode.filter({
      code: lookupValue,
    });
    const codeRecord = toList(codes)[0] || null;
    const recordType = codeRecord?.invitation_type || 'code';

    if (
      !codeRecord ||
      (isLinkReg && recordType !== 'link') ||
      (!isLinkReg && recordType === 'link')
    ) {
      return Response.json(
        {
          error: isLinkReg
            ? 'This invitation link is not valid. Please request a new link from your school administrator.'
            : 'Invalid or already used invitation code',
          field: 'inviteCode',
          status_reason: 'invalid',
        },
        { status: 400 }
      );
    }

    // 2. Server-side enforcement of revocation, one-time use, and exact expiration
    if (codeRecord.used) {
      return Response.json(
        {
          error: isLinkReg
            ? 'This invitation link has already been used.'
            : 'Invalid or already used invitation code',
          field: 'inviteCode',
          status_reason: 'used',
        },
        { status: 400 }
      );
    }

    if (codeRecord.revoked) {
      return Response.json(
        {
          error: isLinkReg
            ? 'This invitation link has been revoked by your school administrator.'
            : 'Invalid or already used invitation code',
          field: 'inviteCode',
          status_reason: 'revoked',
        },
        { status: 400 }
      );
    }

    if (isExpired(codeRecord)) {
      return Response.json(
        {
          error: isLinkReg
            ? 'This invitation link has expired. Please ask your school administrator for a new link.'
            : 'This invitation code has expired',
          field: 'inviteCode',
          status_reason: 'expired',
        },
        { status: 400 }
      );
    }

    // 2b. If this invitation was bound to a specific email (e.g. HR hire), enforce it
    const targetedEmail = String(
      codeRecord.email || codeRecord.invited_email || codeRecord.teacher_email || ''
    ).trim().toLowerCase();
    if (targetedEmail && String(user.email || '').trim().toLowerCase() !== targetedEmail) {
      return Response.json(
        {
          error: 'This invitation code was issued for a different email address.',
          field: 'inviteCode',
          status_reason: 'invalid',
        },
        { status: 403 }
      );
    }

    // 3. Get school from the invitation record (enforces school association)
    const schools = await base44.asServiceRole.entities.School.filter({ id: codeRecord.school_id });
    const school = toList(schools)[0] || null;
    if (!school) {
      return Response.json(
        { error: 'School not found for this invitation', field: 'inviteCode', status_reason: 'invalid' },
        { status: 400 }
      );
    }

    // 4. Check if an active teacher record already exists for this email in this school.
    // Archived or inactive records (from a previous tenure) do not block re-joining.
    const existingTeachers = await base44.asServiceRole.entities.Teacher.filter({
      email: user.email,
      school_id: school.id,
    });
    const existingList = Array.isArray(existingTeachers)
      ? existingTeachers
      : (existingTeachers as any)?.items || [];
    const existing =
      existingList.find((t: any) => !t.is_archived && t.status !== 'inactive') || null;
    if (existing && existing.user_id) {
      return Response.json(
        { error: 'You are already registered as a teacher in this school', field: 'inviteCode' },
        { status: 400 }
      );
    }

    // 4b. Enforce school staff account capacity BEFORE consuming the invitation code
    if (!existing) {
      const allSchoolTeachers = await base44.asServiceRole.entities.Teacher.filter({ school_id: school.id }).catch(() => []);
      const activeStaffCount = (Array.isArray(allSchoolTeachers) ? allSchoolTeachers : (allSchoolTeachers as any)?.items || []).filter(
        (t: any) => !t.is_archived
      ).length;
      const staffBlocked = await requireSchoolLimit(
        base44.asServiceRole,
        school.id,
        'staff',
        activeStaffCount,
        'Staff accounts'
      );
      if (staffBlocked) return staffBlocked;
    }

    // 5. Re-verify invitation has not been consumed or revoked concurrently right before consuming
    const freshCheck = await base44.asServiceRole.entities.InvitationCode.filter({
      id: codeRecord.id,
    });
    const fresh = toList(freshCheck)[0] || null;
    if (!fresh || fresh.used || fresh.revoked || isExpired(fresh)) {
      return Response.json(
        {
          error: fresh?.used
            ? 'This invitation has already been used.'
            : fresh?.revoked
            ? 'This invitation has been revoked.'
            : 'This invitation has expired.',
          field: 'inviteCode',
          status_reason: fresh?.used ? 'used' : fresh?.revoked ? 'revoked' : 'expired',
        },
        { status: 400 }
      );
    }

    // 6. Consume the invitation (one-time use) before creating/linking teacher record
    const nowIso = new Date().toISOString();
    await base44.asServiceRole.entities.InvitationCode.update(codeRecord.id, {
      used: true,
      used_by_email: user.email,
      used_at: nowIso,
    });

    // 7. Link pre-created HR teacher record or create new teacher record
    let teacher;
    try {
      if (existing) {
        teacher = await base44.asServiceRole.entities.Teacher.update(existing.id, {
          user_id: user.id,
          invitation_code: codeRecord.code,
          status: 'active',
          ...(phone && !existing.phone ? { phone } : {}),
        });
      } else {
        teacher = await base44.asServiceRole.entities.Teacher.create({
          full_name: teacherName,
          email: user.email,
          phone: phone || undefined,
          school_id: school.id,
          user_id: user.id,
          invitation_code: codeRecord.code,
          status: 'active',
        });
      }
    } catch (teacherErr) {
      // Roll back invitation consumption if teacher creation/linking failed
      await base44.asServiceRole.entities.InvitationCode.update(codeRecord.id, {
        used: false,
        used_by_email: '',
        used_at: '',
      }).catch(() => {});
      throw teacherErr;
    }

    // Force immediate authorization re-resolution so transferring teachers switch
    // to their new school right away with no 15-minute cache lag or stale classes.
    try {
      const { patch } = await resolveAuthorizationContext(base44, user, { force: true });
      await base44.asServiceRole.entities.User.update(user.id, {
        ...(patch || {}),
        my_class_ids: [],
      });
    } catch {
      // Non-fatal: client refreshes auth context right after this call
    }

    return Response.json({
      success: true,
      school_id: school.id,
      school_name: school.name,
      teacher_id: teacher.id,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal server error' }, { status: 500 });
  }
}
