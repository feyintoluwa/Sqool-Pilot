// Shared backend subject enrollment & comparable ranking engine
// Mirrors src/lib/subjectEnrollment.js so server-side result processing and report cards
// enforce the exact same department & compulsory subject allocation rules.

export function normalizeDepartmentCode(raw: unknown): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function normalizeSubjectKey(name: unknown): string {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function isSeniorSecondaryClass(cls: any): boolean {
  if (!cls) return false;
  if (typeof cls.uses_departments === "boolean") {
    return cls.uses_departments;
  }
  const raw = String(cls.name || "").trim();
  if (!raw) return false;

  if (
    /\b(NURSERY|PRIMARY|PRI|KG|KINDERGARTEN|CRECHE|PLAYGROUP|JSS|JS\s*[1-3]|JUNIOR\s*SECONDARY|BASIC\s*[1-9])\b/i.test(
      raw
    )
  ) {
    return false;
  }
  if (/\b(YEAR|GRADE)\s*[1-9]\b/i.test(raw)) {
    return false;
  }
  if (
    /\b(SSS?\s*[1-3][A-Z]?|SSS\b|SENIOR\s*SECONDARY|(YEAR|GRADE)\s*1[0-3][A-Z]?)\b/i.test(raw)
  ) {
    return true;
  }
  return false;
}

export function classifySubject(subject: any): "compulsory" | "department" | "elective" {
  if (!subject) return "compulsory";
  if (subject.category === "elective") return "elective";
  const deptCodes = Array.isArray(subject.department_codes)
    ? subject.department_codes.map(normalizeDepartmentCode).filter(Boolean)
    : [];
  if (
    subject.category === "department" ||
    (subject.is_compulsory === false && deptCodes.length > 0)
  ) {
    return "department";
  }
  if (subject.category === "compulsory") return "compulsory";
  if (deptCodes.length > 0) return "department";
  return "compulsory";
}

export interface EnrolledSubjectItem {
  subject_id: string;
  subject_name: string;
  subject_key: string;
  allocation_source: string;
  department_code: string;
  teacher_id: string;
}

export function resolveStudentEnrolledSubjectsServer(params: {
  student: any;
  cls: any;
  classSubjects: any[];
  enrollments: any[];
  academicYearId?: string | null;
  term: string;
  existingStudentGrades?: any[];
  freezeToExplicitSnapshot?: boolean;
}) {
  const {
    student,
    cls,
    classSubjects = [],
    enrollments = [],
    academicYearId = "",
    term,
    existingStudentGrades = [],
    freezeToExplicitSnapshot = false,
  } = params;

  const senior = isSeniorSecondaryClass(cls);
  const deptCode = normalizeDepartmentCode(student?.department);
  const needsDepartmentReview = Boolean(senior && !deptCode);

  const baseline: EnrolledSubjectItem[] = [];
  const seenBase = new Set<string>();

  for (const subj of classSubjects) {
    const key = normalizeSubjectKey(subj?.name);
    if (!key || seenBase.has(key)) continue;
    const cat = classifySubject(subj);

    if (!senior) {
      if (cat !== "elective") {
        seenBase.add(key);
        baseline.push({
          subject_id: subj.id || "",
          subject_name: String(subj.name).trim(),
          subject_key: key,
          allocation_source: "compulsory",
          department_code: "",
          teacher_id: subj.teacher_id || "",
        });
      }
      continue;
    }

    if (cat === "compulsory") {
      seenBase.add(key);
      baseline.push({
        subject_id: subj.id || "",
        subject_name: String(subj.name).trim(),
        subject_key: key,
        allocation_source: "compulsory",
        department_code: "",
        teacher_id: subj.teacher_id || "",
      });
    } else if (cat === "department" && deptCode) {
      const codes = (subj.department_codes || []).map(normalizeDepartmentCode);
      if (codes.includes(deptCode)) {
        seenBase.add(key);
        baseline.push({
          subject_id: subj.id || "",
          subject_name: String(subj.name).trim(),
          subject_key: key,
          allocation_source: "department",
          department_code: deptCode,
          teacher_id: subj.teacher_id || "",
        });
      }
    }
  }

  const targetYear = String(academicYearId || "").trim();
  const matchingRows = enrollments.filter((row) => {
    if (row.student_id !== student?.id) return false;
    if (cls?.id && row.class_id && row.class_id !== cls.id) return false;
    if (term && row.term && row.term !== term) return false;
    if (targetYear && row.academic_year_id && row.academic_year_id !== "default") {
      return row.academic_year_id === targetYear;
    }
    return true;
  });

  const activeExplicit = matchingRows.filter((r) => !r.is_excluded);
  const excludedKeys = new Set<string>(
    matchingRows.filter((r) => r.is_excluded).map((r) => normalizeSubjectKey(r.subject_name))
  );

  const classSubjectByKey = new Map(
    classSubjects.map((s) => [normalizeSubjectKey(s.name), s])
  );
  const byKey = new Map<string, EnrolledSubjectItem>();

  if (freezeToExplicitSnapshot && activeExplicit.length > 0) {
    for (const row of activeExplicit) {
      const k = normalizeSubjectKey(row.subject_name);
      if (!k || excludedKeys.has(k) || byKey.has(k)) continue;
      const catSubj = classSubjectByKey.get(k);
      byKey.set(k, {
        subject_id: row.subject_id || catSubj?.id || "",
        subject_name: String(row.subject_name || catSubj?.name || "").trim(),
        subject_key: k,
        allocation_source: row.allocation_source || "compulsory",
        department_code: row.department_code || "",
        teacher_id: catSubj?.teacher_id || "",
      });
    }
  } else {
    for (const item of baseline) {
      if (excludedKeys.has(item.subject_key)) continue;
      byKey.set(item.subject_key, item);
    }

    for (const row of activeExplicit) {
      const k = normalizeSubjectKey(row.subject_name);
      if (!k || excludedKeys.has(k)) continue;
      if (
        row.allocation_source === "department" &&
        row.department_code &&
        normalizeDepartmentCode(row.department_code) !== deptCode
      ) {
        continue;
      }
      const existing = byKey.get(k);
      const catSubj = classSubjectByKey.get(k);
      byKey.set(k, {
        subject_id: row.subject_id || existing?.subject_id || catSubj?.id || "",
        subject_name: String(
          existing?.subject_name || row.subject_name || catSubj?.name || ""
        ).trim(),
        subject_key: k,
        allocation_source: existing?.allocation_source || row.allocation_source || "manual",
        department_code: row.department_code || existing?.department_code || "",
        teacher_id: existing?.teacher_id || catSubj?.teacher_id || "",
      });
    }
  }

  // Backward compatibility: if the school has NO Subject catalog configured for this class yet
  // (legacy historical grades before Subject records existed), fall back to the student's own recorded GradeEntries
  if (byKey.size === 0 && classSubjects.length === 0 && existingStudentGrades.length > 0) {
    for (const g of existingStudentGrades) {
      const k = normalizeSubjectKey(g.subject);
      if (!k || excludedKeys.has(k) || byKey.has(k)) continue;
      byKey.set(k, {
        subject_id: "",
        subject_name: String(g.subject).trim(),
        subject_key: k,
        allocation_source: "compulsory",
        department_code: "",
        teacher_id: g.teacher_id || "",
      });
    }
  }

  return {
    isSeniorSecondary: senior,
    departmentCode: deptCode,
    needsDepartmentReview,
    subjects: Array.from(byKey.values()),
    subjectKeysSet: new Set(byKey.keys()),
    combinationSignature: Array.from(byKey.keys()).sort().join("|"),
  };
}

/**
 * Computes comparable class/cohort position and average without penalizing students
 * for subjects outside their enrollment.
 */
export function computeComparableRanking(params: {
  targetStudentId: string;
  cls: any;
  classStudents: any[];
  classSubjects: any[];
  classEnrollments: any[];
  classGrades: any[];
  academicYearId?: string | null;
  term: string;
  rankingPolicy?: string;
}) {
  const {
    targetStudentId,
    cls,
    classStudents,
    classSubjects,
    classEnrollments,
    classGrades,
    academicYearId,
    term,
    rankingPolicy = "department_average",
  } = params;

  const senior = isSeniorSecondaryClass(cls);
  const gradesByStudent = new Map<string, any[]>();
  for (const g of classGrades) {
    if (!g.student_id) continue;
    if (!gradesByStudent.has(g.student_id)) gradesByStudent.set(g.student_id, []);
    gradesByStudent.get(g.student_id)!.push(g);
  }

  interface CandidateMetric {
    studentId: string;
    departmentCode: string;
    combinationSignature: string;
    enrolledCount: number;
    gradedCount: number;
    isComplete: boolean;
    totalMarks: number;
    average: number;
  }

  const metrics = new Map<string, CandidateMetric>();

  // Include all active students in the class (plus any student with grades in this class/term)
  const candidateMap = new Map<string, any>();
  for (const s of classStudents) {
    if (!["inactive", "transferred", "graduated"].includes(s.status) || s.id === targetStudentId) {
      candidateMap.set(s.id, s);
    }
  }

  for (const [sid, studentObj] of candidateMap.entries()) {
    const sGrades = gradesByStudent.get(sid) || [];
    const hasLocked = sGrades.some((g) => g.is_locked || g.report_published);
    const resolved = resolveStudentEnrolledSubjectsServer({
      student: studentObj,
      cls,
      classSubjects,
      enrollments: classEnrollments,
      academicYearId,
      term,
      existingStudentGrades: sGrades,
      freezeToExplicitSnapshot: hasLocked,
    });

    // Only keep grades for subjects this student is actually enrolled in!
    const validGradesBySubj = new Map<string, number>();
    for (const g of sGrades) {
      const k = normalizeSubjectKey(g.subject);
      if (!resolved.subjectKeysSet.has(k)) continue; // Exclude unoffered subjects!
      if (validGradesBySubj.has(k)) continue;
      const val =
        g.total !== undefined && g.total !== null
          ? Number(g.total) || 0
          : (Number(g.ca1) || 0) + (Number(g.ca2) || 0) + (Number(g.exam) || 0);
      validGradesBySubj.set(k, val);
    }

    const enrolledCount = resolved.subjects.length;
    const gradedCount = validGradesBySubj.size;
    if (enrolledCount === 0 || gradedCount === 0) continue;

    const sum = Array.from(validGradesBySubj.values()).reduce((a, b) => a + b, 0);
    // Average across enrolled subjects when complete, or across enrolled subjects count so missing enrolled subjects aren't rewarded
    const denominator = enrolledCount;
    const avg = Math.round((sum / denominator) * 100) / 100;

    metrics.set(sid, {
      studentId: sid,
      departmentCode: resolved.departmentCode,
      combinationSignature: resolved.combinationSignature,
      enrolledCount,
      gradedCount,
      isComplete: gradedCount >= enrolledCount,
      totalMarks: Math.round(sum * 10) / 10,
      average: avg,
    });
  }

  const target = metrics.get(targetStudentId);
  if (!target || rankingPolicy === "disabled") {
    return {
      position: null,
      cohortSize: candidateMap.size,
      cohortAverage: target ? Math.round(target.average * 10) / 10 : 0,
      rankingScope: "disabled",
    };
  }

  // Select comparable peer group according to school's ranking_policy
  let effectivePolicy = rankingPolicy;
  if (!senior && effectivePolicy === "department_average") {
    effectivePolicy = "class_average";
  }

  let peers = Array.from(metrics.values());
  let rankingScope = "class";

  if (effectivePolicy === "department_average") {
    if (!target.departmentCode) {
      // Unassigned senior secondary student cannot be silently ranked against a guessed department
      return {
        position: null,
        cohortSize: candidateMap.size,
        cohortAverage: Math.round(target.average * 10) / 10,
        rankingScope: "unassigned_department",
      };
    }
    peers = peers.filter((p) => p.departmentCode === target.departmentCode);
    rankingScope = `department:${target.departmentCode}`;
  } else if (effectivePolicy === "cohort_exact_subjects") {
    peers = peers.filter((p) => p.combinationSignature === target.combinationSignature);
    rankingScope = "exact_subject_combination";
  }

  // Sort comparable peers strictly by enrolled-subject average descending (never raw sum!)
  peers.sort((a, b) => b.average - a.average);

  // Standard competition ranking (ties share rank: 1, 2, 2, 4)
  let position = 1;
  for (let i = 0; i < peers.length; i++) {
    if (i > 0 && Math.abs(peers[i].average - peers[i - 1].average) > 0.001) {
      position = i + 1;
    }
    if (peers[i].studentId === targetStudentId) {
      break;
    }
  }

  const cohortAvg =
    peers.length > 0
      ? Math.round((peers.reduce((acc, p) => acc + p.average, 0) / peers.length) * 10) / 10
      : Math.round(target.average * 10) / 10;

  // Cohort size: total active peers in the same scope (e.g. total students in SS2 Science, or total in class)
  let totalScopeStudents = candidateMap.size;
  if (effectivePolicy === "department_average" && target.departmentCode) {
    totalScopeStudents = Array.from(candidateMap.values()).filter(
      (s) => normalizeDepartmentCode(s.department) === target.departmentCode
    ).length;
  } else if (effectivePolicy === "cohort_exact_subjects") {
    totalScopeStudents = peers.length;
  }

  return {
    position,
    cohortSize: Math.max(totalScopeStudents, peers.length),
    cohortAverage: cohortAvg,
    rankingScope,
  };
}
