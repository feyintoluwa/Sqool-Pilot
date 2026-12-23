import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { isApprovedLink } from '../../shared/parentStudentIds.ts';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';
import { isR2Key, getObjectDataUrl } from '../../shared/r2Storage.ts';
import {
  resolveStudentEnrolledSubjectsServer,
  computeComparableRanking,
  normalizeSubjectKey,
  normalizeDepartmentCode,
} from '../../shared/subjectEnrollment.ts';
import { fetchAllRows, filterValidFeeRecords } from '../../shared/feeHelpers.ts'; // cursor-paginated fee helper

const DEFAULT_SCALE = [
  { grade: "A1", min: 75, max: 100, remark: "Excellent" },
  { grade: "B2", min: 70, max: 74, remark: "Very Good" },
  { grade: "B3", min: 65, max: 69, remark: "Good" },
  { grade: "C4", min: 60, max: 64, remark: "Credit" },
  { grade: "C5", min: 55, max: 59, remark: "Credit" },
  { grade: "C6", min: 50, max: 54, remark: "Credit" },
  { grade: "D7", min: 45, max: 49, remark: "Pass" },
  { grade: "E8", min: 40, max: 44, remark: "Fair" },
  { grade: "F9", min: 0, max: 39, remark: "Poor" },
];

const BUILTIN_DEPT_NAMES: Record<string, string> = {
  science: "Science",
  arts: "Arts",
  commercial: "Commercial",
};

const toArr = (v: any): any[] => (Array.isArray(v) ? v : v?.items || []);

function getGradeInfo(total: number, scale: any[]) {
  const rounded = Math.round(Number(total) || 0);
  const list = Array.isArray(scale) && scale.length > 0 ? scale : DEFAULT_SCALE;
  const found = list.find((s) => rounded >= Number(s.min) && rounded <= Number(s.max));
  return { grade: found?.grade || "F9", remark: found?.remark || "Poor" };
}

function getTeacherCommentFromAverage(avg: number) {
  if (avg >= 75) return "An outstanding performance this term. Keep up the excellent academic standard.";
  if (avg >= 65) return "A very good result. Maintain your focus and strive for even greater heights.";
  if (avg >= 50) return "A creditable performance. Put in extra effort in weaker subjects next term.";
  if (avg >= 40) return "A fair attempt, though much more dedication and study are needed next term.";
  return "Performance is below expectation. Consistent study and close supervision are required.";
}

function getPrincipalRemark(avg: number) {
  if (avg >= 75) return "Excellent performance. Keep it up!";
  if (avg >= 65) return "Very good performance. Continue to improve.";
  if (avg >= 50) return "Good performance. More effort is needed.";
  if (avg >= 40) return "Fair performance. Please work harder.";
  return "Poor performance. Urgent improvement is required.";
}

function formatOrdinal(n: number | null | undefined) {
  const num = Number(n);
  if (!num || num <= 0) return "—";
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  switch (num % 10) {
    case 1:
      return `${num}st`;
    case 2:
      return `${num}nd`;
    case 3:
      return `${num}rd`;
    default:
      return `${num}th`;
  }
}

function computeAge(dobStr: string | null | undefined, fallbackAge: any) {
  if (dobStr) {
    const dob = new Date(dobStr);
    if (!Number.isNaN(dob.getTime())) {
      const now = new Date();
      let age = now.getFullYear() - dob.getFullYear();
      const m = now.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
      if (age >= 0 && age < 120) return `${age}`;
    }
  }
  if (typeof fallbackAge === "number" && fallbackAge > 0) return `${fallbackAge}`;
  return "—";
}

function ratingLetterFromPct(pct: number) {
  if (pct >= 90) return "A";
  if (pct >= 75) return "B";
  if (pct >= 60) return "C";
  if (pct >= 45) return "D";
  return "E";
}

function hasRecordedScore(entry: any): boolean {
  if (!entry) return false;
  return (
    (entry.ca1 !== null && entry.ca1 !== undefined && entry.ca1 !== "") ||
    (entry.ca2 !== null && entry.ca2 !== undefined && entry.ca2 !== "") ||
    (entry.exam !== null && entry.exam !== undefined && entry.exam !== "") ||
    (entry.total !== null && entry.total !== undefined && entry.total !== "")
  );
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { student_id, class_id, school_id, term, academic_year_id } = await req.json();

    if (!student_id || !class_id || !school_id || !term) {
      return Response.json(
        { error: "Missing required fields: student_id, class_id, school_id, term" },
        { status: 400 }
      );
    }

    // Authorization: platform admin, school admin/teacher of this school, or the student's linked parent.
    const userSchoolId = user.data?.school_id || user.school_id;
    const appRole = user.data?.app_role || user.app_role;
    const isPlatformAdmin = user.role === "admin";

    let authorized = isPlatformAdmin;
    if (!authorized && (appRole === "admin" || appRole === "teacher") && userSchoolId === school_id) {
      authorized = true;
    }
    if (!authorized && appRole === "parent" && user.email) {
      const linksRaw = await base44.asServiceRole.entities.ParentStudentLink.filter({
        parent_email: user.email,
        student_id,
      });
      authorized = toArr(linksRaw).some(isApprovedLink);
    }

    if (!authorized) {
      return Response.json(
        { error: "Forbidden: you do not have access to this student's report card" },
        { status: 403 }
      );
    }

    if (!isPlatformAdmin) {
      const blocked = await requireSchoolFeature(
        base44.asServiceRole,
        school_id,
        'reportCardPdfExport',
        'Report card PDF export'
      );
      if (blocked) return blocked;
    }

    const [
      studentsRaw,
      gradeEntriesRaw,
      schoolRaw,
      configRaw,
      subjectsRaw,
      classRaw,
      teachersRaw,
      allSchoolYearsRaw,
      classStudentsRaw,
      studentAttendanceRaw,
      allClassGradesRaw,
      classEnrollmentsRaw,
      schoolDepartmentsRaw,
      studentTermCommentsRaw,
      publicHolidaysRaw,
      calendarEventsRaw,
      calendarOverridesRaw,
    ] = await Promise.all([
      base44.asServiceRole.entities.Student.filter({ id: student_id }),
      base44.asServiceRole.entities.GradeEntry.filter({ student_id, class_id, school_id, term }),
      base44.asServiceRole.entities.School.filter({ id: school_id }),
      base44.asServiceRole.entities.GradingConfig.filter({ school_id }),
      base44.asServiceRole.entities.Subject.filter({ school_id, class_id }),
      base44.asServiceRole.entities.Class.filter({ id: class_id }),
      base44.asServiceRole.entities.Teacher.filter({ school_id }),
      base44.asServiceRole.entities.AcademicYear.filter({ school_id }),
      base44.asServiceRole.entities.Student.filter({ class_id, school_id }),
      base44.asServiceRole.entities.Attendance.filter({ student_id, school_id }),
      base44.asServiceRole.entities.GradeEntry.filter({ class_id, school_id, term }),
      base44.asServiceRole.entities.StudentSubjectEnrollment.filter({
        class_id,
        school_id,
        term,
      }).catch(() => []),
      base44.asServiceRole.entities.Department.filter({ school_id }).catch(() => []),
      base44.asServiceRole.entities.StudentTermComment.filter({
        student_id,
        class_id,
        school_id,
        term,
      }).catch(() => []),
      base44.asServiceRole.entities.PublicHoliday.filter({ school_id }).catch(() => []),
      base44.asServiceRole.entities.CalendarEvent.filter({ school_id }).catch(() => []),
      base44.asServiceRole.entities.CalendarOverride.filter({ school_id }).catch(() => []),
    ]);

    const students = toArr(studentsRaw);
    const gradeEntriesAll = toArr(gradeEntriesRaw);
    const schoolArr = toArr(schoolRaw);
    const configArr = toArr(configRaw);
    const subjectsList = toArr(subjectsRaw);
    const classArr = toArr(classRaw);
    const teachersList = toArr(teachersRaw);
    const allSchoolYears = toArr(allSchoolYearsRaw);
    const classStudents = toArr(classStudentsRaw);
    const studentAttendanceAll = toArr(studentAttendanceRaw);
    const allClassGradesUnscoped = toArr(allClassGradesRaw);
    const classEnrollments = toArr(classEnrollmentsRaw);
    const schoolDepartments = toArr(schoolDepartmentsRaw);
    const studentTermComments = toArr(studentTermCommentsRaw);
    const publicHolidays = toArr(publicHolidaysRaw);
    const calendarEvents = toArr(calendarEventsRaw);
    const calendarOverrides = toArr(calendarOverridesRaw);

    const student = students[0];
    const school = schoolArr[0];
    const config = configArr[0];
    const cls = classArr[0];
    const scale =
      Array.isArray(config?.grade_scale) && config.grade_scale.length > 0
        ? config.grade_scale
        : DEFAULT_SCALE;

    if (!student) return Response.json({ error: "Student not found" }, { status: 404 });
    if (!school) return Response.json({ error: "School not found" }, { status: 404 });

    // Resolve AcademicYear & term window first so historical sessions stay isolated
    const matchedYear =
      (academic_year_id && allSchoolYears.find((y) => y.id === academic_year_id)) ||
      allSchoolYears.find((y) => y.is_current) ||
      allSchoolYears[0] ||
      null;
    const effectiveYearId = academic_year_id || matchedYear?.id || "";

    // Smart Fee Clearance Gate: enforce for parents when enabled by the school (unless overridden for this student)
    if (
      !isPlatformAdmin &&
      appRole === "parent" &&
      school.require_fee_clearance_for_reports === true &&
      !student.fee_clearance_override
    ) {
      const [feeRowsRaw, schoolFees, studentPayments] = await Promise.all([
        fetchAllRows(base44.asServiceRole.entities.FeeRecord, {
          school_id,
          student_id,
          term,
        }, 500),
        fetchAllRows(base44.asServiceRole.entities.Fee, { school_id }, 1000),
        fetchAllRows(base44.asServiceRole.entities.FeePayment, {
          school_id,
          student_id,
        }, 500),
      ]);
      const scopedTermRows = toArr(feeRowsRaw).filter(
        (f: any) => !effectiveYearId || !f.academic_year_id || f.academic_year_id === effectiveYearId
      );
      const termFeeRows = filterValidFeeRecords(scopedTermRows, schoolFees, studentPayments);
      const totalDue = termFeeRows.reduce((sum: number, f: any) => sum + (Number(f.amount_due) || 0), 0);
      const totalPaid = termFeeRows.reduce((sum: number, f: any) => sum + (Number(f.amount_paid) || 0), 0);
      if (totalDue > 0) {
        const paidPct = Math.round((totalPaid / totalDue) * 100);
        const requiredPct = Math.min(100, Math.max(1, Number(school.fee_clearance_min_pct ?? 100)));
        if (paidPct < requiredPct) {
          const balance = Math.max(0, totalDue - totalPaid);
          const customMsg = String(school.fee_clearance_message || "").trim();
          return Response.json(
            {
              error:
                customMsg ||
                `Please settle at least ${requiredPct}% of ${student.full_name}'s term fees to unlock this report card.`,
              code: "fee_clearance_required",
              student_name: student.full_name,
              school_name: school.name,
              total_due: totalDue,
              total_paid: totalPaid,
              balance,
              paid_pct: paidPct,
              required_pct: requiredPct,
              bank_name: school.bank_name || "",
              bank_account_number: school.bank_account_number || "",
              bank_account_name: school.bank_account_name || "",
              bank_payment_note: school.bank_payment_note || "",
            },
            { status: 402 }
          );
        }
      }
    }

    const scopeGradesByYear = (entries: any[]) => {
      if (!academic_year_id) return entries;
      const exact = entries.filter((g) => g.academic_year_id === academic_year_id);
      if (exact.length > 0) return exact;
      return entries.filter((g) => !g.academic_year_id || g.academic_year_id === academic_year_id);
    };

    const gradeEntries = scopeGradesByYear(gradeEntriesAll);
    const allClassGrades = scopeGradesByYear(allClassGradesUnscoped);

    const publishedEntries = gradeEntries.filter(
      (g) => g.report_published === true && hasRecordedScore(g)
    );
    if (publishedEntries.length === 0) {
      return Response.json(
        {
          error:
            "No published grades found for this student. The school has not published this report card yet.",
        },
        { status: 422 }
      );
    }

    // Resolve authoritative enrolled subjects for this student, class, session, and term
    const resolved = resolveStudentEnrolledSubjectsServer({
      student,
      cls,
      classSubjects: subjectsList,
      enrollments: classEnrollments,
      academicYearId: effectiveYearId,
      term,
      existingStudentGrades: publishedEntries,
      freezeToExplicitSnapshot: true,
    });

    if (resolved.needsDepartmentReview) {
      return Response.json(
        {
          error:
            "This senior secondary student does not have an academic department assigned yet. Please assign a department and confirm subject enrollment before generating their report card.",
        },
        { status: 422 }
      );
    }

    if (resolved.subjects.length === 0) {
      return Response.json(
        {
          error: "No enrolled subjects found for this student in the selected class and term.",
        },
        { status: 422 }
      );
    }

    // Filter published entries STRICTLY to the student's enrolled subjects (never include unoffered subjects)
    const publishedBySubjectKey = new Map<string, any>();
    for (const entry of publishedEntries) {
      const k = normalizeSubjectKey(entry.subject);
      if (!k || !resolved.subjectKeysSet.has(k)) continue;
      if (!publishedBySubjectKey.has(k)) {
        publishedBySubjectKey.set(k, entry);
      }
    }

    // Ensure missing results for enrolled subjects are handled as Incomplete (never 0/F and never silently omitted)
    const missingEnrolled = resolved.subjects.filter(
      (subj) => !publishedBySubjectKey.has(subj.subject_key)
    );
    if (missingEnrolled.length > 0) {
      return Response.json(
        {
          error: `Incomplete results for ${student.full_name}: missing published scores for enrolled subject(s): ${missingEnrolled
            .map((s) => s.subject_name)
            .join(", ")}.`,
          incomplete_subjects: missingEnrolled.map((s) => s.subject_name),
        },
        { status: 422 }
      );
    }

    const termIdx = term === "term_2" ? 1 : term === "term_3" ? 2 : 0;
    const matchedTermObj = Array.isArray(matchedYear?.terms) ? matchedYear.terms[termIdx] : null;

    // Build subject rows strictly in the order of the student's enrolled subjects
    const subjectRows = [];
    for (const enrSubj of resolved.subjects) {
      const entry = publishedBySubjectKey.get(enrSubj.subject_key);
      if (!entry) continue;

      const ca1 = Number(entry.ca1) || 0;
      const ca2 = Number(entry.ca2) || 0;
      const exam = Number(entry.exam) || 0;
      const total = Math.round((ca1 + ca2 + exam) * 10) / 10;
      const { grade, remark } = getGradeInfo(total, scale);
      const subjectRecord = subjectsList.find(
        (s) => normalizeSubjectKey(s.name) === enrSubj.subject_key
      );
      const teacher = subjectRecord?.teacher_id
        ? teachersList.find((t) => t.id === subjectRecord.teacher_id)
        : null;

      subjectRows.push({
        subject: enrSubj.subject_name || entry.subject,
        ca1,
        ca2,
        exam,
        total,
        grade,
        remark,
        teacher_name: teacher?.full_name || "—",
        position: entry.position || null,
      });
    }

    // Overall calculations strictly across the student's enrolled subjects
    const totalMarks = subjectRows.reduce((s, r) => s + r.total, 0);
    const maxPossible = subjectRows.length * 100;
    const average =
      subjectRows.length > 0 ? Math.round((totalMarks / subjectRows.length) * 10) / 10 : 0;
    const { grade: overallGrade, remark: overallRemark } = getGradeInfo(average, scale);

    // Compute comparable class/cohort position & average without penalizing students for unoffered subjects
    const publishedClassGrades = allClassGrades.filter(
      (g) => g.report_published === true && hasRecordedScore(g)
    );
    const classSourceGrades =
      publishedClassGrades.length > 0
        ? publishedClassGrades
        : allClassGrades.filter(hasRecordedScore);

    const rankingPolicy = config?.ranking_policy || "department_average";
    const ranking = computeComparableRanking({
      targetStudentId: student_id,
      cls,
      classStudents,
      classSubjects: subjectsList,
      classEnrollments,
      classGrades: classSourceGrades,
      academicYearId: effectiveYearId,
      term,
      rankingPolicy,
    });

    // Exclude closed school days / holidays from attendance summary
    const closedEventTypes = new Set([
      "holiday",
      "school_holiday",
      "mid_term_break",
      "emergency_closure",
    ]);
    const isExpectedSchoolDay = (dateStr: string) => {
      if (!dateStr) return true;
      const d = String(dateStr).slice(0, 10);
      const override = calendarOverrides.find((o: any) => o?.date === d);
      if (override) return override.operating_status === "open";
      if (publicHolidays.some((h: any) => h?.date === d)) return false;
      const closureEvent = calendarEvents.find((e: any) => {
        if (!e?.date) return false;
        const start = String(e.date).slice(0, 10);
        const end = e.end_date ? String(e.end_date).slice(0, 10) : start;
        if (d < start || d > end) return false;
        return e.is_school_open === false || (e.is_school_open == null && closedEventTypes.has(e.type));
      });
      if (closureEvent) return false;
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) return false;
      return true;
    };

    const openDayAttendanceAll = studentAttendanceAll.filter((a: any) =>
      isExpectedSchoolDay(a.date)
    );

    // Derive the selected academic year's date window to prevent cross-year mixing
    const termDates = Array.isArray(matchedYear?.terms)
      ? matchedYear.terms.flatMap((t: any) => [t?.start_date, t?.end_date]).filter(Boolean).map((d: any) => String(d).slice(0, 10)).sort()
      : [];
    let yearStart: string | null = matchedYear?.start_date
      ? String(matchedYear.start_date).slice(0, 10)
      : termDates[0] || null;
    let yearEnd: string | null = matchedYear?.end_date
      ? String(matchedYear.end_date).slice(0, 10)
      : termDates[termDates.length - 1] || null;

    if (!yearStart || !yearEnd) {
      const ym = String(matchedYear?.name || "").match(/(\d{4})\s*[/\-]\s*(\d{4})/);
      if (ym) {
        if (!yearStart) yearStart = `${ym[1]}-08-01`;
        if (!yearEnd) yearEnd = `${ym[2]}-08-31`;
      }
    }

    const termStart = matchedTermObj?.start_date ? String(matchedTermObj.start_date).slice(0, 10) : null;
    const termEnd = matchedTermObj?.end_date ? String(matchedTermObj.end_date).slice(0, 10) : null;

    // Strictly scope attendance to the selected term AND academic year (no cross-term fallback)
    let scopedAttendanceRaw: any[] = [];
    if (termStart && termEnd) {
      scopedAttendanceRaw = openDayAttendanceAll.filter((a: any) => {
        const d = String(a.date || "").slice(0, 10);
        if (!d || d < termStart || d > termEnd) return false;
        if (a.term && a.term !== term) return false;
        return true;
      });
    } else {
      scopedAttendanceRaw = openDayAttendanceAll.filter((a: any) => {
        if (a.term !== term) return false;
        if (effectiveYearId && a.academic_year_id && a.academic_year_id !== effectiveYearId) {
          return false;
        }
        const d = String(a.date || "").slice(0, 10);
        if (d && yearStart && d < yearStart) return false;
        if (d && yearEnd && d > yearEnd) return false;
        return true;
      });
    }

    // Deduplicate by date (keep latest record per day so duplicate rows never double-count)
    const attendanceByDate = new Map<string, any>();
    for (const rec of scopedAttendanceRaw) {
      const dateKey = String(rec.date || "").slice(0, 10);
      if (!dateKey) continue;
      const prev = attendanceByDate.get(dateKey);
      if (!prev) {
        attendanceByDate.set(dateKey, rec);
      } else {
        const prevTs = String(prev.updated_date || prev.submitted_at || prev.created_date || "");
        const currTs = String(rec.updated_date || rec.submitted_at || rec.created_date || "");
        if (currTs >= prevTs) attendanceByDate.set(dateKey, rec);
      }
    }
    const scopedAttendance = Array.from(attendanceByDate.values());

    const timesPresentCount = scopedAttendance.filter(
      (a) => a.status === "present" || a.status === "late"
    ).length;
    const onTimeCount = scopedAttendance.filter((a) => a.status === "present").length;
    const markedAbsentCount = scopedAttendance.filter((a) => a.status === "absent").length;
    const configuredOpened =
      typeof school.times_school_opened === "number" && school.times_school_opened > 0
        ? school.times_school_opened
        : null;

    const timesSchoolOpened =
      configuredOpened !== null ? configuredOpened : scopedAttendance.length;
    const timesPresent = timesPresentCount;
    const timesAbsent =
      configuredOpened !== null
        ? Math.max(0, configuredOpened - timesPresentCount)
        : markedAbsentCount;

    // Behaviour & skills ratings
    const characterRatings: Record<string, string> = {};
    const skillsRatings: Record<string, string> = {};
    if (school.auto_rate_attendance_skills !== false && timesSchoolOpened > 0) {
      const attPct = (timesPresent / timesSchoolOpened) * 100;
      skillsRatings["Attendance"] = ratingLetterFromPct(attPct);
      const punctPct = timesPresent > 0 ? (onTimeCount / timesPresent) * 100 : attPct;
      characterRatings["Punctuality"] = ratingLetterFromPct(punctPct);
    }

    // Class teacher & comments
    const homeroomTeacherId =
      cls?.teacher_id ||
      (Array.isArray(cls?.teacher_ids) && cls.teacher_ids.length > 0 ? cls.teacher_ids[0] : null);
    const homeroomTeacher = homeroomTeacherId
      ? teachersList.find((t) => t.id === homeroomTeacherId)
      : null;

    const issueDate =
      (school.report_issue_date || "").trim() ||
      new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

    // One overall teacher comment per student (falls back to the automatic comment)
    const termCommentRecord =
      studentTermComments.find((c) => effectiveYearId && c.academic_year_id === effectiveYearId) ||
      studentTermComments.find((c) => !c.academic_year_id) ||
      (!effectiveYearId ? studentTermComments[0] : null) ||
      null;
    const classTeacherComment =
      (termCommentRecord?.comment || "").trim() || getTeacherCommentFromAverage(average);
    const principalRemark = getPrincipalRemark(average);
    const classTeacherSign = homeroomTeacher?.full_name
      ? `${homeroomTeacher.full_name} / ${issueDate}`
      : issueDate;

    const termLabel = term.replace("_", " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
    const sessionName =
      (school.report_session_override || "").trim() || matchedYear?.name || "";

    const genderDisplay = student.gender
      ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1)
      : "—";

    let departmentDisplay = "";
    if (resolved.isSeniorSecondary && resolved.departmentCode) {
      const matchedDept = schoolDepartments.find(
        (d) => normalizeDepartmentCode(d.code || d.name) === resolved.departmentCode
      );
      departmentDisplay =
        matchedDept?.name ||
        BUILTIN_DEPT_NAMES[resolved.departmentCode] ||
        resolved.departmentCode.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    }

    const classLevel: "primary" | "secondary" =
      cls?.level === "secondary"
        ? "secondary"
        : cls?.level === "primary"
          ? "primary"
          : school.school_type === "secondary"
            ? "secondary"
            : "primary";

    const rawSigForLevel =
      classLevel === "primary"
        ? school.primary_signature_url || school.principal_signature_url || null
        : school.principal_signature_url || null;

    const signatoryTitle =
      classLevel === "primary"
        ? (school.primary_signatory_title || "").trim() ||
          (school.school_type === "nursery_primary_secondary" ? "Head Teacher" : "Principal")
        : (school.secondary_signatory_title || "").trim() || "Principal";

    const signatoryLabel = signatoryTitle.toLowerCase().includes("signature")
      ? signatoryTitle.toUpperCase()
      : `${signatoryTitle.toUpperCase()}'S SIGNATURE`;

    const levelResumptionDate =
      classLevel === "primary"
        ? (school.primary_next_term_resumption_date || "").trim() ||
          (school.next_term_resumption_date || "").trim()
        : (school.secondary_next_term_resumption_date || "").trim() ||
          (school.next_term_resumption_date || "").trim();

    const [resolvedLogoUrl, resolvedSigUrl] = await Promise.all([
      school.logo_url && isR2Key(school.logo_url)
        ? getObjectDataUrl(school.logo_url, 8 * 1024 * 1024).catch(() => null)
        : Promise.resolve(school.logo_url || null),
      rawSigForLevel && isR2Key(rawSigForLevel)
        ? getObjectDataUrl(rawSigForLevel, 8 * 1024 * 1024).catch(() => null)
        : Promise.resolve(rawSigForLevel || null),
    ]);

    const reportCard = {
      student: {
        id: student.id,
        full_name: student.full_name,
        admission_number: student.admission_number || "—",
        gender: genderDisplay,
        sex: genderDisplay,
        age: computeAge(student.date_of_birth, student.age),
        date_of_birth: student.date_of_birth || null,
        class_name: cls?.name || "—",
        class_level: classLevel,
        department: departmentDisplay || null,
        parent_phone: student.parent_phone || "",
      },
      school: {
        name: (school.report_school_name || "").trim() || school.name,
        address: (school.address || "").trim(),
        phone: (school.report_phone || "").trim() || (school.admin_phone || "").trim(),
        email: (school.report_email || "").trim() || (school.admin_email || "").trim(),
        motto: (school.motto || "").trim(),
        logo_url: resolvedLogoUrl,
        principal_signature_url: resolvedSigUrl,
        signatory_title: signatoryTitle,
        signatory_label: signatoryLabel,
        next_term_resumption_date: levelResumptionDate,
        issue_date: issueDate,
      },
      session: sessionName,
      term: termLabel,
      term_key: term,
      weights: {
        ca1: config?.ca1_weight ?? 20,
        ca2: config?.ca2_weight ?? 20,
        exam: config?.exam_weight ?? 60,
      },
      grading_key: scale,
      subjects: subjectRows,
      attendance: {
        times_opened: timesSchoolOpened,
        times_present: timesPresent,
        times_absent: timesAbsent,
      },
      ratings: {
        character: characterRatings,
        skills: skillsRatings,
      },
      comments: {
        class_teacher_comment: classTeacherComment,
        class_teacher_signature_date: classTeacherSign,
        next_term_resumption_date: levelResumptionDate,
        principal_remark: principalRemark,
        issue_date: issueDate,
      },
      summary: {
        total_marks: Math.round(totalMarks * 10) / 10,
        cumulative_score: Math.round(totalMarks * 10) / 10,
        max_possible: maxPossible,
        enrolled_subjects_count: subjectRows.length,
        average,
        class_average: ranking.cohortAverage,
        overall_grade: overallGrade,
        overall_remark: overallRemark,
        class_position: ranking.position,
        class_position_ordinal: ranking.position ? formatOrdinal(ranking.position) : "—",
        total_students: ranking.cohortSize,
        number_in_class: ranking.cohortSize,
        ranking_policy: rankingPolicy,
        ranking_scope: ranking.rankingScope,
        principal_remark: principalRemark,
      },
    };

    return Response.json({ report_card: reportCard });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
