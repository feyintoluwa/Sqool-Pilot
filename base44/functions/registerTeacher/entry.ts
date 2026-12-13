import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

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
    const inviteCode = (body.inviteCode || '').toString().trim().toUpperCase();

    if (!inviteCode) return Response.json({ error: 'Invitation code is required', field: 'inviteCode' }, { status: 400 });

    // Derive teacher name from request or fall back to user's existing name
    const composedName = (firstName || lastName) ? `${firstName} ${lastName}`.trim() : fullName;
    const teacherName = (composedName || user.full_name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email).toUpperCase();

    // 1. Look up the invitation code directly (service role bypasses RLS —
    //    the teacher may not have school_id yet)
    const codes = await base44.asServiceRole.entities.InvitationCode.filter({
      code: inviteCode,
      used: false,
    });
    if (codes.length === 0) {
      return Response.json({ error: 'Invalid or already used invitation code', field: 'inviteCode' }, { status: 400 });
    }
    const codeRecord = codes[0];

    // 2. Check expiry
    if (codeRecord.expiry_date) {
      const expiry = new Date(codeRecord.expiry_date + 'T23:59:59');
      if (expiry < new Date()) {
        return Response.json({ error: 'This invitation code has expired', field: 'inviteCode' }, { status: 400 });
      }
    }

    // 3. Get school from the invitation code
    const schools = await base44.asServiceRole.entities.School.filter({ id: codeRecord.school_id });
    const school = schools[0];
    if (!school) {
      return Response.json({ error: 'School not found for this invitation', field: 'inviteCode' }, { status: 400 });
    }

    // 4. Check if teacher record already exists for this email in this school
    const existingTeachers = await base44.asServiceRole.entities.Teacher.filter({ email: user.email, school_id: school.id });
    let teacher;
    if (existingTeachers.length > 0) {
      const existing = existingTeachers[0];
      // If pre-created during HR hiring (no user_id linked yet), link this user account to it
      if (!existing.user_id) {
        teacher = await base44.asServiceRole.entities.Teacher.update(existing.id, {
          user_id: user.id,
          invitation_code: codeRecord.code,
          status: 'active',
          ...(phone && !existing.phone ? { phone } : {}),
        });
      } else {
        return Response.json({ error: 'You are already registered as a teacher in this school', field: 'inviteCode' }, { status: 400 });
      }
    } else {
      // 5. Create teacher record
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

    // 6. Mark invite code as used
    await base44.asServiceRole.entities.InvitationCode.update(codeRecord.id, {
      used: true,
      used_by_email: user.email,
    });

    return Response.json({
      success: true,
      school_id: school.id,
      school_name: school.name,
      teacher_id: teacher.id,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}