import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const inviteCode = (body.inviteCode || '').toString().trim().toUpperCase();

    if (!inviteCode) {
      return Response.json({ error: 'Invitation code is required' }, { status: 400 });
    }

    // Public lookup — the invitation code itself is the secret.
    // Service role bypasses RLS since the teacher has no school_id yet.
    const codes = await base44.asServiceRole.entities.InvitationCode.filter({
      code: inviteCode,
      used: false,
    });

    if (codes.length === 0) {
      return Response.json({ error: 'Invalid or already used invitation code' }, { status: 400 });
    }

    const codeRecord = codes[0];

    // Check expiry
    if (codeRecord.expiry_date) {
      const expiry = new Date(codeRecord.expiry_date + 'T23:59:59');
      if (expiry < new Date()) {
        return Response.json({ error: 'This invitation code has expired' }, { status: 400 });
      }
    }

    // Get school name (only the name — don't expose other school data)
    const schools = await base44.asServiceRole.entities.School.filter({ id: codeRecord.school_id });
    const school = schools[0];

    if (!school) {
      return Response.json({ error: 'School not found for this invitation' }, { status: 400 });
    }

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