import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  computeEffectiveExpiryDate,
  getEffectiveSubStatus,
} from '../../shared/subscriptionGates.ts';
import { isPlatformAdmin } from '../../shared/platform.ts';

const toArray = (r: any) => (Array.isArray(r) ? r : r?.items || []);

async function syncOneSubscription(svc: any, sub: any) {
  if (!sub) return { updated: false, subscription: null };
  const rawStatus = String(sub.subscription_status || 'trial');
  if (rawStatus !== 'trial' && rawStatus !== 'active') {
    return { updated: false, subscription: sub };
  }

  const effectiveExpiry = computeEffectiveExpiryDate(sub);
  const effectiveStatus = getEffectiveSubStatus(sub);
  const patch: Record<string, any> = {};

  // Backfill missing 7-day expiry_date on legacy trial records
  if (rawStatus === 'trial' && !sub.expiry_date && effectiveExpiry) {
    patch.expiry_date = effectiveExpiry;
  }

  // Persist expired status once trial ends (0 grace) or paid plan passes 3-day grace
  if (effectiveStatus === 'expired' && rawStatus !== 'expired') {
    patch.subscription_status = 'expired';
  }

  if (Object.keys(patch).length === 0) {
    return { updated: false, subscription: sub };
  }

  const updated = await svc.entities.Subscription.update(sub.id, patch);
  return { updated: true, subscription: updated || { ...sub, ...patch } };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'sync_school').trim();

    // Platform Admin bulk sweep across all schools
    if (action === 'sync_all') {
      if (!isPlatformAdmin(user)) {
        return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
      }
      const allSubs = toArray(await svc.entities.Subscription.list('-created_date', 500).catch(() => []));
      let updatedCount = 0;
      let expiredCount = 0;
      for (const sub of allSubs) {
        const res = await syncOneSubscription(svc, sub).catch(() => ({ updated: false, subscription: sub }));
        if (res.updated) {
          updatedCount += 1;
          if (res.subscription?.subscription_status === 'expired') expiredCount += 1;
        }
      }
      return Response.json({ success: true, scanned: allSubs.length, updated: updatedCount, expired: expiredCount });
    }

    // Single-school sync (scoped to caller's school unless platform admin)
    const callerSchoolId = String(user.data?.school_id || user.school_id || '').trim();
    const targetSchoolId = String(body.school_id || callerSchoolId).trim();
    if (!targetSchoolId) {
      return Response.json({ error: 'school_id is required' }, { status: 400 });
    }
    if (!isPlatformAdmin(user) && callerSchoolId && targetSchoolId !== callerSchoolId) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rows = toArray(await svc.entities.Subscription.filter({ school_id: targetSchoolId }).catch(() => []));
    const sub = rows[0];
    if (!sub) {
      return Response.json({ success: true, updated: false, subscription: null });
    }

    const result = await syncOneSubscription(svc, sub);
    return Response.json({ success: true, ...result });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Subscription sync failed' }, { status: 500 });
  }
}
