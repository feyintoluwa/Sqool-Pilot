import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { PLAN_CATALOG, addMonths, isPlatformAdmin, recordPlatformAudit } from '../../shared/platform.ts';

const asList = (result) =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

const ACTIONS = ['suspend', 'activate', 'change_plan', 'extend', 'grant_free_access'];

/**
 * Audited platform actions on a school: account standing and subscription.
 * Every branch verifies platform authority first, then records the change with
 * the values before and after it.
 */
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isPlatformAdmin(user)) {
      return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const schoolId = String(body.school_id || '').trim();
    if (!ACTIONS.includes(action)) return Response.json({ error: 'Unknown action' }, { status: 400 });
    if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });

    const svc = base44.asServiceRole;
    const school = await svc.entities.School.get(schoolId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

    const reason = String(body.reason || body.note || '').trim().slice(0, 500);
    const subscriptions = asList(await svc.entities.Subscription.filter({ school_id: schoolId }, '-created_date', 1));
    const subscription = subscriptions[0] || null;

    if (action === 'suspend' || action === 'activate') {
      const nextStatus = action === 'suspend' ? 'suspended' : 'active';
      const currentStatus = school.platform_status || 'active';
      const previous = { platform_status: currentStatus };
      if (currentStatus === nextStatus) {
        return Response.json({ error: `This school is already ${nextStatus}.` }, { status: 400 });
      }

      await svc.entities.School.update(schoolId, {
        platform_status: nextStatus,
        platform_suspended_reason: nextStatus === 'suspended' ? reason : '',
        platform_suspended_at: nextStatus === 'suspended' ? new Date().toISOString() : '',
      });

      await recordPlatformAudit(base44, {
        user,
        req,
        action: nextStatus === 'suspended' ? 'SCHOOL_SUSPENDED' : 'SCHOOL_ACTIVATED',
        category: 'school',
        school,
        targetType: 'School',
        targetId: school.id,
        targetName: school.name,
        details: nextStatus === 'suspended' ? `Suspended${reason ? `: ${reason}` : ''}` : `Reactivated${reason ? `: ${reason}` : ''}`,
        previous,
        next: { platform_status: nextStatus },
      });

      const updated = await svc.entities.School.get(schoolId);
      return Response.json({ success: true, school: updated, subscription });
    }

    // ── Subscription actions ─────────────────────────────────────────────
    const months = Number(body.months) || 0;
    const plan = String(body.plan || '');
    if ((action === 'extend' || action === 'grant_free_access') && (months < 1 || months > 36)) {
      return Response.json({ error: 'Enter between 1 and 36 months' }, { status: 400 });
    }
    if ((action === 'change_plan' || action === 'grant_free_access') && plan && !PLAN_CATALOG[plan]) {
      return Response.json({ error: 'Unknown plan' }, { status: 400 });
    }
    if (action === 'change_plan' && !subscription) {
      return Response.json({ error: 'This school has no subscription record yet. Grant access first.' }, { status: 400 });
    }
    if (action === 'change_plan' && !plan) {
      return Response.json({ error: 'plan is required' }, { status: 400 });
    }

    const previous = subscription
      ? {
          current_plan: subscription.current_plan,
          subscription_status: subscription.subscription_status,
          expiry_date: subscription.expiry_date || null,
        }
      : null;

    const patch = {};
    let auditAction = 'SUBSCRIPTION_PLAN_CHANGED';
    let detail = '';

    if (action === 'change_plan') {
      patch.current_plan = plan;
      detail = `Plan changed from ${subscription.current_plan || 'none'} to ${plan}${reason ? ` — ${reason}` : ''}`;
    } else if (action === 'extend') {
      patch.expiry_date = addMonths(subscription?.expiry_date, months);
      patch.subscription_status = 'active';
      patch.notes = reason || subscription?.notes || '';
      auditAction = 'SUBSCRIPTION_EXTENDED';
      detail = `Extended by ${months} month${months === 1 ? '' : 's'} to ${patch.expiry_date}${reason ? ` — ${reason}` : ''}`;
    } else {
      const grantedPlan = plan || subscription?.current_plan || 'basic';
      const today = new Date().toISOString().split('T')[0];
      const expiry = addMonths(today, months);
      patch.current_plan = grantedPlan;
      patch.subscription_status = 'active';
      patch.start_date = today;
      patch.expiry_date = expiry;
      patch.approved_by = user.email || '';
      patch.approved_at = new Date().toISOString();
      patch.notes = `Free access granted for ${months} month${months === 1 ? '' : 's'}${reason ? ` — ${reason}` : ''}`;
      auditAction = 'SUBSCRIPTION_GRANTED';
      detail = `${grantedPlan} plan granted free until ${expiry}${reason ? ` — ${reason}` : ''}`;
    }

    let savedSubscription;
    if (subscription) {
      savedSubscription = await svc.entities.Subscription.update(subscription.id, patch);
    } else {
      savedSubscription = await svc.entities.Subscription.create({
        school_id: schoolId,
        current_plan: patch.current_plan || 'basic',
        subscription_status: patch.subscription_status || 'active',
        billing_mode: 'monthly',
        ...patch,
      });
    }

    await recordPlatformAudit(base44, {
      user,
      req,
      action: auditAction,
      category: 'subscription',
      school,
      targetType: 'Subscription',
      targetId: savedSubscription.id,
      targetName: school.name,
      details: detail,
      previous,
      next: {
        current_plan: savedSubscription.current_plan,
        subscription_status: savedSubscription.subscription_status,
        expiry_date: savedSubscription.expiry_date || null,
      },
    });

    return Response.json({ success: true, school, subscription: savedSubscription });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}