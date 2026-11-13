import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { isApprovedLink } from '../../shared/parentStudentIds.ts';

const DEFAULT_SCALE = [
  { grade: "A", min: 70, max: 100, remark: "Excellent" },
  { grade: "B", min: 60, max: 69, remark: "Very Good" },
  { grade: "C", min: 50, max: 59, remark: "Good" },
  { grade: "D", min: 40, max: 49, remark: "Pass" },
  { grade: "F", min: 0, max: 39, remark: "Fail" },
];

function getGradeInfo(total, scale) {
  const found = (scale || DEFAULT_SCALE).find((s) => total >= s.min && total <= s.max);
  return { grade: found?.grade || "F", remark: found?.remark || "Fail" };
}

function getPrincipalRemark(avg) {
  if (avg >= 70) return "Excellent performance. Keep it up!";
  if (avg >= 60) return "Very good performance. Continue to improve.";
  if (avg >= 50) return "Good performance. More effort is needed.";
  if (avg >= 40) return "Fair performance. Please work harder.";
  return "Poor performance. Urgent improvement is required.";
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { student_id, class_id, school_id, term, academic_year_id } = await req.json();

    if (!student_id || !class_id || !school_id || !term) {
      return Response.json({ error: "Missing required fields: student_id, class_id, school_id, term" }, { status: 400 });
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
      // Only a school-approved link grants access — pending and rejected
      // self-claims must not expose a child's report card.
      authorized = links.some(isApprovedLink);
    }

    if (!authorized) {
      return Response.json({ error: "Forbidden: you do not have access to this student's report card" }, { status: 403 });
    }

    // Fetch all data in parallel
    const [students, gradeEntries, schoolArr, configArr, subjectsList, classArr, teachersList, academicYears] = await Promise.all([
      base44.asServiceRole.entities.Student.filter({ id: student_id }),
      base44.asServiceRole.entities.GradeEntry.filter({ student_id, class_id, school_id, term }),
      base44.asServiceRole.entities.School.filter({ id: school_id }),
      base44.asServiceRole.entities.GradingConfig.filter({ school_id }),
      base44.asServiceRole.entities.Subject.filter({ school_id, class_id }),
      base44.asServiceRole.entities.Class.filter({ id: class_id }),
      base44.asServiceRole.entities.Teacher.filter({ school_id }),
      academic_year_id ? base44.asServiceRole.entities.AcademicYear.filter({ id: academic_year_id }) : Promise.resolve([]),
    ]);

    const student = students[0];
    const school = schoolArr[0];
    const config = configArr[0];
    const cls = classArr[0];
    const scale = config?.grade_scale || DEFAULT_SCALE;

    if (!student) return Response.json({ error: "Student not found" }, { status: 404 });
    if (!school) return Response.json({ error: "School not found" }, { status: 404 });

    // Only use published grade entries
    const publishedEntries = gradeEntries.filter((g) => g.report_published === true);

    if (publishedEntries.length === 0) {
      return Response.json({ error: "No published grades found for this student. The school has not published this report card yet." }, { status: 422 });
    }

    // Build subject rows
    const subjectRows = [];
    for (const entry of publishedEntries) {
      const ca1 = Number(entry.ca1) || 0;
      const ca2 = Number(entry.ca2) || 0;
      const exam = Number(entry.exam) || 0;
      const total = Math.round((ca1 + ca2 + exam) * 10) / 10;
      const { grade, remark } = getGradeInfo(total, scale);
      const subjectRecord = subjectsList.find((s) => s.name === entry.subject);
      const teacher = subjectRecord?.teacher_id ? teachersList.find((t) => t.id === subjectRecord.teacher_id) : null;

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
    const average = subjectRows.length > 0 ? Math.round((totalMarks / subjectRows.length) * 10) / 10 : 0;
    const { grade: overallGrade, remark: overallRemark } = getGradeInfo(average, scale);

    // Compute class position across all students in this class/term
    const allClassGrades = await base44.asServiceRole.entities.GradeEntry.filter({ class_id, school_id, term });
    const studentTotals = {};
    for (const g of allClassGrades) {
      if (!studentTotals[g.student_id]) studentTotals[g.student_id] = 0;
      studentTotals[g.student_id] += Number(g.total) || 0;
    }
    const sortedStudents = Object.entries(studentTotals).sort((a, b) => b[1] - a[1]);
    const classPosition = sortedStudents.findIndex(([sid]) => sid === student_id) + 1;
    const totalStudentsInClass = sortedStudents.length;

    const principalRemark = getPrincipalRemark(average);

    const termLabel = term.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const sessionName = academicYears.length > 0 ? academicYears[0].name : "";

    const reportCard = {
      student: {
        id: student.id,
        full_name: student.full_name,
        admission_number: student.admission_number || "—",
        gender: student.gender || "—",
        date_of_birth: student.date_of_birth || null,
        class_name: cls?.name || "—",
      },
      school: {
        name: school.name,
        logo_url: school.logo_url || null,
        principal_signature_url: school.principal_signature_url || null,
      },
      session: sessionName,
      term: termLabel,
      subjects: subjectRows,
      summary: {
        total_marks: Math.round(totalMarks * 10) / 10,
        max_possible: maxPossible,
        average,
        overall_grade: overallGrade,
        overall_remark: overallRemark,
        class_position: classPosition,
        total_students: totalStudentsInClass,
        principal_remark: principalRemark,
      },
    };

    return Response.json({ report_card: reportCard });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});