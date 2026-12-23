import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isPlatformAdmin, recordPlatformAudit } from '../../shared/platform.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';

const VALID_CATEGORIES = new Set([
  'bug',
  'complaint',
  'billing',
  'feature_request',
  'account_access',
  'other',
]);
const VALID_STATUSES = new Set(['open', 'in_progress', 'resolved', 'closed']);
const VALID_PRIORITIES = new Set(['low', 'normal', 'high', 'urgent']);

const toArray = (res: any) => (Array.isArray(res) ? res : res?.items || []);

function generateTicketNumber(): string {
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const num = 1000 + (((bytes[0] << 8) | bytes[1]) % 9000);
  return `SQP-${num}`;
}

function inferPriority(category: string, planTier: string): string {
  if (planTier === 'max' && (category === 'billing' || category === 'account_access' || category === 'complaint')) {
    return 'urgent';
  }
  if (category === 'billing' || category === 'account_access' || planTier === 'max') {
    return 'high';
  }
  if (planTier === 'pro' && (category === 'complaint' || category === 'bug')) {
    return 'high';
  }
  if (category === 'feature_request') return 'low';
  return 'normal';
}

function supportLinkForRole(role: string): string {
  if (role === 'teacher') return '/teacher/support';
  if (role === 'parent') return '/parent/support';
  return '/admin/support';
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
    const action = String(body.action || 'list_mine').trim();

    // ── 1. Create Support Ticket / Feedback ─────────────────────────────────
    if (action === 'create') {
      const rawCat = String(body.category || 'complaint').trim().toLowerCase();
      const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'other';
      const subject = String(body.subject || '').trim().slice(0, 180);
      const message = String(body.message || '').trim().slice(0, 4000);
      const screenshotUrl = String(body.screenshot_url || '').trim().slice(0, 500);
      const pageUrl = String(body.page_url || '').trim().slice(0, 300);
      const deviceInfo = String(body.device_info || '').trim().slice(0, 300);

      if (subject.length < 3) {
        return Response.json({ error: 'Please enter a short subject (at least 3 characters).' }, { status: 400 });
      }
      if (message.length < 8) {
        return Response.json({ error: 'Please describe your issue or feedback in a bit more detail.' }, { status: 400 });
      }

      const rawRole = String(user.data?.app_role || user.app_role || 'admin').toLowerCase();
      const userRole = ['admin', 'teacher', 'parent'].includes(rawRole) ? rawRole : 'other';
      const schoolId = String(body.school_id || user.data?.school_id || user.school_id || '').trim();

      let schoolName = String(body.school_name || '').trim();
      let planTier = 'none';

      if (schoolId) {
        const [schools, subs] = await Promise.all([
          svc.entities.School.filter({ id: schoolId }).catch(() => []),
          svc.entities.Subscription.filter({ school_id: schoolId }).catch(() => []),
        ]);
        const school = toArray(schools)[0];
        const sub = toArray(subs)[0];
        if (school?.name) schoolName = school.name;
        if (sub) {
          if (sub.subscription_status === 'trial') planTier = 'trial';
          else if (['basic', 'pro', 'max'].includes(String(sub.current_plan || '').toLowerCase())) {
            planTier = String(sub.current_plan).toLowerCase();
          }
        }
      }

      const priority = inferPriority(category, planTier);
      const ticketNumber = generateTicketNumber();
      const userName =
        String(user.full_name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email || 'User').trim();

      const ticket = await svc.entities.SupportTicket.create({
        ticket_number: ticketNumber,
        user_id: user.id,
        user_name: userName,
        user_email: String(user.email || '').trim(),
        user_role: userRole,
        school_id: schoolId,
        school_name: schoolName,
        plan_tier: planTier,
        category,
        priority,
        subject,
        message,
        screenshot_url: screenshotUrl || undefined,
        page_url: pageUrl || undefined,
        device_info: deviceInfo || undefined,
        status: 'open',
      });

      // Best-effort notify platform admins via email + in-app notification + web push
      try {
        const platformAdmins = toArray(await svc.entities.User.filter({ role: 'admin' }).catch(() => []));
        const adminEmails = [
          ...new Set(platformAdmins.map((a: any) => String(a.email || '').trim().toLowerCase()).filter(Boolean)),
        ];
        const adminIds = platformAdmins.map((a: any) => a.id).filter(Boolean);

        const notifTitle = `[${ticketNumber}] New ${category.replace('_', ' ')} (${planTier.toUpperCase()})`;
        const notifBody = `${userName}${schoolName ? ` · ${schoolName}` : ''}: ${subject}`;

        await Promise.all([
          ...adminEmails.slice(0, 5).map((to) =>
            svc.integrations.Core.SendEmail({
              to,
              subject: `${notifTitle} — ${subject}`,
              body: `New support ticket submitted on Sqool Pilot:\n\nTicket: ${ticketNumber}\nPriority: ${priority.toUpperCase()}\nCategory: ${category}\nPlan: ${planTier.toUpperCase()}\nSchool: ${schoolName || '—'}\nFrom: ${userName} (${user.email || '—'}, ${userRole})\nPage: ${pageUrl || '—'}\n\nSubject: ${subject}\n\nMessage:\n${message}\n\nOpen Platform Support Inbox: https://sqoolpilot.com/platform/support`,
            })
              .then(() =>
                logWorkspaceIntegration(svc, {
                  schoolId: ticket?.school_id || 'platform',
                  integrationType: 'send_email',
                  feature: 'support_email',
                  creditsUsed: 1,
                  actorEmail: user?.email,
                })
              )
              .catch(() => {})
          ),
          sendPushToRecipients(svc, {
            userIds: adminIds,
            emails: adminEmails,
            title: notifTitle,
            body: notifBody,
            url: '/platform/support',
            tag: `support-${ticketNumber}`,
          }).catch(() => {}),
        ]);
      } catch {
        // Never fail ticket creation if notification fails
      }

      return Response.json({ success: true, ticket });
    }

    // ── 2. List Current User's Tickets ──────────────────────────────────────
    if (action === 'list_mine') {
      const rows = toArray(
        await svc.entities.SupportTicket.filter({ user_id: user.id }, '-created_date', 100).catch(() => [])
      );
      return Response.json({ tickets: rows });
    }

    // ── 3. Platform Admin: List All Tickets ─────────────────────────────────
    if (action === 'list_all') {
      if (!isPlatformAdmin(user)) {
        return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
      }
      const rows = toArray(
        await svc.entities.SupportTicket.list('-created_date', 250).catch(() => [])
      );
      const summary = {
        total: rows.length,
        open: rows.filter((t: any) => t.status === 'open').length,
        in_progress: rows.filter((t: any) => t.status === 'in_progress').length,
        resolved: rows.filter((t: any) => t.status === 'resolved' || t.status === 'closed').length,
      };
      return Response.json({ tickets: rows, summary });
    }

    // ── 4. Platform Admin: Reply / Update Status ────────────────────────────
    if (action === 'reply') {
      if (!isPlatformAdmin(user)) {
        return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
      }
      const ticketId = String(body.ticket_id || '').trim();
      const replyText = String(body.admin_reply || '').trim().slice(0, 4000);
      const rawStatus = String(body.status || '').trim().toLowerCase();
      const rawPriority = String(body.priority || '').trim().toLowerCase();

      if (!ticketId) return Response.json({ error: 'ticket_id is required' }, { status: 400 });

      const existingRows = toArray(await svc.entities.SupportTicket.filter({ id: ticketId }).catch(() => []));
      const ticket = existingRows[0];
      if (!ticket) return Response.json({ error: 'Ticket not found' }, { status: 404 });

      const nowIso = new Date().toISOString();
      const nextStatus = VALID_STATUSES.has(rawStatus)
        ? rawStatus
        : replyText
          ? 'in_progress'
          : ticket.status;

      const patch: Record<string, any> = { status: nextStatus };
      if (VALID_PRIORITIES.has(rawPriority)) patch.priority = rawPriority;
      if (replyText) {
        patch.admin_reply = replyText;
        patch.replied_by = user.full_name || user.email || 'Sqool Pilot Support';
        patch.replied_at = nowIso;
      }
      if (nextStatus === 'resolved' || nextStatus === 'closed') {
        patch.resolved_at = nowIso;
      }

      const updated = await svc.entities.SupportTicket.update(ticket.id, patch);

      await recordPlatformAudit(base44, {
        user,
        req,
        action: 'SUPPORT_TICKET_UPDATED',
        category: 'support',
        targetType: 'SupportTicket',
        targetId: ticket.id,
        targetName: ticket.ticket_number,
        details: `Status -> ${nextStatus}${replyText ? ' (replied)' : ''}`,
      }).catch(() => {});

      // Notify submitter via in-app Notification, Web Push & Email
      const link = supportLinkForRole(ticket.user_role);
      try {
        if (ticket.user_email) {
          await svc.entities.Notification.create({
            school_id: ticket.school_id || '',
            recipient_email: ticket.user_email,
            recipient_user_id: ticket.user_id || '',
            type: 'system',
            title: `Support reply on ${ticket.ticket_number}`,
            message: replyText
              ? replyText.slice(0, 200)
              : `Your ticket "${ticket.subject}" is now ${nextStatus.replace('_', ' ')}.`,
            link,
            is_read: false,
          }).catch(() => {});

          await svc.integrations.Core.SendEmail({
            to: ticket.user_email,
            subject: `Re: [${ticket.ticket_number}] ${ticket.subject}`,
            body: `Hello ${ticket.user_name || ''},\n\nSqool Pilot Support has updated your ticket (${ticket.ticket_number} — ${nextStatus.replace('_', ' ').toUpperCase()}):\n\n${replyText || 'Your ticket status has been updated.'}\n\nYou can view your tickets in the Help & Support section of your Sqool Pilot portal.\n\n— Sqool Pilot Support`,
          })
            .then(() =>
              logWorkspaceIntegration(svc, {
                schoolId: ticket.school_id || 'platform',
                integrationType: 'send_email',
                feature: 'support_email',
                creditsUsed: 1,
                actorEmail: user?.email,
              })
            )
            .catch(() => {});
        }

        if (ticket.user_id || ticket.user_email) {
          await sendPushToRecipients(svc, {
            userIds: ticket.user_id ? [ticket.user_id] : [],
            emails: ticket.user_email ? [ticket.user_email] : [],
            title: `Support reply · ${ticket.ticket_number}`,
            body: replyText ? replyText.slice(0, 140) : `Status updated to ${nextStatus.replace('_', ' ')}`,
            url: link,
            tag: `support-reply-${ticket.ticket_number}`,
          }).catch(() => {});
        }
      } catch {
        // non-fatal
      }

      return Response.json({ success: true, ticket: updated });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Support service error' }, { status: 500 });
  }
}
