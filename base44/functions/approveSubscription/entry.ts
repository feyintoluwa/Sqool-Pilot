import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { checkReferralConversion, applyBankedRewardsForSchool } from "../../shared/referralReward.ts";
import { recordPlatformAudit } from "../../shared/platform.ts";

const AUDIT_ACTIONS = {
  approve: 'SUBSCRIPTION_APPROVED',
  reject: 'SUBSCRIPTION_REJECTED',
  suspend: 'SUBSCRIPTION_SUSPENDED',
  expire: 'SUBSCRIPTION_EXPIRED',
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Platform admin only' }, { status: 403 });
    }

    const { subscription_id, action, notes } = await req.json();

    if (!subscription_id || !action) {
      return Response.json({ error: 'subscription_id and action are required' }, { status: 400 });
    }

    const updates = { notes, approved_by: user.email };

    if (action === 'approve') {
      const sub = await base44.asServiceRole.entities.Subscription.filter({ id: subscription_id });
      const existing = sub[0];
      if (!existing) return Response.json({ error: 'Subscription not found' }, { status: 404 });

      updates.subscription_status = 'active';
      updates.current_plan = existing.requested_plan || existing.current_plan;
      updates.start_date = new Date().toISOString().split('T')[0];
      updates.approved_at = new Date().toISOString();
      if (!existing.payment_method) updates.payment_method = 'manual_whatsapp';

      // Set expiry based on billing mode — preserve remaining days when renewing an active plan early
      const today = new Date();
      const existingExpiry =
        existing.subscription_status === 'active' && existing.expiry_date
          ? new Date(existing.expiry_date)
          : null;
      const baseDate = existingExpiry && existingExpiry > today ? existingExpiry : today;
      const expiry = new Date(baseDate.getTime());
      if (existing.billing_mode === 'annual') expiry.setFullYear(expiry.getFullYear() + 1);
      else expiry.setMonth(expiry.getMonth() + 1);
      updates.expiry_date = expiry.toISOString().split('T')[0];

    } else if (action === 'reject') {
      updates.subscription_status = 'pending_payment';
      updates.payment_proof_url = null;
    } else if (action === 'suspend') {
      updates.subscription_status = 'suspended';
    } else if (action === 'expire') {
      updates.subscription_status = 'expired';
    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }

    await base44.asServiceRole.entities.Subscription.update(subscription_id, updates);

    if (action === 'approve' && updates.current_plan) {
      const subRowAfter = (
        await base44.asServiceRole.entities.Subscription.filter({ id: subscription_id }, '-created_date', 1)
      )[0];
      if (subRowAfter?.school_id) {
        // Run referral conversion & banked rewards after subscription update so plan is saved first
        await checkReferralConversion(base44, subRowAfter.school_id, {
          referredPlan: updates.current_plan,
        });
        await applyBankedRewardsForSchool(base44, subRowAfter.school_id);
      }
    }

    // Best effort: a failed audit write must never fail the payment decision.
    const subscriptionRow = (
      await base44.asServiceRole.entities.Subscription.filter({ id: subscription_id }, '-created_date', 1)
    )[0];
    const school = subscriptionRow
      ? await base44.asServiceRole.entities.School.get(subscriptionRow.school_id).catch(() => null)
      : null;
    await recordPlatformAudit(base44, {
      user,
      req,
      action: AUDIT_ACTIONS[action] || 'SUBSCRIPTION_UPDATED',
      category: 'subscription',
      school,
      targetType: 'Subscription',
      targetId: subscription_id,
      targetName: school?.name || '',
      details: `${action}${notes ? ` — ${notes}` : ''}`,
    }).catch(() => null);

    return Response.json({ success: true, action });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});