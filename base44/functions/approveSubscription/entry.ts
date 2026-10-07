import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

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

      // Set expiry based on billing mode
      const expiry = new Date();
      if (existing.billing_mode === 'annual') expiry.setFullYear(expiry.getFullYear() + 1);
      else expiry.setMonth(expiry.getMonth() + 1);
      updates.expiry_date = expiry.toISOString().split('T')[0];

      // Check referral conversion: if this school was referred, mark the referral successful
      try {
        const referrals = await base44.asServiceRole.entities.Referral.filter({ referred_school_id: existing.school_id });
        for (const ref of referrals) {
          if (ref.status === 'pending') {
            await base44.asServiceRole.entities.Referral.update(ref.id, {
              status: 'successful',
              date_converted: new Date().toISOString().split('T')[0],
              reward_status: 'pending',
            });
          }
        }
      } catch (e) {
        console.error('Referral conversion check failed:', e.message);
      }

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
    return Response.json({ success: true, action });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});