import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { executeWithAiCredits, toArray } from '../../shared/aiCredits.ts';
import { callAiJson } from '../../shared/geminiClient.ts';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';

function computeLetterGrade(total: number): string {
  if (total >= 70) return 'A';
  if (total >= 60) return 'B';
  if (total >= 50) return 'C';
  if (total >= 45) return 'D';
  if (total >= 40) return 'E';
  return 'F';
}

function sanitizeQuestions(rawQuestions: any[]): any[] {
  if (!Array.isArray(rawQuestions)) return [];
  const cleaned: any[] = [];
  for (let i = 0; i < rawQuestions.length && i < 60; i++) {
    const q = rawQuestions[i] || {};
    const text = String(q.question || '').trim().slice(0, 1200);
    if (!text) continue;
    const opts = q.options && typeof q.options === 'object' ? q.options : {};
    const options = {
      A: String(opts.A || opts.a || '').trim().slice(0, 400),
      B: String(opts.B || opts.b || '').trim().slice(0, 400),
      C: String(opts.C || opts.c || '').trim().slice(0, 400),
      D: String(opts.D || opts.d || '').trim().slice(0, 400),
    };
    const rawCorrect = String(q.correct_option || 'A').trim().toUpperCase().slice(0, 1);
    const correct_option = ['A', 'B', 'C', 'D'].includes(rawCorrect) ? rawCorrect : 'A';
    const marks = Math.max(1, Math.min(20, Number(q.marks) || 1));
    cleaned.push({
      id: String(q.id || `q_${i + 1}_${Date.now().toString(36)}`).slice(0, 64),
      question: text,
      options,
      correct_option,
      explanation: String(q.explanation || '').trim().slice(0, 600),
      marks,
    });
  }
  return cleaned;
}

function stripAnswers(questions: any[]): any[] {
  return (Array.isArray(questions) ? questions : []).map((q) => ({
    id: q.id,
    question: q.question,
    options: q.options || { A: '', B: '', C: '', D: '' },
    marks: Number(q.marks) || 1,
  }));
}

async function resolveStaffContext(svc: any, user: any, requestedSchoolId?: string) {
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
  const appRole = user.app_role || user.data?.app_role;
  const isSchoolAdmin =
    appRole === 'admin' && (user.school_id === schoolId || user.data?.school_id === schoolId);
  const isTeacherAtSchool = !!(teacher && teacher.school_id === schoolId);

  if (!isPlatformAdmin && !isSchoolAdmin && !isTeacherAtSchool) {
    return { ok: false, error: 'Only school administrators and teachers can manage CBT quizzes.' };
  }

  return { ok: true, schoolId, teacher, isSchoolAdmin: isSchoolAdmin || isPlatformAdmin };
}

async function assertParentOrStudentAccess(svc: any, user: any, studentId: string) {
  if (!studentId) return { ok: false, error: 'Student is required.' };
  const student = await svc.entities.Student.get(studentId).catch(() => null);
  if (!student) return { ok: false, error: 'Student not found.' };

  if (user.role === 'admin') return { ok: true, student, role: 'admin' };

  const appRole = user.app_role || user.data?.app_role;
  const userSchoolId = user.school_id || user.data?.school_id;
  if (appRole === 'admin' && userSchoolId === student.school_id) {
    return { ok: true, student, role: 'admin' };
  }

  const linkedIds: string[] = Array.isArray(user.student_ids)
    ? user.student_ids
    : Array.isArray(user.data?.student_ids)
      ? user.data.student_ids
      : [];
  if (linkedIds.includes(studentId)) {
    return { ok: true, student, role: appRole || 'parent' };
  }

  const email = String(user.email || '').trim().toLowerCase();
  const links = toArray(
    await svc.entities.ParentStudentLink.filter({ student_id: studentId }).catch(() => [])
  );
  const approvedLink = links.find(
    (l: any) =>
      l.status === 'approved' &&
      (l.parent_user_id === user.id ||
        (email && String(l.parent_email || '').trim().toLowerCase() === email))
  );
  if (approvedLink) return { ok: true, student, role: 'parent' };

  return { ok: false, error: 'You are not authorized to access this student.' };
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

    // =========================================================================
    // PARENT / STUDENT ACTIONS
    // =========================================================================
    if (action === 'list_for_student') {
      const studentId = String(body.student_id || '').trim();
      const access = await assertParentOrStudentAccess(svc, user, studentId);
      if (!access.ok) return Response.json({ error: access.error }, { status: 403 });
      const { student } = access;

      const [quizzes, submissions] = await Promise.all([
        svc.entities.CbtQuiz.filter({ school_id: student.school_id, class_id: student.class_id }).catch(() => []),
        svc.entities.CbtSubmission.filter({ student_id: student.id }).catch(() => []),
      ]);

      const subByQuiz: Record<string, any> = {};
      for (const s of toArray(submissions)) {
        const prev = subByQuiz[s.quiz_id];
        if (!prev || String(s.submitted_at || '') > String(prev.submitted_at || '')) {
          subByQuiz[s.quiz_id] = s;
        }
      }

      const items = toArray(quizzes)
        .filter((q: any) => q.status === 'published' || (q.status === 'closed' && subByQuiz[q.id]))
        .sort((a: any, b: any) => String(b.created_date || '').localeCompare(String(a.created_date || '')))
        .map((q: any) => {
          const sub = subByQuiz[q.id] || null;
          return {
            id: q.id,
            title: q.title,
            subject: q.subject,
            class_name: q.class_name,
            term: q.term,
            quiz_type: q.quiz_type || 'cbt_test',
            time_limit_minutes: Number(q.time_limit_minutes) || 0,
            due_date: q.due_date || null,
            status: q.status,
            instructions: q.instructions || '',
            question_count: Array.isArray(q.questions) ? q.questions.length : 0,
            total_marks: Number(q.total_marks) || 0,
            allow_retake: q.allow_retake === true,
            show_answers_after: q.show_answers_after !== false,
            teacher_name: q.teacher_name || '',
            submission: sub
              ? {
                  id: sub.id,
                  score: sub.score,
                  total_marks: sub.total_marks,
                  percentage: sub.percentage,
                  correct_count: sub.correct_count,
                  total_questions: sub.total_questions,
                  duration_seconds: sub.duration_seconds,
                  submitted_at: sub.submitted_at,
                }
              : null,
          };
        });

      return Response.json({
        student: {
          id: student.id,
          full_name: student.full_name || `${student.first_name || ''} ${student.last_name || ''}`.trim(),
          class_id: student.class_id,
        },
        quizzes: items,
      });
    }

    if (action === 'get_quiz_for_take') {
      const studentId = String(body.student_id || '').trim();
      const quizId = String(body.quiz_id || '').trim();
      const access = await assertParentOrStudentAccess(svc, user, studentId);
      if (!access.ok) return Response.json({ error: access.error }, { status: 403 });
      const { student } = access;

      const quiz = await svc.entities.CbtQuiz.get(quizId).catch(() => null);
      if (!quiz || quiz.school_id !== student.school_id || quiz.class_id !== student.class_id) {
        return Response.json({ error: 'Quiz not found for this student.' }, { status: 404 });
      }

      const existingSubs = toArray(
        await svc.entities.CbtSubmission.filter({ quiz_id: quiz.id, student_id: student.id }).catch(() => [])
      ).sort((a: any, b: any) => String(b.submitted_at || '').localeCompare(String(a.submitted_at || '')));
      const latestSub = existingSubs[0] || null;

      if (quiz.status !== 'published' && !latestSub) {
        return Response.json({ error: 'This quiz is not currently open.' }, { status: 400 });
      }

      const showReview = !!(latestSub && quiz.show_answers_after !== false);
      const questions = showReview && !body.retake ? quiz.questions : stripAnswers(quiz.questions);

      return Response.json({
        quiz: {
          id: quiz.id,
          title: quiz.title,
          subject: quiz.subject,
          class_name: quiz.class_name,
          quiz_type: quiz.quiz_type || 'cbt_test',
          instructions: quiz.instructions || '',
          time_limit_minutes: Number(quiz.time_limit_minutes) || 0,
          due_date: quiz.due_date || null,
          status: quiz.status,
          total_marks: Number(quiz.total_marks) || 0,
          allow_retake: quiz.allow_retake === true,
          show_answers_after: quiz.show_answers_after !== false,
          questions,
        },
        submission: latestSub,
      });
    }

    if (action === 'submit_quiz') {
      const studentId = String(body.student_id || '').trim();
      const quizId = String(body.quiz_id || '').trim();
      const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
      const durationSeconds = Math.max(0, Math.min(86400, Number(body.duration_seconds) || 0));

      const access = await assertParentOrStudentAccess(svc, user, studentId);
      if (!access.ok) return Response.json({ error: access.error }, { status: 403 });
      const { student, role } = access;

      const quiz = await svc.entities.CbtQuiz.get(quizId).catch(() => null);
      if (!quiz || quiz.school_id !== student.school_id || quiz.class_id !== student.class_id) {
        return Response.json({ error: 'Quiz not found for this student.' }, { status: 404 });
      }
      if (quiz.status !== 'published') {
        return Response.json({ error: 'This quiz is closed and no longer accepting submissions.' }, { status: 400 });
      }

      const existingSubs = toArray(
        await svc.entities.CbtSubmission.filter({ quiz_id: quiz.id, student_id: student.id }).catch(() => [])
      );
      if (existingSubs.length > 0 && quiz.allow_retake !== true) {
        return Response.json({ error: 'This quiz has already been submitted and retakes are disabled.' }, { status: 409 });
      }

      const questions: any[] = Array.isArray(quiz.questions) ? quiz.questions : [];
      let score = 0;
      let totalMarks = 0;
      let correctCount = 0;
      const sanitizedAnswers: Record<string, string> = {};

      const review = questions.map((q, idx) => {
        const key = String(q.id || idx);
        const marks = Number(q.marks) || 1;
        totalMarks += marks;
        const selected = String(answers[key] ?? answers[String(idx)] ?? '').trim().toUpperCase().slice(0, 1);
        if (['A', 'B', 'C', 'D'].includes(selected)) {
          sanitizedAnswers[key] = selected;
        }
        const isCorrect = selected === String(q.correct_option || '').toUpperCase();
        if (isCorrect) {
          score += marks;
          correctCount += 1;
        }
        return {
          id: q.id,
          question: q.question,
          options: q.options,
          marks,
          selected: sanitizedAnswers[key] || '',
          is_correct: isCorrect,
          ...(quiz.show_answers_after !== false
            ? { correct_option: q.correct_option, explanation: q.explanation || '' }
            : {}),
        };
      });

      const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
      const studentName =
        student.full_name || `${student.first_name || ''} ${student.last_name || ''}`.trim() || 'Student';

      const payload = {
        school_id: student.school_id,
        quiz_id: quiz.id,
        student_id: student.id,
        student_name: studentName,
        class_id: student.class_id,
        submitted_by_email: user.email || '',
        submitted_by_role: role,
        answers: sanitizedAnswers,
        score,
        total_marks: totalMarks,
        percentage,
        correct_count: correctCount,
        total_questions: questions.length,
        duration_seconds: durationSeconds,
        submitted_at: new Date().toISOString(),
        synced_to_grade: false,
      };

      const saved =
        existingSubs.length > 0
          ? await svc.entities.CbtSubmission.update(existingSubs[0].id, payload)
          : await svc.entities.CbtSubmission.create(payload);

      return Response.json({
        submission: saved,
        review: quiz.show_answers_after !== false ? review : [],
        show_answers_after: quiz.show_answers_after !== false,
      });
    }

    // =========================================================================
    // STAFF (ADMIN & TEACHER) ACTIONS
    // =========================================================================
    const staffCtx = await resolveStaffContext(svc, user, body.school_id);
    if (!staffCtx.ok) return Response.json({ error: staffCtx.error }, { status: 403 });
    const { schoolId, teacher, isSchoolAdmin } = staffCtx;

    if (user.role !== 'admin') {
      const gateErr = await requireSchoolFeature(
        svc,
        schoolId,
        'aiCbtQuizzes',
        'AI-Powered CBT & Online Homework'
      );
      if (gateErr) return gateErr;
    }

    if (action === 'list_staff') {
      const [quizzes, submissions, classes, subjects, years, gradingConfigs] = await Promise.all([
        svc.entities.CbtQuiz.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.CbtSubmission.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.Class.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.Subject.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.AcademicYear.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.GradingConfig.filter({ school_id: schoolId }).catch(() => []),
      ]);

      const subMap: Record<string, any[]> = {};
      for (const s of toArray(submissions)) {
        if (!subMap[s.quiz_id]) subMap[s.quiz_id] = [];
        subMap[s.quiz_id].push(s);
      }

      const activeYear =
        toArray(years).find((y: any) => y.is_current || y.status === 'active') || toArray(years)[0] || null;
      const gCfg = toArray(gradingConfigs)[0] || {};

      const enriched = toArray(quizzes)
        .sort((a: any, b: any) => String(b.created_date || '').localeCompare(String(a.created_date || '')))
        .map((q: any) => {
          const subs = subMap[q.id] || [];
          const avg =
            subs.length > 0
              ? Math.round(subs.reduce((sum: number, s: any) => sum + (Number(s.percentage) || 0), 0) / subs.length)
              : null;
          return {
            ...q,
            question_count: Array.isArray(q.questions) ? q.questions.length : 0,
            submission_count: subs.length,
            synced_count: subs.filter((s: any) => s.synced_to_grade).length,
            avg_percentage: avg,
          };
        });

      return Response.json({
        quizzes: enriched,
        classes: toArray(classes).filter((c: any) => !c.is_archived),
        subjects: toArray(subjects),
        active_year: activeYear,
        grading_weights: {
          ca1: Number(gCfg.ca1_weight) || 20,
          ca2: Number(gCfg.ca2_weight) || 20,
          exam: Number(gCfg.exam_weight) || 60,
        },
        is_school_admin: isSchoolAdmin,
      });
    }

    if (action === 'generate_ai_questions') {
      const className = String(body.class_name || '').trim().slice(0, 80);
      const subject = String(body.subject || '').trim().slice(0, 100);
      const topic = String(body.topic || '').trim().slice(0, 200);
      const difficulty = String(body.difficulty || 'medium').trim();
      const count = Math.max(3, Math.min(20, Number(body.count) || 10));
      const idempotencyKey = body.idempotency_key ? String(body.idempotency_key).slice(0, 120) : undefined;

      if (!subject || !topic) {
        return Response.json({ error: 'Subject and topic are required to generate questions.' }, { status: 400 });
      }

      const prompt = `You are a Nigerian school examiner creating an auto-graded CBT multiple-choice quiz.
Class: ${className || 'General'}
Subject: ${subject}
Topic: ${topic}
Difficulty: ${difficulty}
Generate exactly ${count} clear, accurate multiple-choice questions (options A, B, C, D) aligned with the Nigerian curriculum (NERDC/WAEC/BECE/Primary standard as appropriate for ${className || 'the class'}).
Each question must have exactly one unambiguous correct_option ("A", "B", "C", or "D") and a short 1-sentence explanation.`;

      const exec = await executeWithAiCredits({
        svc,
        schoolId,
        user,
        teacher,
        featureKey: 'questions_10',
        idempotencyKey,
        promptForEstimate: prompt,
        note: `CBT Quiz AI Questions: ${className} ${subject} — ${topic}`,
        run: async () => {
          const out = await callAiJson(svc, {
            prompt,
            schoolId,
            feature: 'cbt_quiz',
            actorEmail: user?.email,
            response_json_schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                instructions: { type: 'string' },
                questions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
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
              },
              required: ['questions'],
            },
          });
          if (!out.data || !Array.isArray(out.data.questions) || out.data.questions.length === 0) {
            throw new Error('AI could not generate questions. Please try again.');
          }
          return out;
        },
      });

      if (!exec.ok) {
        return Response.json({ error: exec.error, code: exec.code }, { status: exec.status });
      }

      const questions = sanitizeQuestions(exec.result.questions || []);
      return Response.json({
        title: exec.result.title || `${subject}: ${topic}`,
        instructions: exec.result.instructions || 'Answer all questions carefully before submitting.',
        questions,
        credits_charged: exec.credits_charged,
        wallet_available: exec.wallet_available,
      });
    }

    if (action === 'save_quiz') {
      const quizId = String(body.id || '').trim();
      const title = String(body.title || '').trim().slice(0, 180);
      const classId = String(body.class_id || '').trim();
      const subject = String(body.subject || '').trim().slice(0, 100);
      const questions = sanitizeQuestions(body.questions || []);

      if (!title || !classId || !subject) {
        return Response.json({ error: 'Title, class, and subject are required.' }, { status: 400 });
      }
      if (questions.length === 0) {
        return Response.json({ error: 'Add at least 1 question before saving.' }, { status: 400 });
      }

      const cls = await svc.entities.Class.get(classId).catch(() => null);
      if (!cls || cls.school_id !== schoolId) {
        return Response.json({ error: 'Invalid class selected.' }, { status: 400 });
      }

      const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);
      const status = ['draft', 'published', 'closed'].includes(body.status) ? body.status : 'draft';
      const term = ['term_1', 'term_2', 'term_3'].includes(body.term) ? body.term : 'term_1';
      const quizType = ['homework', 'cbt_test', 'practice'].includes(body.quiz_type) ? body.quiz_type : 'cbt_test';
      const caTarget = ['none', 'ca1', 'ca2'].includes(body.ca_target) ? body.ca_target : 'none';

      const payload: any = {
        school_id: schoolId,
        class_id: classId,
        class_name: cls.name || String(body.class_name || ''),
        subject,
        term,
        academic_year_id: String(body.academic_year_id || '').trim(),
        teacher_id: teacher?.id || '',
        teacher_name:
          teacher?.full_name || user.full_name || user.data?.full_name || user.email || 'Teacher',
        created_by_email: user.email || '',
        title,
        instructions: String(body.instructions || '').trim().slice(0, 800),
        quiz_type: quizType,
        time_limit_minutes: Math.max(0, Math.min(180, Number(body.time_limit_minutes) || 0)),
        due_date: String(body.due_date || '').trim().slice(0, 32),
        status,
        show_answers_after: body.show_answers_after !== false,
        allow_retake: body.allow_retake === true,
        ca_target: caTarget,
        total_marks: totalMarks,
        questions,
      };

      let saved: any;
      let wasNewlyPublished = false;

      if (quizId) {
        const existing = await svc.entities.CbtQuiz.get(quizId).catch(() => null);
        if (!existing || existing.school_id !== schoolId) {
          return Response.json({ error: 'Quiz not found.' }, { status: 404 });
        }
        wasNewlyPublished = existing.status !== 'published' && status === 'published';
        saved = await svc.entities.CbtQuiz.update(quizId, payload);
      } else {
        wasNewlyPublished = status === 'published';
        saved = await svc.entities.CbtQuiz.create(payload);
      }

      // Notify linked parents when a quiz is published (best-effort)
      if (wasNewlyPublished) {
        try {
          const classStudents = toArray(
            await svc.entities.Student.filter({ school_id: schoolId, class_id: classId }).catch(() => [])
          ).filter((s: any) => !s.is_archived && s.status !== 'graduated');
          const studentIds = new Set(classStudents.map((s: any) => s.id));
          if (studentIds.size > 0) {
            const links = toArray(
              await svc.entities.ParentStudentLink.filter({ school_id: schoolId, status: 'approved' }).catch(() => [])
            );
            const notifiedEmails = new Set<string>();
            for (const l of links) {
              if (!studentIds.has(l.student_id)) continue;
              const pEmail = String(l.parent_email || '').trim().toLowerCase();
              if (!pEmail || notifiedEmails.has(pEmail)) continue;
              notifiedEmails.add(pEmail);
              await svc.entities.Notification.create({
                school_id: schoolId,
                recipient_email: pEmail,
                recipient_role: 'parent',
                type: 'grade',
                title: `New ${quizType === 'homework' ? 'Online Homework' : 'CBT Test'}: ${subject}`,
                message: `"${title}" has been assigned for ${cls.name}. Open CBT & Homework to take it.`,
                is_read: false,
              }).catch(() => {});
            }
          }
        } catch {
          // Non-fatal
        }
      }

      return Response.json({ quiz: saved });
    }

    if (action === 'update_status') {
      const quizId = String(body.quiz_id || '').trim();
      const status = String(body.status || '').trim();
      if (!['draft', 'published', 'closed'].includes(status)) {
        return Response.json({ error: 'Invalid status.' }, { status: 400 });
      }
      const existing = await svc.entities.CbtQuiz.get(quizId).catch(() => null);
      if (!existing || existing.school_id !== schoolId) {
        return Response.json({ error: 'Quiz not found.' }, { status: 404 });
      }
      const updated = await svc.entities.CbtQuiz.update(quizId, { status });
      return Response.json({ quiz: updated });
    }

    if (action === 'delete_quiz') {
      const quizId = String(body.quiz_id || '').trim();
      const existing = await svc.entities.CbtQuiz.get(quizId).catch(() => null);
      if (!existing || existing.school_id !== schoolId) {
        return Response.json({ error: 'Quiz not found.' }, { status: 404 });
      }
      const subs = toArray(
        await svc.entities.CbtSubmission.filter({ quiz_id: quizId }).catch(() => [])
      );
      for (const s of subs) {
        await svc.entities.CbtSubmission.delete(s.id).catch(() => {});
      }
      await svc.entities.CbtQuiz.delete(quizId);
      return Response.json({ ok: true });
    }

    if (action === 'get_results') {
      const quizId = String(body.quiz_id || '').trim();
      const quiz = await svc.entities.CbtQuiz.get(quizId).catch(() => null);
      if (!quiz || quiz.school_id !== schoolId) {
        return Response.json({ error: 'Quiz not found.' }, { status: 404 });
      }

      const [students, submissions] = await Promise.all([
        svc.entities.Student.filter({ school_id: schoolId, class_id: quiz.class_id }).catch(() => []),
        svc.entities.CbtSubmission.filter({ quiz_id: quiz.id }).catch(() => []),
      ]);

      const activeStudents = toArray(students).filter(
        (s: any) => !s.is_archived && s.status !== 'graduated'
      );
      const subByStudent: Record<string, any> = {};
      for (const s of toArray(submissions)) {
        subByStudent[s.student_id] = s;
      }

      const rows = activeStudents
        .map((st: any) => {
          const sub = subByStudent[st.id] || null;
          return {
            student_id: st.id,
            student_name:
              st.full_name || `${st.first_name || ''} ${st.last_name || ''}`.trim() || 'Student',
            admission_number: st.admission_number || '',
            submission: sub,
          };
        })
        .sort((a: any, b: any) => {
          if (a.submission && !b.submission) return -1;
          if (!a.submission && b.submission) return 1;
          if (a.submission && b.submission) return (b.submission.percentage || 0) - (a.submission.percentage || 0);
          return a.student_name.localeCompare(b.student_name);
        });

      const submittedRows = rows.filter((r: any) => r.submission);
      const avgPct =
        submittedRows.length > 0
          ? Math.round(
              submittedRows.reduce((s: number, r: any) => s + (Number(r.submission.percentage) || 0), 0) /
                submittedRows.length
            )
          : 0;
      const highestPct =
        submittedRows.length > 0
          ? Math.max(...submittedRows.map((r: any) => Number(r.submission.percentage) || 0))
          : 0;

      return Response.json({
        quiz,
        rows,
        summary: {
          total_students: rows.length,
          submitted_count: submittedRows.length,
          pending_count: rows.length - submittedRows.length,
          avg_percentage: avgPct,
          highest_percentage: highestPct,
        },
      });
    }

    if (action === 'sync_to_ca') {
      const quizId = String(body.quiz_id || '').trim();
      const caField = body.ca_field === 'ca2' ? 'ca2' : 'ca1';
      const quiz = await svc.entities.CbtQuiz.get(quizId).catch(() => null);
      if (!quiz || quiz.school_id !== schoolId) {
        return Response.json({ error: 'Quiz not found.' }, { status: 404 });
      }

      const [submissions, gradingConfigs, years, existingGrades] = await Promise.all([
        svc.entities.CbtSubmission.filter({ quiz_id: quiz.id }).catch(() => []),
        svc.entities.GradingConfig.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.AcademicYear.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.GradeEntry.filter({
          school_id: schoolId,
          class_id: quiz.class_id,
          subject: quiz.subject,
          term: quiz.term || 'term_1',
        }).catch(() => []),
      ]);

      const gCfg = toArray(gradingConfigs)[0] || {};
      const maxCaScore =
        caField === 'ca2' ? Number(gCfg.ca2_weight) || 20 : Number(gCfg.ca1_weight) || 20;
      const activeYear =
        quiz.academic_year_id ||
        toArray(years).find((y: any) => y.is_current || y.status === 'active')?.id ||
        '';

      const gradeByStudent: Record<string, any> = {};
      for (const g of toArray(existingGrades)) {
        if (!activeYear || !g.academic_year_id || g.academic_year_id === activeYear) {
          gradeByStudent[g.student_id] = g;
        }
      }

      let synced = 0;
      let skippedLocked = 0;

      for (const sub of toArray(submissions)) {
        const totalM = Number(sub.total_marks) || Number(quiz.total_marks) || 1;
        const scaled = Math.round(((Number(sub.score) || 0) / totalM) * maxCaScore * 10) / 10;
        const existing = gradeByStudent[sub.student_id];

        if (existing?.is_locked) {
          skippedLocked += 1;
          continue;
        }

        const nextCa1 = caField === 'ca1' ? scaled : Number(existing?.ca1) || 0;
        const nextCa2 = caField === 'ca2' ? scaled : Number(existing?.ca2) || 0;
        const nextExam = Number(existing?.exam) || 0;
        const nextTotal = Math.round((nextCa1 + nextCa2 + nextExam) * 10) / 10;
        const nextGrade = computeLetterGrade(nextTotal);

        if (existing) {
          await svc.entities.GradeEntry.update(existing.id, {
            [caField]: scaled,
            total: nextTotal,
            grade: nextGrade,
          });
        } else {
          await svc.entities.GradeEntry.create({
            student_id: sub.student_id,
            class_id: quiz.class_id,
            school_id: schoolId,
            subject: quiz.subject,
            term: quiz.term || 'term_1',
            academic_year_id: activeYear,
            teacher_id: teacher?.id || quiz.teacher_id || '',
            ca1: nextCa1,
            ca2: nextCa2,
            exam: nextExam,
            total: nextTotal,
            grade: nextGrade,
          });
        }

        await svc.entities.CbtSubmission.update(sub.id, {
          synced_to_grade: true,
          synced_ca_field: caField,
          synced_ca_score: scaled,
        });
        synced += 1;
      }

      return Response.json({
        synced,
        skipped_locked: skippedLocked,
        ca_field: caField,
        max_ca_score: maxCaScore,
      });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err: any) {
    return Response.json(
      { error: err?.message || 'Unexpected error in CBT service.' },
      { status: 500 }
    );
  }
}
