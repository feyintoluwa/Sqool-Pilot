import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Saves attendance for one class on one date.
//
// The client sends only { class_id, date, records: [{ student_id, status }] }.
// Everything else — school, students, term, attribution and timing — is rebuilt
// from server state so a teacher cannot forge another school's or class's ledger.

const VALID_STATUSES = ['present', 'absent', 'late', 'excused'];
const LAGOS_TZ = 'Africa/Lagos';

const termValueFromName = (name: string) => {
  const n = (name || '').toLowerCase();
  if (n.includes('1') || n.includes('first')) return 'term_1';
  if (n.includes('2') || n.includes('second')) return 'term_2';
  if (n.includes('3') || n.includes('third')) return 'term_3';
  return 'term_1';
};

// Mirrors the client's active-term resolution: explicit active term, then the
// term whose date range contains today, then the first term.
const resolveActiveTerm = (year: any, today: string) => {
  const terms = year?.terms || [];
  if (!terms.length) return 'term_1';
  const active = terms.find((t: any) => t.is_active);
  if (active) return termValueFromName(active.name);
  const current = terms.find((t: any) => t.start_date && t.end_date && today >= t.start_date && today <= t.end_date);
  if (current) return termValueFromName(current.name);
  return termValueFromName(terms[0]?.name);
};

const lagosNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { school_id, class_id, date, records } = body || {};

    if (!school_id || !class_id || !date || !Array.isArray(records) || records.length === 0) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return Response.json({ error: 'Invalid attendance date' }, { status: 400 });
    }

    // The caller's teacher record is the source of truth for school and identity.
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ user_id: user.id });
    const teacher = teachers.find((t: any) => t.school_id === school_id);
    if (!teacher) {
      return Response.json({ error: 'Teacher not found for this school' }, { status: 403 });
    }
    const schoolId = teacher.school_id;

    // The class must belong to that school and be assigned to this teacher.
    const classRecord = await base44.asServiceRole.entities.Class.get(class_id).catch(() => null);
    if (!classRecord || classRecord.school_id !== schoolId) {
      return Response.json({ error: 'Class not found for this school' }, { status: 403 });
    }
    const assignedToClass =
      classRecord.teacher_id === teacher.id || (classRecord.teacher_ids || []).includes(teacher.id);
    if (!assignedToClass) {
      return Response.json({ error: 'You are not assigned to this class' }, { status: 403 });
    }

    // Submission timing is enforced here, not just in the UI.
    const now = lagosNow();
    if (date > now.date) {
      return Response.json({ error: 'Attendance cannot be recorded for a future date' }, { status: 400 });
    }
    if (date === now.date) {
      const configs = await base44.asServiceRole.entities.GradingConfig.filter({ school_id: schoolId });
      const windowEnd = configs?.[0]?.attendance_window_end || '23:59';
      if (now.time > windowEnd) {
        return Response.json(
          { error: `The attendance window closed at ${windowEnd}` },
          { status: 403 },
        );
      }
    } else {
      // Past dates require an admin unlock for this class (or all classes).
      const unlocks = await base44.asServiceRole.entities.AttendanceUnlock.filter({ school_id: schoolId, date });
      const unlocked = unlocks.some((u: any) => u.class_id === 'all' || u.class_id === class_id);
      if (!unlocked) {
        return Response.json(
          { error: 'This date is locked. Ask your admin to unlock it.' },
          { status: 403 },
        );
      }
    }

    // Only students actually enrolled in this class may appear in the ledger.
    const classStudents = await base44.asServiceRole.entities.Student.filter({
      class_id,
      school_id: schoolId,
    });
    const allowedStudentIds = new Set(classStudents.map((s: any) => s.id));

    const seen = new Set<string>();
    const cleaned: { student_id: string; status: string }[] = [];
    for (const entry of records) {
      const studentId = entry?.student_id;
      const status = entry?.status;
      if (!studentId || !allowedStudentIds.has(studentId)) {
        return Response.json(
          { error: 'Attendance includes a student who is not in this class' },
          { status: 400 },
        );
      }
      if (!VALID_STATUSES.includes(status)) {
        return Response.json({ error: 'Invalid attendance status' }, { status: 400 });
      }
      if (seen.has(studentId)) continue;
      seen.add(studentId);
      cleaned.push({ student_id: studentId, status });
    }
    if (cleaned.length === 0) {
      return Response.json({ error: 'No attendance records to save' }, { status: 400 });
    }

    // Term and backdating are derived on the server.
    const years = await base44.asServiceRole.entities.AcademicYear.filter({ school_id: schoolId });
    const currentYear = years.find((y: any) => y.is_current) || years[0] || null;
    const term = resolveActiveTerm(currentYear, now.date);
    const submittedAt = new Date().toISOString();
    const isBackdated = date !== now.date;

    const newRecords = cleaned.map((r) => ({
      student_id: r.student_id,
      class_id,
      school_id: schoolId,
      date,
      status: r.status,
      marked_by: user.email,
      term,
      submitted_at: submittedAt,
      is_backdated: isBackdated,
    }));

    // Replace this class's records for the date only within the caller's school.
    const existing = await base44.asServiceRole.entities.Attendance.filter({ date, class_id, school_id: schoolId });
    if (existing.length) {
      await base44.asServiceRole.entities.Attendance.deleteMany({
        date,
        class_id,
        school_id: schoolId,
      });
    }

    await base44.asServiceRole.entities.Attendance.bulkCreate(newRecords);

    return Response.json({ success: true, saved: newRecords.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});