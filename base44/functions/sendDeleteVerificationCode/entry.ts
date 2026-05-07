import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const { school_id, delete_type } = await req.json();

    // Fetch the school to get the registered admin email
    const schools = await base44.asServiceRole.entities.School.filter({ id: school_id });
    const school = schools[0];
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

    // Generate a 6-digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

    // Store code on the school record temporarily
    await base44.asServiceRole.entities.School.update(school.id, {
      _delete_code: code,
      _delete_code_expires: expiresAt,
      _delete_type: delete_type,
    });

    const actionLabel = delete_type === 'data' ? 'DELETE SCHOOL DATA' : 'DELETE SCHOOL ACCOUNT';

    await base44.asServiceRole.integrations.Core.SendEmail({
      to: school.admin_email,
      subject: `Verification Code – ${actionLabel}`,
      body: `Dear Admin,\n\nYou have requested to ${actionLabel} for ${school.name}.\n\nYour verification code is:\n\n${code}\n\nThis code expires in 10 minutes. If you did not request this, please ignore this email.\n\nIMPORTANT: This action is irreversible.\n\nRegards,\nSkool Pilot`,
    });

    return Response.json({ success: true, email: school.admin_email });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});