import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { requireSchoolBillingAccess, PaymentError } from '../../shared/subscriptionPayments.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';

// Emails the platform admins when a school submits a payment receipt.
// Only a school administrator of that subscription's school may trigger it,
// and only while the subscription is actually awaiting verification — so the
// endpoint cannot be used to mail-bomb the platform-admin inboxes.

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 || e.status === 403 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { subscription_id } = await req.json().catch(() => ({}));

    if (!subscription_id) {
      return Response.json({ error: 'subscription_id is required' }, { status: 400 });
    }

    if (!/^[a-f0-9]{24}$/i.test(String(subscription_id))) {
      return Response.json({ error: 'Subscription not found' }, { status: 404 });
    }

    const subscriptionPage = await base44.asServiceRole.entities.Subscription.filter(
      { id: subscription_id },
      { limit: 1 }
    );
    const subscription = subscriptionPage.items[0];
    if (!subscription) {
      return Response.json({ error: 'Subscription not found' }, { status: 404 });
    }

    // Proves the caller administers this subscription's school.
    await requireSchoolBillingAccess(base44, subscription.school_id);

    // Only a genuinely submitted payment raises the alert.
    if (subscription.subscription_status !== 'pending_payment') {
      return Response.json({ success: true, notified: 0, skipped: 'not_pending_payment' });
    }

    const schoolPage = await base44.asServiceRole.entities.School.filter(
      { id: subscription.school_id },
      { limit: 1 }
    );
    const school = schoolPage.items[0];
    const schoolName = school?.name || 'Unknown School';

    const recipients = await base44.asServiceRole.entities.User.filter({
      role: 'admin',
      email: { $exists: true },
    });

    const subject = `[Sqool Pilot] New Payment Submitted — ${schoolName}`;
    const body = `
A school has submitted a payment receipt for subscription verification.

School: ${schoolName}
Requested Plan: ${(subscription.requested_plan || 'N/A').toUpperCase()}
Billing Mode: ${subscription.billing_mode || 'N/A'}
Payment Reference: ${subscription.payment_reference || 'N/A'}
Payment Proof: ${subscription.payment_proof_url ? subscription.payment_proof_url : 'Not uploaded'}

Please log in to the Sqool Pilot platform dashboard to review and approve this subscription.

— Sqool Pilot System
    `.trim();

    for (let i = 0; i < recipients.length; i += 6) {
      await Promise.allSettled(
        recipients.slice(i, i + 6).map((admin) =>
          base44.asServiceRole.integrations.Core.SendEmail({
            to: admin.email,
            subject,
            body,
          })
        )
      );
    }

    await sendPushToRecipients(base44.asServiceRole, {
      emails: recipients.map((a) => a.email).filter(Boolean),
      title: `Payment Submitted · ${schoolName}`,
      body: `${schoolName} submitted payment proof for ${(subscription.requested_plan || 'plan').toUpperCase()} verification.`,
      url: '/platform',
      tag: `payment-${subscription.id}`,
    }).catch(() => {});

    return Response.json({ success: true, notified: recipients.length });
  } catch (error) {
    if (error instanceof PaymentError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: error.message }, { status: 500 });
  }
}