import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { isApprovedLink } from '../../shared/parentStudentIds.ts';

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

function getGradeInfo(total, scale) {
  const rounded = Math.round(Number(total) || 0);
  const list = Array.isArray(scale) && scale.length > 0 ? scale : DEFAULT_SCALE;
  const found = list.find((s) => rounded >= Number(s.min) && rounded <= Number(s.max));
  return { grade: found?.grade || "F9", remark: found?.remark || "Poor" };
}

function getTeacherCommentFromAverage(avg) {
  if (avg >= 75) return "An outstanding performance this term. Keep up the excellent academic standard.";
  if (avg >= 65) return "A very good result. Maintain your focus and strive for even greater heights.";
  if (avg >= 50) return "A creditable performance. Put in extra effort in weaker subjects next term.";
  if (avg >= 40) return "A fair attempt, though much more dedication and study are needed next term.";
  return "Performance is below expectation. Consistent study and close supervision are required.";
}

function getPrincipalRemark(avg) {
  if (avg >= 75) return "Excellent performance. Keep it up!";
  if (avg >= 65) return "Very good performance. Continue to improve.";
  if (avg >= 50) return "Good performance. More effort is needed.";
  if (avg >= 40) return "Fair performance. Please work harder.";
  return "Poor performance. Urgent improvement is required.";
}

function formatOrdinal(n) {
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

function computeAge(dobStr, fallbackAge) {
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

function ratingLetterFromPct(pct) {
  if (pct >= 90) return "A";
  if (pct >= 75) return "B";
  if (pct >= 60) return "C";
  if (pct >= 45) return "D";
  return "E";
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
      const links = await base44.asServiceRole.entities.ParentStudentLink.filter({
        parent_email: user.email,
        student_id,
      });
      authorized = links.some(isApprovedLink);
    }

    if (!authorized) {
      return Response.json(
        { error: "Forbidden: you do not have access to this student's report card" },
        { status: 403 }
      );
    }

    const [
      students,
      gradeEntries,
      schoolArr,
      configArr,
      subjectsList,
      classArr,
      teachersList,
      allSchoolYears,
      classStudents,
      studentAttendanceAll,
      allClassGrades,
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
    ]);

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

    const publishedEntries = gradeEntries.filter((g) => g.report_published === true);
    if (publishedEntries.length === 0) {
      return Response.json(
        {
          error:
            "No published grades found for this student. The school has not published this report card yet.",
        },
        { status: 422 }
      );
    }

    // Resolve AcademicYear & term window
    const matchedYear =
      (academic_year_id && allSchoolYears.find((y) => y.id === academic_year_id)) ||
      allSchoolYears.find((y) => y.is_current) ||
      allSchoolYears[0] ||
      null;

    const termIdx = term === "term_2" ? 1 : term === "term_3" ? 2 : 0;
    const matchedTermObj = Array.isArray(matchedYear?.terms) ? matchedYear.terms[termIdx] : null;

    // Build subject rows
    const subjectRows = [];
    const customComments = [];
    for (const entry of publishedEntries) {
      const ca1 = Number(entry.ca1) || 0;
      const ca2 = Number(entry.ca2) || 0;
      const exam = Number(entry.exam) || 0;
      const total = Math.round((ca1 + ca2 + exam) * 10) / 10;
      const { grade, remark } = getGradeInfo(total, scale);
      const subjectRecord = subjectsList.find((s) => s.name === entry.subject);
      const teacher = subjectRecord?.teacher_id
        ? teachersList.find((t) => t.id === subjectRecord.teacher_id)
        : null;

      if (entry.teacher_comment && entry.teacher_comment.trim()) {
        customComments.push(entry.teacher_comment.trim());
      }

      subjectRows.push({
        subject: entry.subject,
        ca1,
        ca2,
        exam,
        total,
        grade,
        remark,
        teacher_comment: entry.teacher_comment || "",
        teacher_name: teacher?.full_name || "—",
        position: entry.position || null,
      });
    }

    // Overall calculations
    const totalMarks = subjectRows.reduce((s, r) => s + r.total, 0);
    const maxPossible = subjectRows.length * 100;
    const average =
      subjectRows.length > 0 ? Math.round((totalMarks / subjectRows.length) * 10) / 10 : 0;
    const { grade: overallGrade, remark: overallRemark } = getGradeInfo(average, scale);

    // Compute class position & class average across all graded students in this class/term
    const publishedClassGrades = allClassGrades.filter((g) => g.report_published === true);
    const classSourceGrades =
      publishedClassGrades.length > 0 ? publishedClassGrades : allClassGrades;

    const studentStats = {};
    for (const g of classSourceGrades) {
      if (!g.student_id) continue;
      if (!studentStats[g.student_id]) {
        studentStats[g.student_id] = { sum: 0, count: 0 };
      }
      const rowTotal =
        g.total !== undefined && g.total !== null
          ? Number(g.total) || 0
          : (Number(g.ca1) || 0) + (Number(g.ca2) || 0) + (Number(g.exam) || 0);
      studentStats[g.student_id].sum += rowTotal;
      studentStats[g.student_id].count += 1;
    }

    const sortedStudents = Object.entries(studentStats).sort((a, b) => b[1].sum - a[1].sum);
    const classPosition = sortedStudents.findIndex(([sid]) => sid === student_id) + 1;

    const activeClassRoster = classStudents.filter(
      (s) => !["inactive", "transferred", "graduated"].includes(s.status)
    );
    const numberInClass = Math.max(activeClassRoster.length, sortedStudents.length);

    const studentAverages = Object.values(studentStats)
      .filter((st) => st.count > 0)
      .map((st) => st.sum / st.count);
    const classAverage =
      studentAverages.length > 0
        ? Math.round(
            (studentAverages.reduce((acc, v) => acc + v, 0) / studentAverages.length) * 10
          ) / 10
        : average;

    // Attendance summary for the term
    let scopedAttendance = studentAttendanceAll.filter((a) => a.term === term);
    if (scopedAttendance.length === 0 && matchedTermObj?.start_date && matchedTermObj?.end_date) {
      scopedAttendance = studentAttendanceAll.filter(
        (a) => a.date >= matchedTermObj.start_date && a.date <= matchedTermObj.end_date
      );
    }
    if (scopedAttendance.length === 0) {
      scopedAttendance = studentAttendanceAll;
    }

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

    // Behaviour & skills ratings (auto-fill Attendance & Punctuality if enabled and attendance exists)
    const characterRatings = {};
    const skillsRatings = {};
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

    const classTeacherComment =
      customComments[0] || getTeacherCommentFromAverage(average);
    const principalRemark = getPrincipalRemark(average);
    const classTeacherSign = homeroomTeacher?.full_name
      ? `${homeroomTeacher.full_name} / ${issueDate}`
      : issueDate;

    const termLabel = term.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const sessionName =
      (school.report_session_override || "").trim() || matchedYear?.name || "";

    const genderDisplay = student.gender
      ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1)
      : "—";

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
      },
      school: {
        name: (school.report_school_name || "").trim() || school.name,
        address: (school.address || "").trim(),
        phone: (school.report_phone || "").trim() || (school.admin_phone || "").trim(),
        email: (school.report_email || "").trim() || (school.admin_email || "").trim(),
        motto: (school.motto || "").trim(),
        logo_url: school.logo_url || null,
        principal_signature_url: school.principal_signature_url || null,
        next_term_resumption_date: (school.next_term_resumption_date || "").trim(),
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
        next_term_resumption_date: (school.next_term_resumption_date || "").trim(),
        principal_remark: principalRemark,
        issue_date: issueDate,
      },
      summary: {
        total_marks: Math.round(totalMarks * 10) / 10,
        cumulative_score: Math.round(totalMarks * 10) / 10,
        max_possible: maxPossible,
        average,
        class_average: classAverage,
        overall_grade: overallGrade,
        overall_remark: overallRemark,
        class_position: classPosition,
        class_position_ordinal: formatOrdinal(classPosition),
        total_students: numberInClass,
        number_in_class: numberInClass,
        principal_remark: principalRemark,
      },
    };

    return Response.json({ report_card: reportCard });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
