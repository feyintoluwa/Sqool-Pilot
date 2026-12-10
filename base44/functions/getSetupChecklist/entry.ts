import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const schoolId = user.data?.school_id || user.school_id;
    if (!schoolId) {
      return Response.json({ error: 'No school associated with this account' }, { status: 400 });
    }

    const [
      schools, academicYears, classes, teachers, students, fees,
      subjects, gradingConfigs, attendanceConfigs
    ] = await Promise.all([
      base44.entities.School.filter({ id: schoolId }),
      base44.entities.AcademicYear.filter({ school_id: schoolId }),
      base44.entities.Class.filter({ school_id: schoolId }),
      base44.entities.Teacher.filter({ school_id: schoolId }),
      base44.entities.Student.filter({ school_id: schoolId }),
      base44.entities.Fee.filter({ school_id: schoolId }),
      base44.entities.Subject.filter({ school_id: schoolId }),
      base44.entities.GradingConfig.filter({ school_id: schoolId }),
      base44.entities.AttendanceConfig.filter({ school_id: schoolId }),
    ]);

    const school = schools[0];
    const gaps = [];
    let totalChecks = 0;
    let completed = 0;

    const addCheck = (done, gap) => {
      totalChecks++;
      if (done) completed++;
      else gaps.push(gap);
    };

    // School logo
    addCheck(!!school?.logo_url, {
      id: 'school_logo',
      title: 'Upload your school logo',
      why: 'It appears on report cards and the parent portal, making your school instantly recognizable.',
      severity: 'medium',
      route: '/admin/report-card-settings',
    });

    // Principal signature
    addCheck(!!school?.principal_signature_url, {
      id: 'principal_signature',
      title: "Add the principal's signature",
      why: 'Prints on report cards so they look official instead of generic.',
      severity: 'medium',
      route: '/admin/report-card-settings',
    });

    // Current academic year
    addCheck(academicYears.some((y) => y.is_current), {
      id: 'academic_year',
      title: 'Set your current academic year',
      why: 'Attendance, fees, grades and report cards are all organized by academic year.',
      severity: 'high',
      route: '/admin/academic-years',
    });

    // Classes
    addCheck(classes.length > 0, {
      id: 'classes',
      title: 'Create your classes',
      why: 'Students and subjects are organized into classes — you need at least one before enrolling students.',
      severity: 'high',
      route: '/admin/classes',
    });

    // Teachers
    addCheck(teachers.length > 0, {
      id: 'teachers',
      title: 'Add teachers',
      why: 'Teachers take attendance and enter grades. Invite them with codes or add them manually.',
      severity: 'high',
      route: '/admin/teachers',
    });

    // Students
    addCheck(students.length > 0, {
      id: 'students',
      title: 'Enroll students',
      why: 'Add your students and assign them to classes to start tracking attendance and grades.',
      severity: 'high',
      route: '/admin/students',
    });

    // Admission numbers + DOB (claim blockers) — only check if students exist
    if (students.length > 0) {
      const noAdmission = students.filter((s) => !s.admission_number);
      addCheck(noAdmission.length === 0, {
        id: 'admission_numbers',
        title: `${noAdmission.length} student${noAdmission.length === 1 ? '' : 's'} missing an admission number`,
        why: 'Parents need the admission number to claim their child on the parent portal.',
        severity: 'high',
        route: '/admin/students',
      });

      const noDob = students.filter((s) => !s.date_of_birth);
      addCheck(noDob.length === 0, {
        id: 'student_dob',
        title: `${noDob.length} student${noDob.length === 1 ? '' : 's'} missing a date of birth`,
        why: 'Parents also need the date of birth to verify and claim their child.',
        severity: 'high',
        route: '/admin/students',
      });
    }

    // Fee structure
    addCheck(fees.length > 0, {
      id: 'fees',
      title: 'Configure your fee structure',
      why: "Parents can't see what to pay until you set up fee types and amounts per term.",
      severity: 'high',
      route: '/admin/fee-structure',
    });

    // Subjects
    addCheck(subjects.length > 0, {
      id: 'subjects',
      title: 'Create subjects',
      why: 'Grades are recorded per subject — add them so teachers can enter scores.',
      severity: 'medium',
      route: '/admin/subjects',
    });

    // Grading config
    addCheck(gradingConfigs.length > 0, {
      id: 'grading_config',
      title: 'Review your grading scale',
      why: "Customize CA/exam weights and grade bands to match your school's grading policy.",
      severity: 'low',
      route: '/admin/grades',
    });

    // Attendance geo-fence config
    addCheck(attendanceConfigs.length > 0, {
      id: 'attendance_config',
      title: 'Set up teacher attendance geo-fence',
      why: 'Enables GPS-based teacher clock-in so attendance is verified on school grounds.',
      severity: 'low',
      route: '/admin/teacher-attendance-config',
    });

    // Soft checks (don't count toward the score, just surfaced if present)
    const unassignedClasses = classes.filter((c) => !c.teacher_id);
    if (classes.length > 0 && unassignedClasses.length > 0) {
      gaps.push({
        id: 'unassigned_classes',
        title: `${unassignedClasses.length} class${unassignedClasses.length === 1 ? '' : 'es'} without a teacher`,
        why: 'Assign a teacher to each class so attendance and grades are handled.',
        severity: 'medium',
        route: '/admin/classes',
      });
    }

    const studentsWithoutClass = students.filter((s) => !s.class_id);
    if (students.length > 0 && studentsWithoutClass.length > 0) {
      gaps.push({
        id: 'students_without_class',
        title: `${studentsWithoutClass.length} student${studentsWithoutClass.length === 1 ? '' : 's'} not assigned to a class`,
        why: 'Students must be in a class for attendance and grades to work.',
        severity: 'medium',
        route: '/admin/students',
      });
    }

    const score = totalChecks > 0 ? Math.round((completed / totalChecks) * 100) : 100;

    const severityOrder = { high: 0, medium: 1, low: 2 };
    gaps.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

    return Response.json({
      score,
      completed,
      total: totalChecks,
      gaps,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}