import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { getVapidConfig, sendPushToRecipients } from '../../shared/webPush.ts';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';

const toArray = (res: any) => (Array.isArray(res) ? res : res?.items || []);
const lower = (v: any) => String(v || '').trim().toLowerCase();

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 || e?.status === 403 ? null : Promise.reject(e)));
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'status').trim();
    const vapid = getVapidConfig();

    if (action === 'public_key') {
      return Response.json({
        configured: vapid.configured,
        public_key: vapid.configured ? vapid.publicKey : '',
      });
    }

    if (action === 'status') {
      const endpoint = String(body.endpoint || '').trim();
      const rows = toArray(
        await svc.entities.PushSubscription.filter({
          user_id: user.id,
          is_active: true,
        }).catch(() => [])
      );
      const deviceSubscribed = endpoint ? rows.some((r: any) => r.endpoint === endpoint) : rows.length > 0;
      return Response.json({
        configured: vapid.configured,
        public_key: vapid.configured ? vapid.publicKey : '',
        subscribed: deviceSubscribed,
        active_devices: rows.length,
      });
    }

    if (action === 'subscribe') {
      if (!vapid.configured) {
        return Response.json(
          { error: 'Web Push VAPID keys are not configured yet on the server.' },
          { status: 503 }
        );
      }
      const sub = body.subscription || {};
      const endpoint = String(sub.endpoint || '').trim();
      const p256dh = String(sub.keys?.p256dh || '').trim();
      const auth = String(sub.keys?.auth || '').trim();
      if (!endpoint || !p256dh || !auth) {
        return Response.json({ error: 'Invalid push subscription payload.' }, { status: 400 });
      }

      const platformRaw = String(body.platform || 'other').trim();
      const platform = ['ios_pwa', 'android', 'desktop', 'other'].includes(platformRaw)
        ? platformRaw
        : 'other';
      const userAgent = String(body.user_agent || '').slice(0, 240);
      const now = new Date().toISOString();

      const existing = toArray(
        await svc.entities.PushSubscription.filter({ endpoint }).catch(() => [])
      );

      const pushSchoolId = String(body.school_id || user.school_id || user.data?.school_id || '').trim();
      if (pushSchoolId && user.role !== 'admin') {
        const blocked = await requireSchoolFeature(svc, pushSchoolId, 'webPushNotifications', 'Web Push notifications');
        if (blocked) return blocked;
      }

      const recordData = {
        user_id: user.id,
        email: lower(user.email),
        school_id: pushSchoolId,
        app_role: String(user.app_role || '').trim(),
        endpoint,
        p256dh,
        auth,
        platform,
        user_agent: userAgent,
        is_active: true,
        last_used_at: now,
      };

      if (existing[0]?.id) {
        await svc.entities.PushSubscription.update(existing[0].id, recordData);
        return Response.json({ success: true, id: existing[0].id, updated: true });
      }

      const created = await svc.entities.PushSubscription.create(recordData);
      return Response.json({ success: true, id: created?.id || null, created: true });
    }

    if (action === 'unsubscribe') {
      const endpoint = String(body.endpoint || '').trim();
      const filter: Record<string, any> = { user_id: user.id, is_active: true };
      if (endpoint) filter.endpoint = endpoint;
      const rows = toArray(await svc.entities.PushSubscription.filter(filter).catch(() => []));
      for (const row of rows) {
        await svc.entities.PushSubscription.update(row.id, { is_active: false }).catch(() => {});
      }
      return Response.json({ success: true, deactivated: rows.length });
    }

    if (action === 'test') {
      if (!vapid.configured) {
        return Response.json(
          { error: 'Web Push VAPID keys are not configured yet on the server.' },
          { status: 503 }
        );
      }
      const roleUrl =
        user.app_role === 'parent'
          ? '/parent/alerts'
          : user.app_role === 'teacher'
            ? '/teacher'
            : '/admin/alerts';
      const result = await sendPushToRecipients(svc, {
        userIds: [user.id],
        title: 'Sqool Pilot Push Active',
        body: 'Push notifications are enabled on this device.',
        url: roleUrl,
        tag: 'sqool-pilot-test',
      });
      return Response.json({ success: true, ...result });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Push subscription request failed.' },
      { status: 500 }
    );
  }
}
