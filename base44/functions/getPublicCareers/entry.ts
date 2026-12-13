import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
};

function slugify(value: unknown): string {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getTodayLagos(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function isVacancyOpen(v: any, todayStr: string): boolean {
  if (!v || v.status !== 'published') return false;
  if (v.show_on_careers_page === false) return false;
  if (v.deadline && String(v.deadline).slice(0, 10) < todayStr) return false;
  return true;
}

function sanitizeSchool(s: any) {
  const effectiveSlug = s.slug || slugify(s.name) || slugify(s.username) || s.id;
  return {
    id: s.id,
    name: s.name || 'School',
    slug: effectiveSlug,
    logo_url: s.logo_url || '',
    motto: s.motto || '',
    description: s.description || '',
    school_type: s.school_type || '',
    school_mode: s.school_mode || '',
    city: s.city || '',
    state: s.state || '',
    contact_email: s.report_email || '',
    contact_phone: s.report_phone || '',
  };
}

function sanitizeVacancyCard(v: any) {
  return {
    id: v.id,
    title: v.title || '',
    subject: v.subject || '',
    class_level: v.class_level || '',
    contract_type: v.contract_type || 'full-time',
    location: v.location || '',
    deadline: v.deadline || '',
    created_at: v.created_at || v.created_date || '',
  };
}

function sanitizeVacancyDetail(v: any) {
  return {
    ...sanitizeVacancyCard(v),
    description: v.description || '',
    requirements: v.requirements || '',
    required_documents: Array.isArray(v.required_documents) ? v.required_documents : [],
    screening_questions: Array.isArray(v.screening_questions) ? v.screening_questions : [],
    status: v.status || 'published',
  };
}

async function findSchoolBySlug(base44: any, rawSlug: string) {
  const normalized = slugify(rawSlug);
  if (!normalized) return null;

  const exact = await base44.asServiceRole.entities.School.filter({ slug: normalized });
  if (exact && exact.length > 0) {
    const active = exact.find((s: any) => s.platform_status !== 'suspended');
    if (active) return active;
  }

  // Fallback for schools that have not saved an explicit slug yet
  const allSchools = await base44.asServiceRole.entities.School.list();
  const match = (allSchools || []).find((s: any) => {
    if (s.platform_status === 'suspended') return false;
    return (
      slugify(s.slug) === normalized ||
      slugify(s.username) === normalized ||
      slugify(s.name) === normalized
    );
  });
  return match || null;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const mode = String(body.mode || '').trim().toLowerCase();
    const rawSlug = String(body.schoolSlug || '').trim();
    const vacancyId = String(body.vacancyId || '').trim();
    const todayStr = getTodayLagos();

    // 1. Directory mode — list schools that currently have open careers-page vacancies
    if (mode === 'directory' || !rawSlug) {
      const published = await base44.asServiceRole.entities.Vacancy.filter({
        status: 'published',
      });
      const openVacancies = (published || []).filter((v: any) => isVacancyOpen(v, todayStr));

      const countBySchool: Record<string, number> = {};
      for (const v of openVacancies) {
        if (v.school_id) {
          countBySchool[v.school_id] = (countBySchool[v.school_id] || 0) + 1;
        }
      }

      const schoolIds = Object.keys(countBySchool);
      if (schoolIds.length === 0) {
        return Response.json(
          { schools: [], total_open_vacancies: 0 },
          { status: 200, headers: CACHE_HEADERS }
        );
      }

      const allSchools = await base44.asServiceRole.entities.School.list();
      const schools = (allSchools || [])
        .filter((s: any) => countBySchool[s.id] && s.platform_status !== 'suspended')
        .map((s: any) => ({
          ...sanitizeSchool(s),
          open_vacancies_count: countBySchool[s.id],
        }))
        .sort((a: any, b: any) => b.open_vacancies_count - a.open_vacancies_count || a.name.localeCompare(b.name));

      return Response.json(
        {
          schools,
          total_open_vacancies: openVacancies.length,
        },
        { status: 200, headers: CACHE_HEADERS }
      );
    }

    // 2. Look up the school by slug
    const school = await findSchoolBySlug(base44, rawSlug);
    if (!school) {
      return Response.json(
        { error: 'School careers page not found.', not_found: true },
        { status: 404, headers: CACHE_HEADERS }
      );
    }

    const publicSchool = sanitizeSchool(school);

    // 3. Single vacancy detail mode
    if (vacancyId) {
      const found = await base44.asServiceRole.entities.Vacancy.filter({ id: vacancyId });
      const vacancy = (found || []).find((v: any) => v.school_id === school.id);

      if (!vacancy || vacancy.status === 'draft' || vacancy.show_on_careers_page === false) {
        return Response.json(
          { error: 'Vacancy not found.', not_found: true, school: publicSchool },
          { status: 404, headers: CACHE_HEADERS }
        );
      }

      const open = isVacancyOpen(vacancy, todayStr);
      if (!open) {
        return Response.json(
          {
            school: publicSchool,
            closed: true,
            vacancy: {
              ...sanitizeVacancyCard(vacancy),
              status: 'closed',
            },
          },
          { status: 200, headers: CACHE_HEADERS }
        );
      }

      return Response.json(
        {
          school: publicSchool,
          closed: false,
          vacancy: sanitizeVacancyDetail(vacancy),
        },
        { status: 200, headers: CACHE_HEADERS }
      );
    }

    // 4. School careers listing mode
    const schoolVacancies = await base44.asServiceRole.entities.Vacancy.filter({
      school_id: school.id,
      status: 'published',
    });

    const openVacancies = (schoolVacancies || [])
      .filter((v: any) => isVacancyOpen(v, todayStr))
      .sort((a: any, b: any) => {
        const da = a.created_at || a.created_date || '';
        const db = b.created_at || b.created_date || '';
        return db.localeCompare(da);
      })
      .map(sanitizeVacancyCard);

    return Response.json(
      {
        school: publicSchool,
        vacancies: openVacancies,
      },
      { status: 200, headers: CACHE_HEADERS }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Unable to load careers right now.' },
      { status: 500 }
    );
  }
}
