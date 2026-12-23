import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  ensureFeaturePricing,
  ensureSchoolWallet,
  executeWithAiCredits,
  getTeacherAllowanceInfo,
  getWalletAvailable,
  toArray,
} from '../../shared/aiCredits.ts';
import { callAiJson } from '../../shared/geminiClient.ts';
import { getSchoolSubscription, getSchoolPlanLimit, isSubActive } from '../../shared/subscriptionGates.ts';

const LAGOS_TZ = 'Africa/Lagos';

function normKey(s: string): string {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// Canonical class normalizer so "SS 2", "SS2", "SSS 2", "Primary 5", "Pry 5",
// and "Basic 5" all share the exact same saved Scheme of Work.
function normClassKey(s: string): string {
  const raw = String(s || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  let m = raw.match(/^(?:sss|ss)(\d)$/);
  if (m) return `ss${m[1]}`;
  m = raw.match(/^(?:jss|js)(\d)$/);
  if (m) return `jss${m[1]}`;
  m = raw.match(/^(?:primary|pry|basic|p)(\d)$/);
  if (m) return `primary${m[1]}`;
  m = raw.match(/^(?:nursery|nur|n)(\d)$/);
  if (m) return `nursery${m[1]}`;
  return normKey(s);
}

function normSubjectKey(s: string): string {
  const k = normKey(s);
  const aliases: Record<string, string> = {
    math: 'mathematics',
    maths: 'mathematics',
    'general-mathematics': 'mathematics',
    eng: 'english-language',
    english: 'english-language',
    'english-studies': 'english-language',
    crk: 'christian-religious-studies',
    crs: 'christian-religious-studies',
    irk: 'islamic-religious-studies',
    irs: 'islamic-religious-studies',
    agric: 'agricultural-science',
    'agric-science': 'agricultural-science',
    econs: 'economics',
    govt: 'government',
    lit: 'literature-in-english',
    'literature': 'literature-in-english',
    'phe': 'physical-and-health-education',
    'civic': 'civic-education',
    'comp': 'computer-studies',
    'ict': 'computer-studies',
  };
  return aliases[k] || k;
}

function topicsCacheKeys(classLevel: string, subjectName: string, term: string): string[] {
  const canonical = `topics|${normClassKey(classLevel)}|${normSubjectKey(subjectName)}|${term}`;
  const legacy = `topics|${normKey(classLevel)}|${normKey(subjectName)}|${term}`;
  return canonical === legacy ? [canonical] : [canonical, legacy];
}

async function findCachedTopics(svc: any, classLevel: string, subjectName: string, term: string) {
  const keys = topicsCacheKeys(classLevel, subjectName, term);
  for (const k of keys) {
    const rows = toArray(await svc.entities.CurriculumTopic.filter({ cache_key: k }).catch(() => []));
    if (rows[0]?.payload?.weeks?.length > 0) return rows[0];
  }
  return null;
}

function termLabel(term: string): string {
  if (term === 'term_2') return 'Second Term';
  if (term === 'term_3') return 'Third Term';
  return 'First Term';
}

function parseLlmJson(raw: any): any {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          return JSON.parse(match[0]);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

async function resolveTeacherContext(svc: any, user: any, requestedSchoolId?: string) {
  const email = String(user.email || '').trim().toLowerCase();
  const userSchoolId = requestedSchoolId || user.school_id || user.data?.school_id || '';

  let teacher: any = null;
  const byUserId = toArray(await svc.entities.Teacher.filter({ user_id: user.id }).catch(() => []));
  teacher = byUserId.find((t: any) => !t.is_archived) || byUserId[0] || null;

  if (!teacher && email) {
    const byEmail = toArray(await svc.entities.Teacher.filter({ email }).catch(() => []));
    teacher = byEmail.find((t: any) => !t.is_archived) || byEmail[0] || null;
  }

  const schoolId = teacher?.school_id || userSchoolId;
  if (!schoolId) return { ok: false, error: 'No school associated with your account.' };

  const isPlatformAdmin = user.role === 'admin';
  const isSchoolAdmin =
    (user.app_role === 'admin' || user.data?.app_role === 'admin') &&
    (user.school_id === schoolId || user.data?.school_id === schoolId);
  const isTeacherAtSchool = teacher && teacher.school_id === schoolId;

  if (!isPlatformAdmin && !isSchoolAdmin && !isTeacherAtSchool) {
    return { ok: false, error: 'You do not have access to this school.' };
  }

  return { ok: true, schoolId, teacher };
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
    const action = String(body.action || '').trim();
    const idempotencyKey = body.idempotency_key ? String(body.idempotency_key).trim().slice(0, 120) : undefined;

    const ctx = await resolveTeacherContext(svc, user, body.school_id);
    if (!ctx.ok) return Response.json({ error: ctx.error }, { status: 403 });
    const { schoolId, teacher } = ctx;

    // ── Wallet, pricing & personal usage summary ────────────────────────────
    if (action === 'usage' || action === 'wallet_summary') {
      const [wallet, pricing] = await Promise.all([
        ensureSchoolWallet(svc, schoolId),
        ensureFeaturePricing(svc),
      ]);
      const allowance = await getTeacherAllowanceInfo(
        svc,
        wallet,
        schoolId,
        teacher?.id || null,
        user.email || ''
      );
      const allTxs = toArray(
        await svc.entities.AiCreditTransaction.filter({ school_id: schoolId }).catch(() => [])
      );
      const myHistory = allTxs
        .filter(
          (t: any) =>
            t.type === 'deduction' &&
            ((teacher?.id && t.teacher_id === teacher.id) ||
              (user.email && String(t.teacher_email || '').toLowerCase() === String(user.email).toLowerCase()))
        )
        .sort((a: any, b: any) => String(b.created_date || '').localeCompare(String(a.created_date || '')))
        .slice(0, 40);

      const pricingMap: Record<string, any> = {};
      for (const p of pricing) pricingMap[p.feature_key] = p;

      return Response.json({
        wallet: {
          status: wallet.status || 'active',
          available_credits: getWalletAvailable(wallet),
          monthly_allowance: Number(wallet.monthly_allowance) || 0,
          used_credits: Number(wallet.used_credits) || 0,
          cycle_end: wallet.cycle_end || null,
        },
        allowance,
        pricing: pricingMap,
        history: myHistory,
        remaining_today: allowance.daily_remaining,
        limit_today: allowance.daily_limit,
      });
    }

    // ── Saved Library CRUD (0 credits — always accessible even at 0 balance) ─
    if (action === 'list_resources') {
      const all = toArray(
        await svc.entities.TeachingResource.filter({ school_id: schoolId }).catch(() => [])
      );
      const email = String(user.email || '').toLowerCase();
      const mine = all
        .filter(
          (r: any) =>
            String(r.teacher_email || '').toLowerCase() === email ||
            (teacher?.id && r.teacher_id === teacher.id) ||
            r.is_shared_with_school === true
        )
        .sort((a: any, b: any) =>
          String(b.created_date || '').localeCompare(String(a.created_date || ''))
        );
      return Response.json({ resources: mine });
    }

    if (action === 'save_resource') {
      const resourceType = String(body.resource_type || '').trim();
      const topic = String(body.topic || '').trim().slice(0, 180);
      const title = String(body.title || topic).trim().slice(0, 180);
      const content = body.content;

      if (!['lesson_note', 'textbook_guide', 'questions'].includes(resourceType)) {
        return Response.json({ error: 'Invalid resource_type' }, { status: 400 });
      }
      if (!topic || !content || typeof content !== 'object') {
        return Response.json({ error: 'Topic and content are required' }, { status: 400 });
      }

      const payload = {
        school_id: schoolId,
        teacher_id: teacher?.id || '',
        teacher_email: user.email || '',
        class_id: String(body.class_id || '').trim(),
        class_name: String(body.class_name || '').trim().slice(0, 80),
        subject_name: String(body.subject_name || '').trim().slice(0, 100),
        term: ['term_1', 'term_2', 'term_3'].includes(body.term) ? body.term : 'term_1',
        week: body.week ? Number(body.week) : undefined,
        resource_type: resourceType,
        topic,
        title,
        content,
        is_shared_with_school: body.is_shared_with_school === true,
      };

      const existingId = String(body.id || '').trim();
      let saved: any;
      if (existingId) {
        const rows = toArray(
          await svc.entities.TeachingResource.filter({ id: existingId, school_id: schoolId }).catch(() => [])
        );
        const existing = rows[0];
        if (!existing) return Response.json({ error: 'Resource not found' }, { status: 404 });
        if (
          String(existing.teacher_email || '').toLowerCase() !== String(user.email || '').toLowerCase() &&
          user.role !== 'admin'
        ) {
          return Response.json({ error: 'You can only edit your own saved resources' }, { status: 403 });
        }
        saved = await svc.entities.TeachingResource.update(existingId, payload);
      } else {
        saved = await svc.entities.TeachingResource.create(payload);
      }

      return Response.json({ success: true, resource: saved });
    }

    if (action === 'delete_resource') {
      const id = String(body.id || '').trim();
      if (!id) return Response.json({ error: 'id is required' }, { status: 400 });
      const rows = toArray(
        await svc.entities.TeachingResource.filter({ id, school_id: schoolId }).catch(() => [])
      );
      const existing = rows[0];
      if (!existing) return Response.json({ error: 'Resource not found' }, { status: 404 });
      if (
        String(existing.teacher_email || '').toLowerCase() !== String(user.email || '').toLowerCase() &&
        user.role !== 'admin'
      ) {
        return Response.json({ error: 'You can only delete your own saved resources' }, { status: 403 });
      }
      await svc.entities.TeachingResource.delete(id);
      return Response.json({ success: true });
    }

    // ── Common inputs for AI generation actions ─────────────────────────────
    const classLevel = String(body.class_level || '').trim().slice(0, 80);
    const subjectName = String(body.subject_name || '').trim().slice(0, 100);
    const term = ['term_1', 'term_2', 'term_3'].includes(body.term) ? body.term : 'term_1';
    const topic = String(body.topic || '').trim().slice(0, 180);

    // ── Ask AI Teacher (1 credit) ───────────────────────────────────────────
    if (action === 'ask_ai') {
      const question = String(body.question || '').trim().slice(0, 800);
      if (!question) return Response.json({ error: 'Enter a question to ask.' }, { status: 400 });

      const prompt = `You are a helpful Nigerian school teaching assistant. Answer this teacher's question clearly, accurately, and concisely.
${classLevel ? `Class context: ${classLevel}` : ''}
${subjectName ? `Subject context: ${subjectName}` : ''}
Question: ${question}`;

      const exec = await executeWithAiCredits({
        svc,
        schoolId,
        user,
        teacher,
        featureKey: 'ask_ai',
        idempotencyKey,
        promptForEstimate: prompt,
        note: `Ask AI: ${question.slice(0, 60)}`,
        run: async () => {
          const out = await callAiJson(svc, {
            prompt,
            schoolId,
            feature: 'ask_ai',
            actorEmail: user?.email,
            response_json_schema: {
              type: 'object',
              properties: {
                answer: { type: 'string' },
                key_points: { type: 'array', items: { type: 'string' } },
                classroom_tip: { type: 'string' },
              },
              required: ['answer'],
            },
          });
          if (!out.data?.answer) throw new Error('Could not generate answer.');
          return out;
        },
      });

      if (!exec.ok) return Response.json({ error: exec.error, code: exec.code }, { status: exec.status });
      return Response.json({
        cached: false,
        data: exec.result,
        credits_charged: exec.credits_charged,
        wallet_available: exec.wallet_available,
        allowance: exec.teacher_allowance,
      });
    }

    // ── Simplify Explanation (1 credit) ─────────────────────────────────────
    if (action === 'simplify_explanation') {
      const sourceText = String(body.text || topic).trim().slice(0, 2000);
      if (!sourceText) return Response.json({ error: 'Enter text or a topic to simplify.' }, { status: 400 });

      const prompt = `Rewrite and simplify the following explanation so that a ${classLevel || 'secondary school'} student in Nigeria can understand it easily. Use short sentences, everyday Nigerian analogies, and bullet points.

Content to simplify:
${sourceText}`;

      const exec = await executeWithAiCredits({
        svc,
        schoolId,
        user,
        teacher,
        featureKey: 'simplify_explanation',
        idempotencyKey,
        promptForEstimate: prompt,
        note: `Simplify: ${topic || sourceText.slice(0, 50)}`,
        run: async () => {
          const out = await callAiJson(svc, {
            prompt,
            schoolId,
            feature: 'simplify_explanation',
            actorEmail: user?.email,
            response_json_schema: {
              type: 'object',
              properties: {
                simple_explanation: { type: 'string' },
                everyday_analogy: { type: 'string' },
                key_takeaways: { type: 'array', items: { type: 'string' } },
              },
              required: ['simple_explanation'],
            },
          });
          if (!out.data?.simple_explanation) throw new Error('Could not simplify explanation.');
          return out;
        },
      });

      if (!exec.ok) return Response.json({ error: exec.error, code: exec.code }, { status: exec.status });
      return Response.json({
        cached: false,
        data: exec.result,
        credits_charged: exec.credits_charged,
        wallet_available: exec.wallet_available,
        allowance: exec.teacher_allowance,
      });
    }

    if (!classLevel || !subjectName) {
      return Response.json({ error: 'Class level and subject are required.' }, { status: 400 });
    }

    // ── List all saved Schemes of Work (0 credits) ─────────────────────────
    if (action === 'list_saved_topics') {
      const rows = toArray(
        await svc.entities.CurriculumTopic.filter({ entry_type: 'topics' }).catch(() => [])
      );
      const saved = rows
        .filter((r: any) => r?.payload?.weeks?.length > 0)
        .map((r: any) => ({
          id: r.id,
          cache_key: r.cache_key,
          class_level: r.class_level || r.payload?.class_level || '',
          subject_name: r.subject_name || r.payload?.subject || '',
          term: r.term || 'term_1',
          week_count: r.payload.weeks.length,
        }))
        .sort((a: any, b: any) =>
          `${a.class_level} ${a.subject_name} ${a.term}`.localeCompare(
            `${b.class_level} ${b.subject_name} ${b.term}`
          )
        );
      return Response.json({ saved });
    }

    // ── Instant auto-check if Scheme of Work is already saved (0 credits) ──
    if (action === 'check_topics_cache') {
      const classLevelArg = String(body.class_level || '').trim();
      const subjectArg = String(body.subject_name || '').trim();
      const termArg = ['term_1', 'term_2', 'term_3'].includes(body.term) ? body.term : 'term_1';
      if (!classLevelArg || !subjectArg) {
        return Response.json({ cached: false, data: null });
      }
      const hit = await findCachedTopics(svc, classLevelArg, subjectArg, termArg);
      if (hit?.payload) {
        return Response.json({ cached: true, data: hit.payload });
      }
      return Response.json({ cached: false, data: null });
    }

    // ── 1. Scheme of Work / Find Topics (15 credits; cached = 0 credits!) ───
    if (action === 'list_topics') {
      const cacheKey = topicsCacheKeys(classLevel, subjectName, term)[0];
      if (!body.refresh) {
        const hit = await findCachedTopics(svc, classLevel, subjectName, term);
        if (hit?.payload) {
          const wallet = await ensureSchoolWallet(svc, schoolId);
          const allowance = await getTeacherAllowanceInfo(svc, wallet, schoolId, teacher?.id || null, user.email || '');
          return Response.json({
            cached: true,
            credits_charged: 0,
            data: hit.payload,
            wallet_available: getWalletAvailable(wallet),
            allowance,
          });
        }
      }

      const prompt = `You are a Nigerian curriculum specialist familiar with NERDC, BECE, WAEC, and NECO syllabuses.
Generate a realistic, accurate 12-week Scheme of Work (topics list) for:
- Class Level: ${classLevel}
- Subject: ${subjectName}
- Term: ${termLabel(term)}

Requirements:
- Order topics logically from Week 1 to Week 12.
- Include brief subtopics (2–4 concise items) and 1–2 learning outcomes per week.
- Use Nigerian educational standards and age-appropriate progression (Weeks 11–12 can be Revision & Examination).`;

      const exec = await executeWithAiCredits({
        svc,
        schoolId,
        user,
        teacher,
        featureKey: 'scheme_of_work',
        idempotencyKey,
        promptForEstimate: prompt,
        note: `Scheme of Work: ${classLevel} ${subjectName} (${termLabel(term)})`,
        run: async () => {
          const out = await callAiJson(svc, {
            prompt,
            schoolId,
            feature: 'scheme_of_work',
            actorEmail: user?.email,
            response_json_schema: {
              type: 'object',
              properties: {
                class_level: { type: 'string' },
                subject: { type: 'string' },
                term: { type: 'string' },
                curriculum_note: { type: 'string' },
                weeks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      week: { type: 'number' },
                      topic: { type: 'string' },
                      subtopics: { type: 'array', items: { type: 'string' } },
                      learning_objectives: { type: 'array', items: { type: 'string' } },
                    },
                    required: ['week', 'topic', 'subtopics'],
                  },
                },
              },
              required: ['weeks'],
            },
          });
          if (!out.data || !Array.isArray(out.data.weeks) || out.data.weeks.length === 0) {
            throw new Error('Could not generate curriculum topics. Please try again.');
          }
          return out;
        },
      });

      if (!exec.ok) return Response.json({ error: exec.error, code: exec.code }, { status: exec.status });

      // Cache globally so future schools/teachers pay 0 credits
      const existingCache = toArray(
        await svc.entities.CurriculumTopic.filter({ cache_key: cacheKey }).catch(() => [])
      );
      if (existingCache[0]) {
        await svc.entities.CurriculumTopic.update(existingCache[0].id, { payload: exec.result }).catch(() => {});
      } else {
        await svc.entities.CurriculumTopic.create({
          cache_key: cacheKey,
          entry_type: 'topics',
          class_level: classLevel,
          subject_name: subjectName,
          term,
          payload: exec.result,
        }).catch(() => {});
      }

      return Response.json({
        cached: false,
        credits_charged: exec.credits_charged,
        data: exec.result,
        wallet_available: exec.wallet_available,
        allowance: exec.teacher_allowance,
      });
    }

    if (!topic) {
      return Response.json({ error: 'Topic is required.' }, { status: 400 });
    }

    // ── 2. Textbook Chapter (20 credits) or Explain Topic (2 credits) ───────
    if (action === 'explain_topic' || action === 'textbook_chapter') {
      const mode = action === 'textbook_chapter' ? 'textbook_chapter' : 'explain_topic';
      const cacheKey = `${mode === 'textbook_chapter' ? 'textbook' : 'explain'}|${normKey(classLevel)}|${normKey(subjectName)}|${normKey(topic)}`;

      if (!body.refresh) {
        const cachedRows = toArray(
          await svc.entities.CurriculumTopic.filter({ cache_key: cacheKey }).catch(() => [])
        );
        if (cachedRows[0]?.payload) {
          const wallet = await ensureSchoolWallet(svc, schoolId);
          const allowance = await getTeacherAllowanceInfo(svc, wallet, schoolId, teacher?.id || null, user.email || '');
          return Response.json({
            cached: true,
            credits_charged: 0,
            data: cachedRows[0].payload,
            wallet_available: getWalletAvailable(wallet),
            allowance,
          });
        }
      }

      const depthNote =
        mode === 'textbook_chapter'
          ? 'Write a full, comprehensive textbook-quality chapter (4–6 detailed sections, multiple worked examples, board diagram guide, exam pitfalls, chapter summary, and 4–5 practice checks with answers).'
          : 'Write a clear, concise topic explanation (2–3 focused sections, key terms, 1 worked example, summary, and 2 quick checks).';

      const prompt = `${depthNote}
For a Nigerian ${classLevel} ${subjectName} class (aligned with NERDC / BECE / WAEC / NECO standards).
Topic: ${topic}`;

      const exec = await executeWithAiCredits({
        svc,
        schoolId,
        user,
        teacher,
        featureKey: mode,
        idempotencyKey,
        promptForEstimate: prompt,
        note: `${mode === 'textbook_chapter' ? 'Textbook Chapter' : 'Explain Topic'}: ${topic}`,
        run: async () => {
          const out = await callAiJson(svc, {
            prompt,
            schoolId,
            feature: mode,
            actorEmail: user?.email,
            response_json_schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                overview: { type: 'string' },
                key_terms: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      term: { type: 'string' },
                      definition: { type: 'string' },
                    },
                    required: ['term', 'definition'],
                  },
                },
                sections: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      heading: { type: 'string' },
                      explanation: { type: 'string' },
                      key_points: { type: 'array', items: { type: 'string' } },
                    },
                    required: ['heading', 'explanation'],
                  },
                },
                worked_examples: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      problem: { type: 'string' },
                      steps: { type: 'array', items: { type: 'string' } },
                      answer: { type: 'string' },
                    },
                    required: ['title', 'problem', 'answer'],
                  },
                },
                board_diagram_guide: { type: 'string' },
                exam_pitfalls: { type: 'array', items: { type: 'string' } },
                summary: { type: 'array', items: { type: 'string' } },
                practice_checks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      question: { type: 'string' },
                      answer: { type: 'string' },
                    },
                    required: ['question', 'answer'],
                  },
                },
              },
              required: ['title', 'overview', 'sections', 'summary'],
            },
          });
          if (!out.data || !Array.isArray(out.data.sections)) {
            throw new Error('Could not generate textbook explanation. Please try again.');
          }
          return out;
        },
      });

      if (!exec.ok) return Response.json({ error: exec.error, code: exec.code }, { status: exec.status });

      const existingCache = toArray(
        await svc.entities.CurriculumTopic.filter({ cache_key: cacheKey }).catch(() => [])
      );
      if (existingCache[0]) {
        await svc.entities.CurriculumTopic.update(existingCache[0].id, { payload: exec.result }).catch(() => {});
      } else {
        await svc.entities.CurriculumTopic.create({
          cache_key: cacheKey,
          entry_type: 'textbook',
          class_level: classLevel,
          subject_name: subjectName,
          topic,
          payload: exec.result,
        }).catch(() => {});
      }

      return Response.json({
        cached: false,
        credits_charged: exec.credits_charged,
        data: exec.result,
        wallet_available: exec.wallet_available,
        allowance: exec.teacher_allowance,
      });
    }

    // ── 3. Lesson Note (5 credits; cached standard note = 0 credits!) ───────
    if (action === 'generate_lesson_note') {
      const subtopic = String(body.subtopic || '').trim().slice(0, 180);
      const week = Number(body.week) || 1;
      const duration = String(body.duration || '40 minutes').trim().slice(0, 40);
      const notesFocus = String(body.notes_focus || '').trim().slice(0, 400);

      const prompt = `Prepare a complete, ready-to-teach Nigerian school Lesson Note strictly following the standard Nigerian classroom format.

Details:
- Class: ${classLevel}
- Subject: ${subjectName}
- Term: ${termLabel(term)}
- Week: ${week}
- Topic: ${topic}
${subtopic ? `- Sub-topic: ${subtopic}` : ''}
- Duration: ${duration}
${notesFocus ? `- Teacher's extra instructions: ${notesFocus}` : ''}

Include behavioral objectives, instructional materials, previous knowledge, introduction, presentation steps I–IV, detailed chalkboard note, evaluation questions, conclusion, assignment, and reference suggestion.`;

      const exec = await executeWithAiCredits({
        svc,
        schoolId,
        user,
        teacher,
        featureKey: 'lesson_note',
        idempotencyKey,
        promptForEstimate: prompt,
        note: `Lesson Note: ${classLevel} ${subjectName} — ${topic}`,
        run: async () => {
          const out = await callAiJson(svc, {
            prompt,
            schoolId,
            feature: 'lesson_note',
            actorEmail: user?.email,
            response_json_schema: {
              type: 'object',
              properties: {
                topic: { type: 'string' },
                subtopic: { type: 'string' },
                week: { type: 'number' },
                duration: { type: 'string' },
                behavioral_objectives: { type: 'array', items: { type: 'string' } },
                instructional_materials: { type: 'array', items: { type: 'string' } },
                previous_knowledge: { type: 'string' },
                introduction: { type: 'string' },
                presentation_steps: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      step: { type: 'string' },
                      timing: { type: 'string' },
                      teacher_activity: { type: 'string' },
                      student_activity: { type: 'string' },
                    },
                    required: ['step', 'teacher_activity', 'student_activity'],
                  },
                },
                board_note: { type: 'string' },
                evaluation_questions: { type: 'array', items: { type: 'string' } },
                conclusion: { type: 'string' },
                assignment: { type: 'string' },
                reference_note: { type: 'string' },
              },
              required: [
                'topic',
                'behavioral_objectives',
                'presentation_steps',
                'board_note',
                'evaluation_questions',
                'assignment',
              ],
            },
          });
          if (!out.data || !out.data.board_note) {
            throw new Error('Could not generate lesson note. Please try again.');
          }
          return out;
        },
      });

      if (!exec.ok) return Response.json({ error: exec.error, code: exec.code }, { status: exec.status });
      return Response.json({
        cached: false,
        credits_charged: exec.credits_charged,
        data: exec.result,
        wallet_available: exec.wallet_available,
        allowance: exec.teacher_allowance,
      });
    }

    // ── 4. Question Generator (10q = 3 credits, 50q = 12 credits batched 2×25)
    if (action === 'generate_questions') {
      const sub = await getSchoolSubscription(svc, schoolId);
      const maxQ = sub && isSubActive(sub) ? (getSchoolPlanLimit(sub, 'aiQuestionsMax') ?? 50) : 10;
      const questionType = String(body.question_type || 'mixed').trim();
      const requestedRaw = Math.max(Number(body.count) || 10, 3);
      if (requestedRaw > maxQ) {
        return Response.json(
          {
            error: `Your current plan supports up to ${maxQ} AI-generated questions per set. Upgrade to Pro or Max to generate up to 50 questions at once.`,
            code: 'feature_locked',
            limit_key: 'aiQuestionsMax',
            limit: maxQ,
            required_plan: 'pro',
          },
          { status: 403 }
        );
      }
      const requestedCount = Math.min(requestedRaw, 50);
      const isLargeSet = requestedCount > 20;
      const featureKey = isLargeSet ? 'questions_50' : 'questions_10';
      const difficulty = String(body.difficulty || 'medium').trim();
      const examStyle = String(body.exam_style || 'class_test').trim();
      const extraFocus = String(body.extra_focus || '').trim().slice(0, 400);

      const styleLabel =
        examStyle === 'waec_neco'
          ? 'WAEC / NECO Senior Secondary examination standard'
          : examStyle === 'bece'
          ? 'BECE Junior Secondary examination standard'
          : 'Nigerian school classwork / continuous assessment test';

      const buildBatchPrompt = (batchCount: number, batchNum: number, totalBatches: number) => {
        const typeInst =
          questionType === 'mcq'
            ? `Generate exactly ${batchCount} multiple-choice objective questions (A–D, correct_option, brief explanation). Leave fill_in_blank and theory empty.`
            : questionType === 'theory'
            ? `Generate exactly ${batchCount} theory/essay questions (marks, model_answer, marking_points). Leave objective and fill_in_blank empty.`
            : questionType === 'fill_blank'
            ? `Generate exactly ${batchCount} fill-in-the-blank questions (blank "______", exact answer). Leave objective and theory empty.`
            : `Generate a balanced mix totaling ${batchCount} questions across objective MCQs (A–D), fill-in-the-blank, and theory questions.`;
        return `You are a Nigerian examiner setting ${styleLabel} questions for ${classLevel} ${subjectName} on "${topic}". Difficulty: ${difficulty}.
${totalBatches > 1 ? `This is batch ${batchNum} of ${totalBatches}; create completely distinct questions from earlier batches.` : ''}
${extraFocus ? `Focus: ${extraFocus}` : ''}
${typeInst}`;
      };

      const schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          instructions: { type: 'string' },
          total_marks: { type: 'number' },
          objective: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: {
                  type: 'object',
                  properties: { A: { type: 'string' }, B: { type: 'string' }, C: { type: 'string' }, D: { type: 'string' } },
                  required: ['A', 'B', 'C', 'D'],
                },
                correct_option: { type: 'string' },
                explanation: { type: 'string' },
              },
              required: ['question', 'options', 'correct_option'],
            },
          },
          fill_in_blank: {
            type: 'array',
            items: {
              type: 'object',
              properties: { question: { type: 'string' }, answer: { type: 'string' } },
              required: ['question', 'answer'],
            },
          },
          theory: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                marks: { type: 'number' },
                model_answer: { type: 'string' },
                marking_points: { type: 'array', items: { type: 'string' } },
              },
              required: ['question', 'model_answer'],
            },
          },
        },
        required: ['title'],
      };

      const batchSizes = requestedCount > 25 ? [Math.ceil(requestedCount / 2), Math.floor(requestedCount / 2)] : [requestedCount];

      const exec = await executeWithAiCredits({
        svc,
        schoolId,
        user,
        teacher,
        featureKey,
        idempotencyKey,
        promptForEstimate: buildBatchPrompt(requestedCount, 1, batchSizes.length),
        note: `Questions (${requestedCount}): ${classLevel} ${subjectName} — ${topic}`,
        run: async () => {
          const merged: any = {
            title: `${classLevel} ${subjectName}: ${topic}`,
            instructions: 'Answer all questions clearly.',
            total_marks: requestedCount,
            objective: [],
            fill_in_blank: [],
            theory: [],
          };
          let totalIn = 0;
          let totalOut = 0;
          let totalCost = 0;
          let usedModel = 'gemini-3.5-flash-lite';
          let exact = true;

          for (let idx = 0; idx < batchSizes.length; idx++) {
            const out = await callAiJson(svc, {
              prompt: buildBatchPrompt(batchSizes[idx], idx + 1, batchSizes.length),
              schoolId,
              feature: 'generate_questions',
              actorEmail: user?.email,
              response_json_schema: schema,
            });
            const parsed = out.data;
            if (!parsed) throw new Error('Could not generate questions. Please try again.');
            totalIn += out.usage.input_tokens;
            totalOut += out.usage.output_tokens;
            totalCost += out.usage.provider_cost_usd;
            usedModel = out.usage.model;
            exact = exact && out.usage.exact;
            if (idx === 0) {
              merged.title = parsed.title || merged.title;
              merged.instructions = parsed.instructions || merged.instructions;
            }
            if (Array.isArray(parsed.objective)) merged.objective.push(...parsed.objective);
            if (Array.isArray(parsed.fill_in_blank)) merged.fill_in_blank.push(...parsed.fill_in_blank);
            if (Array.isArray(parsed.theory)) merged.theory.push(...parsed.theory);
          }
          return {
            data: merged,
            usage: {
              model: usedModel,
              input_tokens: totalIn,
              output_tokens: totalOut,
              provider_cost_usd: Number(totalCost.toFixed(6)),
              exact,
            },
          };
        },
      });

      if (!exec.ok) return Response.json({ error: exec.error, code: exec.code }, { status: exec.status });
      return Response.json({
        cached: false,
        credits_charged: exec.credits_charged,
        data: exec.result,
        wallet_available: exec.wallet_available,
        allowance: exec.teacher_allowance,
      });
    }

    return Response.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'AI Assistant encountered an error. Please try again.' },
      { status: 500 }
    );
  }
}
