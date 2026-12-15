import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// Sends a one-time verification code to the user's email before individual account deletion.
// The code is stored on the User record and verified by deleteUserAccount.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Generate a 6-digit code from a cryptographically secure source
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const code = (100000 + (random[0] % 900000)).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

    // Store code on the user record and reset the failed-attempt counter
    await base44.asServiceRole.entities.User.update(user.id, {
      _delete_code: code,
      _delete_code_expires: expiresAt,
      _delete_code_attempts: 0,
    });

    // Send the code via email
    await base44.asServiceRole.integrations.Core.SendEmail({
      to: user.email,
      subject: `Verification Code – Delete My Account`,
      body: `You have requested to permanently delete your Sqool Pilot account.\n\nYour verification code is:\n\n${code}\n\nThis code expires in 10 minutes. If you did not request this, please ignore this email.\n\nIMPORTANT: This action is irreversible.\n\nRegards,\nSqool Pilot`,
    });

    return Response.json({ success: true, email: user.email });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}