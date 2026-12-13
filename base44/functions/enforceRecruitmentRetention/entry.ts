import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { deleteObject, isR2Key } from '../../shared/r2Storage.ts';

function collectApplicationR2Keys(app: any): string[] {
  const keys = new Set<string>();
  if (isR2Key(app.cv_file_url)) keys.add(app.cv_file_url);
  if (Array.isArray(app.other_documents)) {
    for (const u of app.other_documents) if (isR2Key(u)) keys.add(u);
  }
  if (Array.isArray(app.document_entries)) {
    for (const d of app.document_entries) if (isR2Key(d?.file_url)) keys.add(d.file_url);
  }
  if (Array.isArray(app.requested_documents)) {
    for (const d of app.requested_documents) if (isR2Key(d?.file_url)) keys.add(d.file_url);
  }
  return Array.from(keys);
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const isSuperAdmin = user.role === 'admin';
    const isSchoolAdmin = user.app_role === 'admin' && Boolean(user.school_id);
    if (!isSuperAdmin && !isSchoolAdmin) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const targetSchoolId = isSuperAdmin && body.schoolId ? String(body.schoolId) : user.school_id;
    if (!targetSchoolId) {
      return Response.json({ error: 'School ID is required.' }, { status: 400 });
    }

    const svc = base44.asServiceRole;
    const schools = await svc.entities.School.filter({ id: targetSchoolId });
    const school = (schools || [])[0];
    if (!school) {
      return Response.json({ error: 'School not found.' }, { status: 404 });
    }

    const retentionMonths = Math.min(
      Math.max(Number(school.recruitment_retention_months) || 12, 1),
      60
    );

    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - retentionMonths);
    const cutoffMs = cutoffDate.getTime();

    const rejectedApps =
      (await svc.entities.Application.filter({
        school_id: school.id,
        stage: 'rejected',
      })) || [];

    const nowIso = new Date().toISOString();
    let anonymizedCount = 0;

    for (const app of rejectedApps) {
      if (app.anonymized) continue;
      const refDateStr = app.updated_date || app.created_at || app.created_date;
      const refMs = refDateStr ? Date.parse(refDateStr) : 0;
      if (!refMs || refMs > cutoffMs) continue;

      // Delete stored applicant files from Cloudflare R2 before clearing references
      const r2Keys = collectApplicationR2Keys(app);
      await Promise.all(r2Keys.map((k) => deleteObject(k)));

      await svc.entities.Application.update(app.id, {
        applicant_name: 'Anonymized Applicant',
        email: 'anonymized@deleted.local',
        phone: '',
        normalized_email: '',
        normalized_phone: '',
        qualification: '',
        subjects_can_teach: [],
        cover_note: '',
        screening_answers: [],
        cv_file_url: '',
        other_documents: [],
        document_entries: [],
        requested_documents: [],
        internal_notes: [],
        interview_details: null,
        anonymized: true,
        anonymized_at: nowIso,
      });

      await svc.entities.ApplicationAuditLog.create({
        application_id: app.id,
        school_id: school.id,
        actor_user_id: 'system',
        actor_email: 'retention-policy',
        actor_role: 'system',
        action: 'anonymized',
        details: `Automatically anonymized rejected application after ${retentionMonths}-month retention period`,
        created_at: nowIso,
      }).catch(() => {});

      anonymizedCount++;
    }

    return Response.json(
      {
        success: true,
        retention_months: retentionMonths,
        anonymized_count: anonymizedCount,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not enforce recruitment retention policy.' },
      { status: 500 }
    );
  }
}
