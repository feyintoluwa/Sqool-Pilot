import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const svc = base44.asServiceRole;

    // Resolve this signed-in user's Teacher record
    let teacher: any = null;
    const byUserId = await svc.entities.Teacher.filter({ user_id: user.id }).catch(() => []);
    if (byUserId && byUserId.length > 0) {
      teacher =
        (user.school_id && byUserId.find((t: any) => t.school_id === user.school_id)) ||
        byUserId[0];
    }
    if (!teacher && user.email) {
      const byEmail = await svc.entities.Teacher.filter({ email: user.email }).catch(() => []);
      if (byEmail && byEmail.length > 0) {
        teacher =
          (user.school_id && byEmail.find((t: any) => t.school_id === user.school_id)) ||
          byEmail[0];
      }
    }

    if (!teacher) {
      return Response.json(
        { items: [], teacher: null, summary: { total: 0, approved: 0, submitted: 0, pending: 0, rejected: 0 } },
        { status: 200 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'list').trim().toLowerCase();

    if (action === 'submit_item') {
      const itemId = String(body.itemId || '').trim();
      const fileUrl = String(body.file_url || '').trim();
      const fileName = String(body.file_name || '').trim().slice(0, 160);
      const submissionNote = String(body.submission_note || '').trim().slice(0, 1000);

      if (!itemId) {
        return Response.json({ error: 'Checklist item ID is required.' }, { status: 400 });
      }
      if (!fileUrl && !submissionNote) {
        return Response.json(
          { error: 'Please upload a file or enter details before submitting.' },
          { status: 400 }
        );
      }

      const found = await svc.entities.OnboardingChecklistItem.filter({ id: itemId });
      const item = (found || [])[0];
      if (!item || item.staff_id !== teacher.id) {
        return Response.json({ error: 'Onboarding item not found.' }, { status: 404 });
      }
      if (item.status === 'approved') {
        return Response.json({ error: 'This item has already been approved.' }, { status: 400 });
      }

      const nowIso = new Date().toISOString();
      const updated = await svc.entities.OnboardingChecklistItem.update(item.id, {
        status: 'submitted',
        ...(fileUrl ? { file_url: fileUrl, file_name: fileName || 'Document' } : {}),
        ...(submissionNote ? { submission_note: submissionNote } : {}),
        submitted_at: nowIso,
        review_note: '',
      });

      return Response.json({ success: true, item: updated }, { status: 200 });
    }

    // Default: list items
    const items =
      (await svc.entities.OnboardingChecklistItem.filter({
        staff_id: teacher.id,
        school_id: teacher.school_id,
      })) || [];

    items.sort((a: any, b: any) =>
      String(a.created_date || '').localeCompare(String(b.created_date || ''))
    );

    const summary = {
      total: items.length,
      approved: items.filter((i: any) => i.status === 'approved').length,
      submitted: items.filter((i: any) => i.status === 'submitted').length,
      pending: items.filter((i: any) => !i.status || i.status === 'pending').length,
      rejected: items.filter((i: any) => i.status === 'rejected').length,
    };

    return Response.json(
      {
        teacher: {
          id: teacher.id,
          full_name: teacher.full_name,
          email: teacher.email,
          subject: teacher.subject || '',
        },
        items,
        summary,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not load onboarding checklist.' },
      { status: 500 }
    );
  }
}
