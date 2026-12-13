import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const STAGE_LABELS: Record<string, string> = {
  applied: 'Application Received',
  shortlisted: 'Shortlisted',
  interview: 'Interview Stage',
  offer: 'Offer Extended',
  hired: 'Hired',
  rejected: 'Not Selected',
};

function slugify(value: unknown): string {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function buildSafeStatusPayload(svc: any, app: any) {
  const [vacancies, schools, history] = await Promise.all([
    svc.entities.Vacancy.filter({ id: app.vacancy_id }).catch(() => []),
    svc.entities.School.filter({ id: app.school_id }).catch(() => []),
    svc.entities.ApplicationStageHistory.filter({ application_id: app.id }).catch(() => []),
  ]);

  const vacancy = (vacancies || [])[0];
  const school = (schools || [])[0];
  const schoolSlug = school
    ? school.slug || slugify(school.name) || slugify(school.username) || school.id
    : '';

  // Strictly strip internal admin notes and changed_by from timeline
  const timeline = (history || [])
    .map((h: any) => ({
      stage: h.to_stage || 'applied',
      label: STAGE_LABELS[h.to_stage] || h.to_stage || 'Updated',
      timestamp: h.changed_at || h.created_date || '',
    }))
    .sort((a: any, b: any) => String(a.timestamp).localeCompare(String(b.timestamp)));

  if (timeline.length === 0) {
    timeline.push({
      stage: app.stage || 'applied',
      label: STAGE_LABELS[app.stage] || 'Application Received',
      timestamp: app.created_at || app.created_date || '',
    });
  }

  const requestedDocuments = Array.isArray(app.requested_documents)
    ? app.requested_documents.map((d: any, idx: number) => ({
        id: d.id || `req-${idx}`,
        name: d.name || 'Requested Document',
        status: d.status === 'uploaded' ? 'uploaded' : 'pending',
        requested_at: d.requested_at || '',
        file_name: d.file_name || '',
        uploaded_at: d.uploaded_at || '',
      }))
    : [];

  const uploadedDocuments = Array.isArray(app.document_entries)
    ? app.document_entries.map((d: any) => ({
        label: d.label || 'Document',
        file_name: d.file_name || 'Uploaded file',
        uploaded_at: d.uploaded_at || '',
      }))
    : app.cv_file_url
    ? [{ label: 'CV / Resume', file_name: 'Submitted CV', uploaded_at: app.created_at || '' }]
    : [];

  const interviewDetails =
    app.interview_details &&
    (app.interview_details.date || app.interview_details.time || app.interview_details.location)
      ? {
          date: app.interview_details.date || '',
          time: app.interview_details.time || '',
          location: app.interview_details.location || '',
        }
      : null;

  return {
    reference_number: app.reference_number || '',
    applicant_name: app.applicant_name || '',
    stage: app.stage || 'applied',
    stage_label: STAGE_LABELS[app.stage] || 'Application Received',
    created_at: app.created_at || app.created_date || '',
    vacancy_title: vacancy?.title || 'Vacancy',
    school_name: school?.name || 'School',
    school_slug: schoolSlug,
    school_logo_url: school?.logo_url || '',
    interview_details: interviewDetails,
    timeline,
    requested_documents: requestedDocuments,
    uploaded_documents: uploadedDocuments,
  };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const token = String(body.token || '').trim();
    const action = String(body.action || 'get').trim().toLowerCase();

    if (!token || token.length < 32) {
      return Response.json(
        { error: 'Invalid or expired application status link.', not_found: true },
        { status: 404 }
      );
    }

    const svc = base44.asServiceRole;
    const foundApps = await svc.entities.Application.filter({ status_token: token });
    const app = (foundApps || [])[0];

    if (!app) {
      return Response.json(
        { error: 'Application not found. Please check your status link.', not_found: true },
        { status: 404 }
      );
    }

    if (action === 'get') {
      const payload = await buildSafeStatusPayload(svc, app);
      return Response.json(payload, { status: 200 });
    }

    if (action === 'attach_document') {
      const requestedId = String(body.requested_id || '').trim();
      const documentName = String(body.document_name || 'Requested Document').trim();
      const fileUrl = String(body.file_url || '').trim();
      const fileName = String(body.file_name || 'Document').trim();

      if (!fileUrl) {
        return Response.json({ error: 'Uploaded file URL is required.' }, { status: 400 });
      }

      const nowIso = new Date().toISOString();
      const currentRequested = Array.isArray(app.requested_documents)
        ? [...app.requested_documents]
        : [];

      let matched = false;
      const updatedRequested = currentRequested.map((item: any, idx: number) => {
        const itemId = item.id || `req-${idx}`;
        if (
          (requestedId && itemId === requestedId) ||
          (!requestedId && item.name === documentName && item.status !== 'uploaded')
        ) {
          matched = true;
          return {
            ...item,
            id: itemId,
            status: 'uploaded',
            file_url: fileUrl,
            file_name: fileName,
            uploaded_at: nowIso,
          };
        }
        return item;
      });

      if (!matched) {
        return Response.json(
          { error: 'This requested document item was not found.' },
          { status: 404 }
        );
      }

      const currentOtherDocs = Array.isArray(app.other_documents) ? [...app.other_documents] : [];
      currentOtherDocs.push(fileUrl);

      const currentEntries = Array.isArray(app.document_entries) ? [...app.document_entries] : [];
      currentEntries.push({
        label: documentName,
        file_name: fileName,
        file_url: fileUrl,
        uploaded_at: nowIso,
      });

      await svc.entities.Application.update(app.id, {
        requested_documents: updatedRequested,
        other_documents: currentOtherDocs,
        document_entries: currentEntries,
      });

      const refreshed = {
        ...app,
        requested_documents: updatedRequested,
        other_documents: currentOtherDocs,
        document_entries: currentEntries,
      };
      const payload = await buildSafeStatusPayload(svc, refreshed);
      return Response.json({ success: true, ...payload }, { status: 200 });
    }

    return Response.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not load application status.' },
      { status: 500 }
    );
  }
}
