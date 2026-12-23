import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { checkReferralConversion, applyBankedRewardsForSchool } from "../../shared/referralReward.ts";
import { recordPlatformAudit } from "../../shared/platform.ts";

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Platform admin only' }, { status: 403 });
    }

    const { action, subscription_id, school_id, plan, start_date, duration_months, notes } = await req.json();

    if (!action) {
      return Response.json({ error: 'action is required' }, { status: 400 });
    }

    const now = new Date().toISOString();

    // Best effort: every platform subscription change lands in the audit trail.
    const auditSubscription = async (actionKey, subscriptionId, schoolId, detail) => {
      const school = schoolId
        ? await base44.asServiceRole.entities.School.get(schoolId).catch(() => null)
        : null;
      await recordPlatformAudit(base44, {
        user,
        req,
        action: actionKey,
        category: 'subscription',
        school,
        targetType: 'Subscription',
        targetId: subscriptionId,
        targetName: school?.name || '',
        details: detail,
      }).catch(() => null);
    };

    if (action === 'activate') {
      // Manually activate a subscription for a school
      if (!school_id || !plan) {
        return Response.json({ error: 'school_id and plan are required for activate' }, { status: 400 });
      }
      if (!['basic', 'pro', 'max'].includes(plan)) {
        return Response.json({ error: 'Invalid plan' }, { status: 400 });
      }

      // Find existing subscription for this school
      const existing = await base44.asServiceRole.entities.Subscription.filter({ school_id });
      const sub = existing[0];

      const startDate = start_date || new Date().toISOString().split('T')[0];
      const expiry = new Date(startDate);
      expiry.setMonth(expiry.getMonth() + (duration_months || 1));

      const updates = {
        current_plan: plan,
        subscription_status: 'active',
        start_date: startDate,
        expiry_date: expiry.toISOString().split('T')[0],
        payment_method: 'manual_whatsapp',
        approved_by: user.email,
        approved_at: now,
        notes: notes || sub?.notes || null,
      };

      if (sub) {
        await base44.asServiceRole.entities.Subscription.update(sub.id, updates);
        await checkReferralConversion(base44, school_id, { referredPlan: plan });
        await applyBankedRewardsForSchool(base44, school_id);
        await auditSubscription('SUBSCRIPTION_ACTIVATED', sub.id, school_id, `Activated ${plan} for ${duration_months || 1} month(s)${notes ? ` — ${notes}` : ''}`);
        return Response.json({ success: true, action: 'activate', subscription_id: sub.id });
      } else {
        const created = await base44.asServiceRole.entities.Subscription.create({
          school_id,
          current_plan: plan,
          subscription_status: 'active',
          start_date: startDate,
          expiry_date: expiry.toISOString().split('T')[0],
          billing_mode: duration_months >= 12 ? 'annual' : 'monthly',
          payment_method: 'manual_whatsapp',
          approved_by: user.email,
          approved_at: now,
          notes,
        });
        await checkReferralConversion(base44, school_id, { referredPlan: plan });
        await applyBankedRewardsForSchool(base44, school_id);
        await auditSubscription('SUBSCRIPTION_ACTIVATED', created.id, school_id, `Activated ${plan} for ${duration_months || 1} month(s)${notes ? ` — ${notes}` : ''}`);
        return Response.json({ success: true, action: 'activate', subscription_id: created.id });
      }

    } else if (action === 'extend') {
      // Extend an existing subscription by N months
      if (!subscription_id || !duration_months) {
        return Response.json({ error: 'subscription_id and duration_months are required for extend' }, { status: 400 });
      }
      const subs = await base44.asServiceRole.entities.Subscription.filter({ id: subscription_id });
      const sub = subs[0];
      if (!sub) return Response.json({ error: 'Subscription not found' }, { status: 404 });

      // Extend from expiry_date if it's in the future, otherwise from today
      const base = sub.expiry_date ? new Date(sub.expiry_date) : new Date();
      const today = new Date();
      const startFrom = base > today ? base : today;
      startFrom.setMonth(startFrom.getMonth() + duration_months);

      await base44.asServiceRole.entities.Subscription.update(subscription_id, {
        expiry_date: startFrom.toISOString().split('T')[0],
        subscription_status: 'active',
        notes: notes || sub.notes,
      });
      await auditSubscription('SUBSCRIPTION_EXTENDED', subscription_id, sub.school_id, `Extended by ${duration_months} month(s)${notes ? ` — ${notes}` : ''}`);
      return Response.json({ success: true, action: 'extend' });

    } else if (action === 'suspend') {
      if (!subscription_id) {
        return Response.json({ error: 'subscription_id is required for suspend' }, { status: 400 });
      }
      await base44.asServiceRole.entities.Subscription.update(subscription_id, {
        subscription_status: 'suspended',
        notes,
      });
      const suspendedRow = (
        await base44.asServiceRole.entities.Subscription.filter({ id: subscription_id }, '-created_date', 1)
      )[0];
      await auditSubscription('SUBSCRIPTION_SUSPENDED', subscription_id, suspendedRow?.school_id, `Suspended${notes ? ` — ${notes}` : ''}`);
      return Response.json({ success: true, action: 'suspend' });

    } else if (action === 'cancel') {
      if (!subscription_id) {
        return Response.json({ error: 'subscription_id is required for cancel' }, { status: 400 });
      }
      await base44.asServiceRole.entities.Subscription.update(subscription_id, {
        subscription_status: 'expired',
        notes,
      });
      const cancelledRow = (
        await base44.asServiceRole.entities.Subscription.filter({ id: subscription_id }, '-created_date', 1)
      )[0];
      await auditSubscription('SUBSCRIPTION_EXPIRED', subscription_id, cancelledRow?.school_id, `Cancelled${notes ? ` — ${notes}` : ''}`);
      return Response.json({ success: true, action: 'cancel' });

    } else {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});