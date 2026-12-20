import webpush from 'npm:web-push@3.6.7';

const toArray = (res: any) => (Array.isArray(res) ? res : res?.items || []);
const lower = (v: any) => String(v || '').trim().toLowerCase();

export function getVapidConfig() {
  const publicKey = String(Deno.env.get('VAPID_PUBLIC_KEY') || '').trim();
  const privateKey = String(Deno.env.get('VAPID_PRIVATE_KEY') || '').trim();
  const subject = String(Deno.env.get('VAPID_SUBJECT') || 'mailto:support@sqoolpilot.com').trim();
  const configured = Boolean(publicKey && privateKey);
  return { configured, publicKey, privateKey, subject };
}

let vapidConfigured = false;
function ensureVapid() {
  const cfg = getVapidConfig();
  if (!cfg.configured) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
    vapidConfigured = true;
  }
  return true;
}

export async function sendPushToRecipients(
  svc: any,
  opts: {
    schoolId?: string;
    userIds?: string[];
    emails?: string[];
    title: string;
    body: string;
    url?: string;
    tag?: string;
  }
) {
  if (!ensureVapid()) {
    return { configured: false, sent: 0, failed: 0, deactivated: 0 };
  }

  const userIds = [...new Set((opts.userIds || []).map((id) => String(id || '').trim()).filter(Boolean))];
  const emails = [...new Set((opts.emails || []).map(lower).filter(Boolean))];
  if (userIds.length === 0 && emails.length === 0) {
    return { configured: true, sent: 0, failed: 0, deactivated: 0 };
  }

  const queries: Promise<any[]>[] = [];
  const baseFilter: Record<string, any> = { is_active: true };
  if (opts.schoolId) baseFilter.school_id = opts.schoolId;

  if (userIds.length > 0) {
    queries.push(
      svc.entities.PushSubscription.filter({
        ...baseFilter,
        user_id: userIds.length === 1 ? userIds[0] : { $in: userIds },
      })
        .then(toArray)
        .catch(() => [])
    );
  }
  if (emails.length > 0) {
    queries.push(
      svc.entities.PushSubscription.filter({
        ...baseFilter,
        email: emails.length === 1 ? emails[0] : { $in: emails },
      })
        .then(toArray)
        .catch(() => [])
    );
  }

  const results = await Promise.all(queries);
  const byEndpoint = new Map<string, any>();
  for (const list of results) {
    for (const row of list) {
      if (row?.endpoint && row?.p256dh && row?.auth && row.is_active !== false) {
        if (!byEndpoint.has(row.endpoint)) byEndpoint.set(row.endpoint, row);
      }
    }
  }

  const subs = [...byEndpoint.values()];
  if (subs.length === 0) {
    return { configured: true, sent: 0, failed: 0, deactivated: 0 };
  }

  const payload = JSON.stringify({
    title: opts.title || 'Sqool Pilot',
    body: opts.body || '',
    url: opts.url || '/',
    tag: opts.tag || 'sqool-pilot-notification',
  });

  const now = new Date().toISOString();
  let sent = 0;
  let failed = 0;
  let deactivated = 0;

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 86400, urgency: 'high' }
        );
        sent += 1;
        await svc.entities.PushSubscription.update(sub.id, { last_used_at: now }).catch(() => {});
      } catch (err: any) {
        failed += 1;
        const statusCode = Number(err?.statusCode || err?.status || 0);
        if (statusCode === 404 || statusCode === 410) {
          deactivated += 1;
          await svc.entities.PushSubscription.update(sub.id, { is_active: false }).catch(() => {});
        }
      }
    })
  );

  return { configured: true, sent, failed, deactivated };
}

/**
 * Resolves every active school administrator email & user ID (school owner,
 * primary admin_email, and all active SchoolAdmin rows), deduplicated.
 */
export async function resolveSchoolAdminRecipients(
  svc: any,
  schoolId: string
): Promise<{ emails: string[]; userIds: string[]; schoolName: string }> {
  const [schools, admins] = await Promise.all([
    svc.entities.School.filter({ id: schoolId }).then(toArray).catch(() => []),
    svc.entities.SchoolAdmin.filter({ school_id: schoolId, status: 'active' })
      .then(toArray)
      .catch(() => []),
  ]);

  const school = schools[0] || null;
  const emailSet = new Set<string>();
  const userIdSet = new Set<string>();

  if (school?.owner_email) emailSet.add(lower(school.owner_email));
  if (school?.admin_email) emailSet.add(lower(school.admin_email));
  if (school?.created_by_id) userIdSet.add(String(school.created_by_id).trim());

  for (const a of admins) {
    if (a?.email) emailSet.add(lower(a.email));
    if (a?.user_id) userIdSet.add(String(a.user_id).trim());
  }

  // Fallback: look up owner user email by created_by_id if none found
  if (emailSet.size === 0 && school?.created_by_id) {
    const ownerRows = toArray(
      await svc.entities.User.filter({ id: school.created_by_id }).catch(() => [])
    );
    if (ownerRows[0]?.email) emailSet.add(lower(ownerRows[0].email));
  }

  return {
    emails: [...emailSet].filter(Boolean),
    userIds: [...userIdSet].filter(Boolean),
    schoolName: school?.name || 'your school',
  };
}

/**
 * Creates in-app Notification records AND sends immediate high-urgency Web Push
 * to every active administrator of a school in parallel.
 */
export async function notifySchoolAdmins(
  svc: any,
  opts: {
    schoolId: string;
    type: string;
    title: string;
    message: string;
    link?: string;
    refId?: string;
    tag?: string;
  }
) {
  const { emails, userIds } = await resolveSchoolAdminRecipients(svc, opts.schoolId);
  if (emails.length === 0 && userIds.length === 0) {
    return { notified: 0, push: { sent: 0, failed: 0 } };
  }

  const link = opts.link || '/admin/alerts';
  const createTasks = emails.map((email) =>
    svc.entities.Notification.create({
      school_id: opts.schoolId,
      recipient_email: email,
      recipient_role: 'admin',
      type: opts.type,
      title: opts.title,
      message: opts.message,
      ref_id: opts.refId || '',
      link,
      is_read: false,
    }).catch(() => null)
  );

  const pushTask = sendPushToRecipients(svc, {
    schoolId: opts.schoolId,
    emails,
    userIds,
    title: opts.title,
    body: opts.message,
    url: link,
    tag: opts.tag || `admin-${opts.type}`,
  }).catch(() => ({ sent: 0, failed: 0 }));

  const [, pushResult] = await Promise.all([Promise.allSettled(createTasks), pushTask]);
  return { notified: emails.length, push: pushResult };
}

export async function deactivateUserSchoolPush(
  svc: any,
  opts: { schoolId: string; userId?: string; email?: string }
) {
  if (!opts.schoolId) return 0;
  const queries: Promise<any[]>[] = [];
  if (opts.userId) {
    queries.push(
      svc.entities.PushSubscription.filter({
        school_id: opts.schoolId,
        user_id: opts.userId,
        is_active: true,
      })
        .then(toArray)
        .catch(() => [])
    );
  }
  const email = lower(opts.email);
  if (email) {
    queries.push(
      svc.entities.PushSubscription.filter({
        school_id: opts.schoolId,
        email,
        is_active: true,
      })
        .then(toArray)
        .catch(() => [])
    );
  }
  const lists = await Promise.all(queries);
  const seen = new Set<string>();
  let count = 0;
  for (const list of lists) {
    for (const sub of list) {
      if (!sub?.id || seen.has(sub.id)) continue;
      seen.add(sub.id);
      await svc.entities.PushSubscription.update(sub.id, { is_active: false }).catch(() => {});
      count += 1;
    }
  }
  return count;
}
