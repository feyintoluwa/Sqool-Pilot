import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Platform admin only' }, { status: 403 });
    }

    const { action, referral_id, notes } = await req.json();

    if (!action || !referral_id) {
      return Response.json({ error: 'action and referral_id are required' }, { status: 400 });
    }

    const referrals = await base44.asServiceRole.entities.Referral.filter({ id: referral_id });
    const referral = referrals[0];
    if (!referral) return Response.json({ error: 'Referral not found' }, { status: 404 });

    const now = new Date().toISOString();

    if (action === 'approve_reward') {
      // Admin approves the referral reward — add 1 free month to the referrer's subscription
      if (referral.reward_status === 'applied') {
        return Response.json({ error: 'Reward already applied' }, { status: 400 });
      }

      // Find the referrer's subscription
      const referrerSubs = await base44.asServiceRole.entities.Subscription.filter({ school_id: referral.referrer_school_id });
      const referrerSub = referrerSubs[0];

      let appliedDate = null;
      let rewardStatus = 'approved';

      if (referrerSub && referrerSub.subscription_status === 'active' && referrerSub.expiry_date) {
        // Referrer has an active subscription — add 1 month to the expiry
        const expiry = new Date(referrerSub.expiry_date);
        const today = new Date();
        const base = expiry > today ? expiry : today;
        base.setMonth(base.getMonth() + 1);
        await base44.asServiceRole.entities.Subscription.update(referrerSub.id, {
          expiry_date: base.toISOString().split('T')[0],
        });
        appliedDate = new Date().toISOString().split('T')[0];
        rewardStatus = 'applied';
      }
      // If referrer has no active subscription, the reward stays as 'approved' for admin to apply later

      await base44.asServiceRole.entities.Referral.update(referral_id, {
        reward_status: rewardStatus,
        reward_approved_by: user.email,
        reward_approved_at: now,
        reward_applied_date: appliedDate,
        free_months_earned: 1,
        notes: notes || referral.notes,
      });
      return Response.json({ success: true, action: 'approve_reward', reward_status: rewardStatus });

    } else if (action === 'reject_reward') {
      await base44.asServiceRole.entities.Referral.update(referral_id, {
        reward_status: 'rejected',
        reward_approved_by: user.email,
        reward_approved_at: now,
        notes: notes || referral.notes,
      });
      return Response.json({ success: true, action: 'reject_reward' });

    } else if (action === 'apply_reward') {
      // Apply a previously-approved reward to the referrer's now-active subscription
      if (referral.reward_status !== 'approved') {
        return Response.json({ error: 'Reward must be approved before applying' }, { status: 400 });
      }
      const referrerSubs = await base44.asServiceRole.entities.Subscription.filter({ school_id: referral.referrer_school_id });
      const referrerSub = referrerSubs[0];
      if (!referrerSub || referrerSub.subscription_status !== 'active') {
        return Response.json({ error: 'Referrer has no active subscription to extend' }, { status: 400 });
      }
      const expiry = new Date(referrerSub.expiry_date || new Date());
      const today = new Date();
      const base = expiry > today ? expiry : today;
      base.setMonth(base.getMonth() + 1);
      await base44.asServiceRole.entities.Subscription.update(referrerSub.id, {
        expiry_date: base.toISOString().split('T')[0],
      });
      await base44.asServiceRole.entities.Referral.update(referral_id, {
        reward_status: 'applied',
        reward_applied_date: new Date().toISOString().split('T')[0],
      });
      return Response.json({ success: true, action: 'apply_reward' });

    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});