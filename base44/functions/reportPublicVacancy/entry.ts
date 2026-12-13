import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

const VALID_REASONS = new Set([
  'scam_or_fraud',
  'misleading_details',
  'expired_or_fake',
  'inappropriate_content',
  'other',
]);

function slugify(value: unknown): string {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const vacancyId = String(body.vacancyId || '').trim();
    const reason = String(body.reason || '').trim();
    const details = String(body.details || '').trim().slice(0, 1000);
    const reporterEmail = String(body.reporterEmail || '').trim().slice(0, 200);

    if (!vacancyId) {
      return Response.json({ error: 'Vacancy ID is required.' }, { status: 400 });
    }
    if (!VALID_REASONS.has(reason)) {
      return Response.json({ error: 'Please select a valid report reason.' }, { status: 400 });
    }
    if (reason === 'other' && details.length < 5) {
      return Response.json(
        { error: 'Please provide a brief explanation when selecting Other.' },
        { status: 400 }
      );
    }

    const found = await base44.asServiceRole.entities.Vacancy.filter({ id: vacancyId });
    const vacancy = (found || [])[0];
    if (!vacancy) {
      return Response.json({ error: 'Vacancy not found.' }, { status: 404 });
    }

    const schools = await base44.asServiceRole.entities.School.filter({ id: vacancy.school_id });
    const school = (schools || [])[0];
    if (!school || school.platform_status === 'suspended') {
      return Response.json({ error: 'Vacancy not found.' }, { status: 404 });
    }

    const schoolSlug = school.slug || slugify(school.name) || slugify(school.username) || school.id;

    const record = await base44.asServiceRole.entities.VacancyReport.create({
      vacancy_id: vacancy.id,
      school_id: school.id,
      vacancy_title: vacancy.title || 'Untitled Vacancy',
      school_name: school.name || 'School',
      school_slug: schoolSlug,
      reason,
      details,
      reporter_email: reporterEmail,
      status: 'pending',
      created_at: new Date().toISOString(),
    });

    return Response.json(
      {
        success: true,
        report_id: record?.id || '',
        message: 'Thank you. This listing has been flagged for Sqool Pilot review.',
      },
      { status: 201 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not submit report right now.' },
      { status: 500 }
    );
  }
}
