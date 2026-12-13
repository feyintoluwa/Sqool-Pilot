import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const VALID_TEMPLATES = new Set(['interview', 'offer', 'rejection']);
const TEMPLATE_TO_STAGE: Record<string, string> = {
  interview: 'interview',
  offer: 'offer',
  rejection: 'rejected',
};

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const isPlatformAdmin = user.role === 'admin';
    const isSchoolAdmin = user.app_role === 'admin' && Boolean(user.school_id);
    if (!isPlatformAdmin && !isSchoolAdmin) {
      return Response.json(
        { error: 'Forbidden: school administrators only.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const applicationId = String(body.applicationId || '').trim();
    const templateType = String(body.templateType || '').trim().toLowerCase();
    const subject = String(body.subject || '').trim().slice(0, 200);
    const messageBody = String(body.body || '').trim().slice(0, 6000);
    const updateStage = body.updateStage !== false;
    const interviewDate = String(body.interviewDate || '').trim();
    const interviewTime = String(body.interviewTime || '').trim();
    const interviewLocation = String(body.interviewLocation || '').trim().slice(0, 300);

    if (!applicationId) {
      return Response.json({ error: 'Application ID is required.' }, { status: 400 });
    }
    if (!VALID_TEMPLATES.has(templateType)) {
      return Response.json({ error: 'Invalid message template type.' }, { status: 400 });
    }
    if (!subject || !messageBody) {
      return Response.json({ error: 'Email subject and message body are required.' }, { status: 400 });
    }
    if (templateType === 'interview' && (!interviewDate || !interviewTime || !interviewLocation)) {
      return Response.json(
        { error: 'Please provide interview date, time, and venue or meeting link.' },
        { status: 400 }
      );
    }

    const svc = base44.asServiceRole;
    const foundApps = await svc.entities.Application.filter({ id: applicationId });
    const app = (foundApps || [])[0];
    if (!app) {
      return Response.json({ error: 'Application not found.' }, { status: 404 });
    }

    if (!isPlatformAdmin && app.school_id !== user.school_id) {
      return Response.json(
        { error: 'Forbidden: you do not have access to this application.' },
        { status: 403 }
      );
    }

    if (!app.email) {
      return Response.json({ error: 'Applicant does not have an email address.' }, { status: 400 });
    }

    // Send the edited email to the applicant
    await svc.integrations.Core.SendEmail({
      to: app.email,
      subject,
      body: messageBody,
    });

    const nowIso = new Date().toISOString();
    const senderLabel = user.full_name || user.email || user.id;

    const currentMessages = Array.isArray(app.sent_messages) ? [...app.sent_messages] : [];
    currentMessages.unshift({
      id: `msg-${Date.now()}`,
      template_type: templateType,
      subject,
      sent_by: senderLabel,
      sent_at: nowIso,
    });

    const patch: Record<string, any> = {
      sent_messages: currentMessages,
    };

    if (templateType === 'interview') {
      patch.interview_details = {
        date: interviewDate,
        time: interviewTime,
        location: interviewLocation,
        scheduled_at: nowIso,
      };
    }

    const targetStage = TEMPLATE_TO_STAGE[templateType];
    const previousStage = app.stage || 'applied';
    let stageChanged = false;

    if (updateStage && targetStage && previousStage !== targetStage) {
      patch.stage = targetStage;
      stageChanged = true;
    }

    await svc.entities.Application.update(app.id, patch);

    if (stageChanged) {
      const note =
        templateType === 'interview'
          ? `Interview invitation sent (${interviewDate} at ${interviewTime}, ${interviewLocation})`
          : templateType === 'offer'
          ? 'Offer email sent to applicant'
          : 'Rejection email sent to applicant';

      await svc.entities.ApplicationStageHistory.create({
        application_id: app.id,
        from_stage: previousStage,
        to_stage: targetStage,
        changed_by: senderLabel,
        note,
        changed_at: nowIso,
      }).catch(() => {});
    }

    await svc.entities.ApplicationAuditLog.create({
      application_id: app.id,
      school_id: app.school_id,
      actor_user_id: user.id,
      actor_email: user.email || senderLabel,
      actor_role: isSchoolAdmin && app.school_id === user.school_id ? 'school_admin' : 'super_admin_support',
      action: 'message_sent',
      details: `Sent ${templateType} email: ${subject}`,
      created_at: nowIso,
    }).catch(() => {});

    return Response.json(
      {
        success: true,
        stage_changed: stageChanged,
        new_stage: stageChanged ? targetStage : previousStage,
        interview_details: patch.interview_details || app.interview_details || null,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not send email right now.' },
      { status: 500 }
    );
  }
}
