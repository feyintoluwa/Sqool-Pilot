import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { subscription_id, create_data } = body;

    let subscription;
    let subId = subscription_id;

    // If no existing subscription, create one as service role (bypasses RLS)
    if (!subscription_id && create_data) {
      subscription = await base44.asServiceRole.entities.Subscription.create(create_data);
      subId = subscription.id;
    } else {
      const subs = await base44.asServiceRole.entities.Subscription.filter({ id: subscription_id });
      subscription = subs[0];
    }

    if (!subscription) {
      return Response.json({ error: 'Subscription not found' }, { status: 404 });
    }

    // Fetch school
    const schools = await base44.asServiceRole.entities.School.filter({ id: subscription.school_id });
    const school = schools[0];
    const schoolName = school?.name || 'Unknown School';

    // Notify all platform admin users
    const platformAdmins = await base44.asServiceRole.entities.User.filter({ role: 'admin' });

    const subject = `[Sqool Pilot] New Payment Submitted — ${schoolName}`;
    const emailBody = `
A school has submitted a payment receipt for subscription verification.

School: ${schoolName}
Requested Plan: ${(subscription.requested_plan || 'N/A').toUpperCase()}
Billing Mode: ${subscription.billing_mode || 'N/A'}
Payment Reference: ${subscription.payment_reference || 'N/A'}
Payment Proof: ${subscription.payment_proof_url ? subscription.payment_proof_url : 'Not uploaded'}

Please log in to the Sqool Pilot platform dashboard to review and approve this subscription.

— Sqool Pilot System
    `.trim();

    for (const admin of platformAdmins) {
      if (admin.email) {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: admin.email,
          subject,
          body: emailBody,
        });
      }
    }

    return Response.json({ success: true, subscription_id: subId, notified: platformAdmins.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});