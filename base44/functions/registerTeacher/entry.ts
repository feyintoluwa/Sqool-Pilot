import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const fullName = (body.fullName || '').toString().trim();
    const schoolUsername = (body.schoolUsername || '').toString().trim().toLowerCase();
    const inviteCode = (body.inviteCode || '').toString().trim().toUpperCase();

    if (!fullName) return Response.json({ error: 'Full name is required', field: 'fullName' }, { status: 400 });
    if (!schoolUsername) return Response.json({ error: 'School username is required', field: 'schoolUsername' }, { status: 400 });
    if (!inviteCode) return Response.json({ error: 'Invitation code is required', field: 'inviteCode' }, { status: 400 });

    // 1. Find the school by username (service role — School read is open, but be consistent)
    const schools = await base44.asServiceRole.entities.School.filter({ username: schoolUsername });
    if (schools.length === 0) {
      return Response.json({ error: 'No school found with this username', field: 'schoolUsername' }, { status: 400 });
    }
    const school = schools[0];

    // 2. Validate the invitation code (service role bypasses RLS — the registering
    //    teacher has no school_id yet, so a user-scoped read would return nothing)
    const codes = await base44.asServiceRole.entities.InvitationCode.filter({
      code: inviteCode,
      school_id: school.id,
      used: false,
    });
    if (codes.length === 0) {
      return Response.json({ error: 'Invalid or already used invitation code', field: 'inviteCode' }, { status: 400 });
    }
    const codeRecord = codes[0];

    // 3. Check if teacher record already exists for this email in this school
    const existingTeachers = await base44.asServiceRole.entities.Teacher.filter({ email: user.email, school_id: school.id });
    if (existingTeachers.length > 0) {
      return Response.json({ error: 'You are already registered as a teacher in this school', field: 'inviteCode' }, { status: 400 });
    }

    // 4. Create teacher record
    const teacher = await base44.asServiceRole.entities.Teacher.create({
      full_name: fullName,
      email: user.email,
      school_id: school.id,
      user_id: user.id,
      invitation_code: codeRecord.code,
      status: 'active',
    });

    // 5. Mark invite code as used (service role bypasses RLS)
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