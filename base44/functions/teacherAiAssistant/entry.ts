import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const DAILY_GENERATION_LIMIT = 30;
const LAGOS_TZ = 'Africa/Lagos';

function toArray(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}

function normKey(s: string): string {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function todayLagos(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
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

  // Verify membership: must be teacher at this school, school admin, or platform admin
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

async function getDailyUsage(svc: any, schoolId: string, userEmail: string): Promise<number> {
  const today = todayLagos();
  const logs = toArray(
    await svc.entities.AuditLog.filter({
      school_id: schoolId,
      actor_email: userEmail,
      action: 'TEACHER_AI_GENERATE',
    }).catch(() => [])
  );
  return logs.filter((l: any) => {
    const d = String(l.created_date || l.details || '');
    return d.startsWith(today) || d.includes(`"date":"${today}"`);
  }).length;
}

async function recordGeneration(svc: any, schoolId: string, user: any, teacher: any, meta: Record<string, any>) {
  await svc.entities.AuditLog.create({
    school_id: schoolId,
    actor_id: user.id,
    actor_name: teacher?.full_name || user.full_name || user.email,
    actor_email: user.email || '',
    action: 'TEACHER_AI_GENERATE',
    target_type: 'TeachingResource',
    details: JSON.stringify({ date: todayLagos(), ...meta }),
  }).catch(() => {});
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();

    const ctx = await resolveTeacherContext(svc, user, body.school_id);
    if (!ctx.ok) return Response.json({ error: ctx.error }, { status: 403 });
    const { schoolId, teacher } = ctx;

    // ── Quota status ────────────────────────────────────────────────────────
    if (action === 'usage') {
      const used = await getDailyUsage(svc, schoolId, user.email || '');
      return Response.json({
        used_today: used,
        limit_today: DAILY_GENERATION_LIMIT,
        remaining_today: Math.max(0, DAILY_GENERATION_LIMIT - used),
      });
    }

    // ── Library CRUD (TeachingResource) ─────────────────────────────────────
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

    if (!classLevel || !subjectName) {
      return Response.json({ error: 'Class level and subject are required.' }, { status: 400 });
    }

    // Helper to check daily quota only on non-cached generations
    const ensureQuota = async () => {
      const used = await getDailyUsage(svc, schoolId, user.email || '');
      if (used >= DAILY_GENERATION_LIMIT) {
        return {
          ok: false,
          used,
          response: Response.json(
            {
              error: `You have reached today's limit of ${DAILY_GENERATION_LIMIT} AI generations. Cached topics and your saved library remain available.`,
              remaining_today: 0,
            },
            { status: 429 }
          ),
        };
      }
      return { ok: true, used };
    };

    // ── 1. Find Topics (NERDC / WAEC Scheme of Work) — Cached globally ──────
    if (action === 'list_topics') {
      const cacheKey = `topics|${normKey(classLevel)}|${normKey(subjectName)}|${term}`;
      if (!body.refresh) {
        const cachedRows = toArray(
          await svc.entities.CurriculumTopic.filter({ cache_key: cacheKey }).catch(() => [])
        );
        if (cachedRows[0]?.payload) {
          const used = await getDailyUsage(svc, schoolId, user.email || '');
          return Response.json({
            cached: true,
            data: cachedRows[0].payload,
            remaining_today: Math.max(0, DAILY_GENERATION_LIMIT - used),
          });
        }
      }

      const q = await ensureQuota();
      if (!q.ok) return q.response;

      const prompt = `You are a Nigerian curriculum specialist familiar with NERDC, BECE, WAEC, and NECO syllabuses.
Generate a realistic, accurate 12-week Scheme of Work (topics list) for:
- Class Level: ${classLevel}
- Subject: ${subjectName}
- Term: ${termLabel(term)}

Requirements:
- Order topics logically from Week 1 to Week 12.
- Include brief subtopics (2–4 concise items) and 1–2 learning outcomes per week.
- Use Nigerian educational standards and age-appropriate progression (Weeks 11–12 can be Revision & Examination).`;

      const raw = await svc.integrations.Core.InvokeLLM({
        prompt,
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

      const parsed = parseLlmJson(raw);
      if (!parsed || !Array.isArray(parsed.weeks) || parsed.weeks.length === 0) {
        return Response.json({ error: 'Could not generate curriculum topics. Please try again.' }, { status: 502 });
      }

      // Cache globally for all schools/teachers
      const existingCache = toArray(
        await svc.entities.CurriculumTopic.filter({ cache_key: cacheKey }).catch(() => [])
      );
      if (existingCache[0]) {
        await svc.entities.CurriculumTopic.update(existingCache[0].id, { payload: parsed }).catch(() => {});
      } else {
        await svc.entities.CurriculumTopic.create({
          cache_key: cacheKey,
          entry_type: 'topics',
          class_level: classLevel,
          subject_name: subjectName,
          term,
          payload: parsed,
        }).catch(() => {});
      }

      await recordGeneration(svc, schoolId, user, teacher, {
        type: 'list_topics',
        class_level: classLevel,
        subject_name: subjectName,
        term,
      });

      return Response.json({
        cached: false,
        data: parsed,
        remaining_today: Math.max(0, DAILY_GENERATION_LIMIT - (q.used + 1)),
      });
    }

    if (!topic) {
      return Response.json({ error: 'Topic is required.' }, { status: 400 });
    }

    // ── 2. Textbook Guide (Detailed chapter explanation) — Cached globally ──
    if (action === 'explain_topic') {
      const cacheKey = `textbook|${normKey(classLevel)}|${normKey(subjectName)}|${normKey(topic)}`;
      if (!body.refresh) {
        const cachedRows = toArray(
          await svc.entities.CurriculumTopic.filter({ cache_key: cacheKey }).catch(() => [])
        );
        if (cachedRows[0]?.payload) {
          const used = await getDailyUsage(svc, schoolId, user.email || '');
          return Response.json({
            cached: true,
            data: cachedRows[0].payload,
            remaining_today: Math.max(0, DAILY_GENERATION_LIMIT - used),
          });
        }
      }

      const q = await ensureQuota();
      if (!q.ok) return q.response;

      const prompt = `Write a comprehensive, textbook-quality chapter explaining the topic below for a Nigerian ${classLevel} ${subjectName} class (aligned with NERDC / BECE / WAEC / NECO standards).

Topic: ${topic}
Class Level: ${classLevel}
Subject: ${subjectName}

Write clearly as a published school textbook would:
- Start with an engaging overview explaining why this topic matters (using relatable Nigerian examples where natural).
- List key terms with crisp definitions.
- Break the explanation into 3–6 logical textbook sections with thorough, easy-to-follow paragraphs and bullet points.
- Include step-by-step worked examples (with clear solutions) where relevant, or real-world Nigerian case studies/illustrations for arts/commercial/social subjects.
- Include a "Diagram / Board Illustration Guide" describing a simple diagram or table the teacher can draw on the chalkboard/whiteboard.
- List common student misconceptions or WAEC/NECO/BECE exam pitfalls.
- Finish with a short chapter summary and 3–5 quick self-check questions (with brief answers).`;

      const raw = await svc.integrations.Core.InvokeLLM({
        prompt,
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

      const parsed = parseLlmJson(raw);
      if (!parsed || !Array.isArray(parsed.sections)) {
        return Response.json({ error: 'Could not generate textbook guide. Please try again.' }, { status: 502 });
      }

      const existingCache = toArray(
        await svc.entities.CurriculumTopic.filter({ cache_key: cacheKey }).catch(() => [])
      );
      if (existingCache[0]) {
        await svc.entities.CurriculumTopic.update(existingCache[0].id, { payload: parsed }).catch(() => {});
      } else {
        await svc.entities.CurriculumTopic.create({
          cache_key: cacheKey,
          entry_type: 'textbook',
          class_level: classLevel,
          subject_name: subjectName,
          topic,
          payload: parsed,
        }).catch(() => {});
      }

      await recordGeneration(svc, schoolId, user, teacher, {
        type: 'explain_topic',
        class_level: classLevel,
        subject_name: subjectName,
        topic,
      });

      return Response.json({
        cached: false,
        data: parsed,
        remaining_today: Math.max(0, DAILY_GENERATION_LIMIT - (q.used + 1)),
      });
    }

    // ── 3. Lesson Note (Standard Nigerian school format) ────────────────────
    if (action === 'generate_lesson_note') {
      const q = await ensureQuota();
      if (!q.ok) return q.response;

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

Include:
1. Behavioral / Learning Objectives (measurable, Bloom's taxonomy verbs: state, explain, calculate, list, differentiate, etc.)
2. Instructional Materials / Teaching Aids (practical for Nigerian classrooms)
3. Previous Knowledge / Entry Behaviour
4. Introduction / Set Induction
5. Presentation Steps I, II, III, IV — each with clear timing, Teacher's Activities, and Students' Activities
6. Detailed Content / Chalkboard Note (actual textbook-grade note students can copy into their notebooks!)
7. Evaluation Questions (4–5 questions checking objectives)
8. Conclusion
9. Assignment / Take-home work
10. Reference Textbook Suggestion (generic curriculum-aligned reference description, no fabricated ISBNs)`;

      const raw = await svc.integrations.Core.InvokeLLM({
        prompt,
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

      const parsed = parseLlmJson(raw);
      if (!parsed || !parsed.board_note) {
        return Response.json({ error: 'Could not generate lesson note. Please try again.' }, { status: 502 });
      }

      await recordGeneration(svc, schoolId, user, teacher, {
        type: 'generate_lesson_note',
        class_level: classLevel,
        subject_name: subjectName,
        topic,
      });

      return Response.json({
        cached: false,
        data: parsed,
        remaining_today: Math.max(0, DAILY_GENERATION_LIMIT - (q.used + 1)),
      });
    }

    // ── 4. Question Generator (MCQ, Fill-in-blank, Theory + Marking Scheme) ─
    if (action === 'generate_questions') {
      const q = await ensureQuota();
      if (!q.ok) return q.response;

      const questionType = String(body.question_type || 'mixed').trim(); // mcq | theory | fill_blank | mixed
      const count = Math.min(Math.max(Number(body.count) || 10, 3), 25);
      const difficulty = String(body.difficulty || 'medium').trim(); // easy | medium | hard
      const examStyle = String(body.exam_style || 'class_test').trim(); // class_test | bece | waec_neco
      const extraFocus = String(body.extra_focus || '').trim().slice(0, 400);

      const typeInstruction =
        questionType === 'mcq'
          ? `Generate exactly ${count} multiple-choice objective questions (each with options A, B, C, D, correct_option letter, and brief explanation). Leave fill_in_blank and theory empty arrays.`
          : questionType === 'theory'
          ? `Generate exactly ${count} structured theory/essay questions (each with suggested marks, model_answer, and marking_points array). Leave objective and fill_in_blank empty arrays.`
          : questionType === 'fill_blank'
          ? `Generate exactly ${count} fill-in-the-blank questions (each with a blank like "______", exact answer, and optional hint). Leave objective and theory empty arrays.`
          : `Generate a balanced mix totaling roughly ${count} questions across objective MCQs (options A–D), fill-in-the-blank, and theory/essay questions with marking points.`;

      const styleLabel =
        examStyle === 'waec_neco'
          ? 'WAEC / NECO Senior Secondary examination standard'
          : examStyle === 'bece'
          ? 'BECE Junior Secondary examination standard'
          : 'Nigerian school classwork / continuous assessment test';

      const prompt = `You are an experienced Nigerian examiner setting questions for:
- Class: ${classLevel}
- Subject: ${subjectName}
- Topic: ${topic}
- Difficulty: ${difficulty}
- Style: ${styleLabel}
${extraFocus ? `- Special focus: ${extraFocus}` : ''}

${typeInstruction}

Ensure every question is unambiguous, factually accurate, free of duplicate answers, and appropriate for ${classLevel} students in Nigeria.`;

      const raw = await svc.integrations.Core.InvokeLLM({
        prompt,
        response_json_schema: {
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
                  number: { type: 'number' },
                  question: { type: 'string' },
                  options: {
                    type: 'object',
                    properties: {
                      A: { type: 'string' },
                      B: { type: 'string' },
                      C: { type: 'string' },
                      D: { type: 'string' },
                    },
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
                properties: {
                  number: { type: 'number' },
                  question: { type: 'string' },
                  answer: { type: 'string' },
                },
                required: ['question', 'answer'],
              },
            },
            theory: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  number: { type: 'number' },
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
        },
      });

      const parsed = parseLlmJson(raw);
      if (!parsed) {
        return Response.json({ error: 'Could not generate questions. Please try again.' }, { status: 502 });
      }

      await recordGeneration(svc, schoolId, user, teacher, {
        type: 'generate_questions',
        class_level: classLevel,
        subject_name: subjectName,
        topic,
        count,
      });

      return Response.json({
        cached: false,
        data: parsed,
        remaining_today: Math.max(0, DAILY_GENERATION_LIMIT - (q.used + 1)),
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
