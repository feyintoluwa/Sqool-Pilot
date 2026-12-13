import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isPlatformAdmin } from '../../shared/platform.ts';

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!isPlatformAdmin(user)) {
      return Response.json(
        { error: 'Forbidden: platform administrators only' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'list').trim().toLowerCase();
    const svc = base44.asServiceRole;

    if (action === 'list') {
      const statusFilter = String(body.status || 'all').trim().toLowerCase();
      const allReports = (await svc.entities.VacancyReport.list()) || [];

      const counts = {
        all: allReports.length,
        pending: allReports.filter((r: any) => (r.status || 'pending') === 'pending').length,
        action_taken: allReports.filter((r: any) => r.status === 'action_taken').length,
        dismissed: allReports.filter((r: any) => r.status === 'dismissed').length,
      };

      const filtered =
        statusFilter === 'all'
          ? allReports
          : allReports.filter((r: any) => (r.status || 'pending') === statusFilter);

      filtered.sort((a: any, b: any) => {
        const da = a.created_at || a.created_date || '';
        const db = b.created_at || b.created_date || '';
        return db.localeCompare(da);
      });

      // Enrich with current vacancy & school state so super admins know if it is still live
      const [vacancies, schools] = await Promise.all([
        svc.entities.Vacancy.list().catch(() => []),
        svc.entities.School.list().catch(() => []),
      ]);
      const vacancyById: Record<string, any> = {};
      for (const v of vacancies || []) vacancyById[v.id] = v;
      const schoolById: Record<string, any> = {};
      for (const s of schools || []) schoolById[s.id] = s;

      const items = filtered.map((r: any) => {
        const v = vacancyById[r.vacancy_id];
        const s = schoolById[r.school_id];
        return {
          ...r,
          vacancy_status: v ? v.status : 'deleted',
          vacancy_show_on_job_board: v ? Boolean(v.show_on_job_board) : false,
          vacancy_deadline: v?.deadline || '',
          school_status: s ? s.platform_status || 'active' : 'deleted',
        };
      });

      return Response.json({ items, counts }, { status: 200 });
    }

    const reportId = String(body.reportId || '').trim();
    const reviewNote = String(body.reviewNote || '').trim().slice(0, 500);
    if (!reportId) {
      return Response.json({ error: 'Report ID is required.' }, { status: 400 });
    }

    const foundReports = await svc.entities.VacancyReport.filter({ id: reportId });
    const report = (foundReports || [])[0];
    if (!report) {
      return Response.json({ error: 'Report not found.' }, { status: 404 });
    }

    const reviewer = user.email || user.full_name || user.id;
    const nowIso = new Date().toISOString();

    if (action === 'dismiss') {
      await svc.entities.VacancyReport.update(report.id, {
        status: 'dismissed',
        reviewed_by: reviewer,
        review_note: reviewNote || 'Dismissed after review',
        reviewed_at: nowIso,
      });
      return Response.json({ success: true, status: 'dismissed' }, { status: 200 });
    }

    if (action === 'unlist_job_board') {
      if (report.vacancy_id) {
        await svc.entities.Vacancy.update(report.vacancy_id, {
          show_on_job_board: false,
        }).catch(() => {});
      }
      await svc.entities.VacancyReport.update(report.id, {
        status: 'action_taken',
        reviewed_by: reviewer,
        review_note: reviewNote || 'Removed from public Sqool Pilot job board',
        reviewed_at: nowIso,
      });
      return Response.json({ success: true, status: 'action_taken' }, { status: 200 });
    }

    if (action === 'close_vacancy') {
      if (report.vacancy_id) {
        await svc.entities.Vacancy.update(report.vacancy_id, {
          status: 'closed',
          show_on_job_board: false,
        }).catch(() => {});
      }
      await svc.entities.VacancyReport.update(report.id, {
        status: 'action_taken',
        reviewed_by: reviewer,
        review_note: reviewNote || 'Vacancy closed and removed from job board',
        reviewed_at: nowIso,
      });
      return Response.json({ success: true, status: 'action_taken' }, { status: 200 });
    }

    return Response.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Failed to process flagged vacancies request.' },
      { status: 500 }
    );
  }
}
