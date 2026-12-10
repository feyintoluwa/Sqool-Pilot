export function normalizeDepartmentCode(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function normalizeSubjectKey(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function buildEnrollmentKey({ studentId, classId, academicYearId, term, subjectName }) {
  return [
    String(studentId || "").trim(),
    String(classId || "").trim(),
    String(academicYearId || "default").trim(),
    String(term || "term_1").trim(),
    normalizeSubjectKey(subjectName),
  ].join("::");
}

/**
 * Determines whether a class is Senior Secondary (requiring department-based subject allocation).
 * Explicit `cls.uses_departments` boolean always takes precedence.
 * Otherwise inferred from Nigerian & international senior secondary naming (SS1-SS3, SSS1-SSS3, Year 10-12, Grade 10-12),
 * while explicitly excluding Nursery, Primary, KG, and Junior Secondary (JSS1-JSS3 / Basic 7-9 / Year 7-9 / Grade 7-9).
 */
export function isSeniorSecondaryClass(cls) {
  if (!cls) return false;
  if (typeof cls.uses_departments === "boolean") {
    return cls.uses_departments;
  }
  const raw = String(cls.name || "").trim();
  if (!raw) return false;

  // Exclude Nursery, Primary, KG, and Junior Secondary explicitly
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

  // Match SS1-SS3, SSS1-SSS3, Senior Secondary, Year 10-13, Grade 10-12
  if (
    /\b(SSS?\s*[1-3][A-Z]?|SSS\b|SENIOR\s*SECONDARY|(YEAR|GRADE)\s*1[0-3][A-Z]?)\b/i.test(raw)
  ) {
    return true;
  }

  return false;
}

/**
 * Classifies a Subject record into "compulsory" | "department" | "elective".
 * Ensures department-specific subjects remain strictly separate from compulsory class subjects.
 */
export function classifySubject(subject) {
  if (!subject) return "compulsory";
  if (subject.category === "elective") return "elective";
  const deptCodes = Array.isArray(subject.department_codes)
    ? subject.department_codes.map(normalizeDepartmentCode).filter(Boolean)
    : [];
  if (subject.category === "department" || (subject.is_compulsory === false && deptCodes.length > 0)) {
    return "department";
  }
  if (subject.category === "compulsory") return "compulsory";
  if (deptCodes.length > 0) return "department";
  return "compulsory";
}

/**
 * Computes the baseline auto-allocated subjects for a student in their class
 * BEFORE applying per-student manual overrides (`StudentSubjectEnrollment`).
 */
export function getBaselineSubjectsForStudent({ student, cls, classSubjects = [] }) {
  const senior = isSeniorSecondaryClass(cls);
  const deptCode = normalizeDepartmentCode(student?.department);
  const needsDepartmentReview = Boolean(senior && !deptCode);

  const seen = new Set();
  const allocated = [];

  for (const subj of classSubjects) {
    const key = normalizeSubjectKey(subj?.name);
    if (!key || seen.has(key)) continue;
    const cat = classifySubject(subj);

    if (!senior) {
      // Nursery, Primary, and Junior Secondary: all non-elective class subjects are shared
      if (cat !== "elective") {
        seen.add(key);
        allocated.push({
          subject_id: subj.id || "",
          subject_name: subj.name.trim(),
          subject_key: key,
          allocation_source: "compulsory",
          department_code: "",
          teacher_id: subj.teacher_id || "",
        });
      }
      continue;
    }

    // Senior Secondary: compulsory subjects + matching department subjects
    if (cat === "compulsory") {
      seen.add(key);
      allocated.push({
        subject_id: subj.id || "",
        subject_name: subj.name.trim(),
        subject_key: key,
        allocation_source: "compulsory",
        department_code: "",
        teacher_id: subj.teacher_id || "",
      });
    } else if (cat === "department" && deptCode) {
      const codes = (subj.department_codes || []).map(normalizeDepartmentCode);
      if (codes.includes(deptCode)) {
        seen.add(key);
        allocated.push({
          subject_id: subj.id || "",
          subject_name: subj.name.trim(),
          subject_key: key,
          allocation_source: "department",
          department_code: deptCode,
          teacher_id: subj.teacher_id || "",
        });
      }
    }
  }

  return {
    isSeniorSecondary: senior,
    departmentCode: deptCode,
    needsDepartmentReview,
    subjects: allocated,
  };
}

/**
 * Resolves the authoritative list of enrolled subjects for one student in a given
 * `(classId, academicYearId, term)`.
 *
 * - Combines baseline allocation (compulsory + student's department) with explicit
 *   `StudentSubjectEnrollment` records for that term.
 * - If `freezeToExplicitSnapshot` is true (e.g. locked/published historical term that already
 *   has explicit enrollment rows), uses strictly the non-excluded explicit enrollment snapshot
 *   so future curriculum edits never alter past term results.
 * - Deduplicates strictly by normalized subject name.
 */
export function resolveStudentEnrolledSubjects({
  student,
  cls,
  classSubjects = [],
  enrollments = [],
  academicYearId = "",
  term = "term_1",
  freezeToExplicitSnapshot = false,
}) {
  const baseline = getBaselineSubjectsForStudent({ student, cls, classSubjects });
  const targetYear = String(academicYearId || "").trim();

  const matchingRows = (enrollments || []).filter((row) => {
    if (row.student_id !== student?.id) return false;
    if (cls?.id && row.class_id && row.class_id !== cls.id) return false;
    if (term && row.term && row.term !== term) return false;
    if (targetYear && row.academic_year_id && row.academic_year_id !== "default") {
      return row.academic_year_id === targetYear;
    }
    return true;
  });

  const activeExplicit = matchingRows.filter((r) => !r.is_excluded);
  const excludedKeys = new Set(
    matchingRows.filter((r) => r.is_excluded).map((r) => normalizeSubjectKey(r.subject_name))
  );

  const byKey = new Map();
  const classSubjectByKey = new Map(
    classSubjects.map((s) => [normalizeSubjectKey(s.name), s])
  );

  if (freezeToExplicitSnapshot && activeExplicit.length > 0) {
    activeExplicit.forEach((row) => {
      const k = normalizeSubjectKey(row.subject_name);
      if (!k || excludedKeys.has(k) || byKey.has(k)) return;
      const catalogSubj = classSubjectByKey.get(k);
      byKey.set(k, {
        enrollment_id: row.id,
        subject_id: row.subject_id || catalogSubj?.id || "",
        subject_name: (row.subject_name || catalogSubj?.name || "").trim(),
        subject_key: k,
        allocation_source: row.allocation_source || "compulsory",
        department_code: row.department_code || "",
        teacher_id: catalogSubj?.teacher_id || "",
      });
    });
  } else {
    // Start with baseline (minus manually excluded subjects)
    baseline.subjects.forEach((item) => {
      if (excludedKeys.has(item.subject_key)) return;
      byKey.set(item.subject_key, item);
    });

    // Layer explicit enrollments (manual additions or persisted term allocations)
    const currentDept = baseline.departmentCode;
    activeExplicit.forEach((row) => {
      const k = normalizeSubjectKey(row.subject_name);
      if (!k || excludedKeys.has(k)) return;

      // If student switched departments in an open term, ignore stale department-allocated rows from old department
      if (
        row.allocation_source === "department" &&
        row.department_code &&
        normalizeDepartmentCode(row.department_code) !== currentDept
      ) {
        return;
      }

      const existing = byKey.get(k);
      const catalogSubj = classSubjectByKey.get(k);
      byKey.set(k, {
        enrollment_id: row.id,
        subject_id: row.subject_id || existing?.subject_id || catalogSubj?.id || "",
        subject_name: (existing?.subject_name || row.subject_name || catalogSubj?.name || "").trim(),
        subject_key: k,
        allocation_source: existing?.allocation_source || row.allocation_source || "manual",
        department_code: row.department_code || existing?.department_code || "",
        teacher_id: existing?.teacher_id || catalogSubj?.teacher_id || "",
      });
    });
  }

  return {
    isSeniorSecondary: baseline.isSeniorSecondary,
    departmentCode: baseline.departmentCode,
    needsDepartmentReview: baseline.needsDepartmentReview,
    subjects: Array.from(byKey.values()),
    excludedSubjectKeys: Array.from(excludedKeys),
    hasExplicitRecords: matchingRows.length > 0,
  };
}

/**
 * Filters a class's active students down to ONLY those enrolled in `subjectName`
 * for `(classId, academicYearId, term)`.
 */
export function resolveEnrolledStudentsForSubject({
  students = [],
  cls,
  subjectName,
  classSubjects = [],
  enrollments = [],
  academicYearId = "",
  term = "term_1",
}) {
  const targetKey = normalizeSubjectKey(subjectName);
  if (!targetKey) return { enrolledStudents: [], unassignedDeptStudents: [] };

  const enrolledStudents = [];
  const unassignedDeptStudents = [];

  for (const student of students) {
    if (["inactive", "transferred", "graduated"].includes(student.status)) continue;
    const resolved = resolveStudentEnrolledSubjects({
      student,
      cls,
      classSubjects,
      enrollments,
      academicYearId,
      term,
    });
    if (resolved.needsDepartmentReview) {
      unassignedDeptStudents.push(student);
    }
    if (resolved.subjects.some((s) => s.subject_key === targetKey)) {
      enrolledStudents.push(student);
    }
  }

  return { enrolledStudents, unassignedDeptStudents };
}

/**
 * Synchronizes explicit `StudentSubjectEnrollment` records in Base44 for one student
 * in a specific `(classId, academicYearId, term)` without modifying historical terms
 * or locked/published GradeEntries.
 *
 * Preserves manual additions (`allocation_source === "manual"`) and manual drops (`is_excluded === true`),
 * removes stale auto-department rows if the student's department changed, and prevents duplicates.
 */
export async function syncStudentTermEnrollments({
  base44,
  schoolId,
  student,
  cls,
  classSubjects = [],
  academicYearId = "default",
  term = "term_1",
  resetManualOverrides = false,
}) {
  if (!schoolId || !student?.id || !cls?.id) return [];
  const yearKey = String(academicYearId || "default").trim() || "default";

  const existingRaw = await base44.entities.StudentSubjectEnrollment.filter({
    school_id: schoolId,
    student_id: student.id,
    class_id: cls.id,
    academic_year_id: yearKey,
    term,
  });
  const existing = Array.isArray(existingRaw) ? existingRaw : existingRaw?.items || [];

  const baseline = getBaselineSubjectsForStudent({ student, cls, classSubjects });
  const baselineByKey = new Map(baseline.subjects.map((s) => [s.subject_key, s]));

  // Deduplicate any pre-existing rows by subject_key & clean stale department allocations
  const seenExistingKeys = new Set();
  const toDeleteIds = [];
  const keptByKey = new Map();

  for (const row of existing) {
    const k = normalizeSubjectKey(row.subject_name);
    if (!k || seenExistingKeys.has(k)) {
      if (row.id) toDeleteIds.push(row.id);
      continue;
    }
    if (resetManualOverrides) {
      seenExistingKeys.add(k);
      if (row.id) toDeleteIds.push(row.id);
      continue;
    }

    // If auto-allocated from a previous department or removed from curriculum, prune it
    if (
      !row.is_excluded &&
      (row.allocation_source === "department" || row.allocation_source === "compulsory") &&
      !baselineByKey.has(k)
    ) {
      if (row.id) toDeleteIds.push(row.id);
      continue;
    }

    seenExistingKeys.add(k);
    keptByKey.set(k, row);
  }

  if (toDeleteIds.length > 0) {
    await Promise.all(
      toDeleteIds.map((id) => base44.entities.StudentSubjectEnrollment.delete(id).catch(() => {}))
    );
  }

  const toCreate = [];
  for (const [k, baseSubj] of baselineByKey.entries()) {
    const existingRow = keptByKey.get(k);
    if (existingRow) {
      // Respect manual exclusion (`is_excluded === true`)
      continue;
    }
    toCreate.push({
      school_id: schoolId,
      student_id: student.id,
      class_id: cls.id,
      academic_year_id: yearKey,
      term,
      subject_id: baseSubj.subject_id || "",
      subject_name: baseSubj.subject_name,
      enrollment_key: buildEnrollmentKey({
        studentId: student.id,
        classId: cls.id,
        academicYearId: yearKey,
        term,
        subjectName: baseSubj.subject_name,
      }),
      allocation_source: baseSubj.allocation_source,
      department_code: baseSubj.department_code || "",
      is_excluded: false,
    });
  }

  if (toCreate.length > 0) {
    await base44.entities.StudentSubjectEnrollment.bulkCreate(toCreate);
  }

  const finalRaw = await base44.entities.StudentSubjectEnrollment.filter({
    school_id: schoolId,
    student_id: student.id,
    class_id: cls.id,
    academic_year_id: yearKey,
    term,
  });
  return Array.isArray(finalRaw) ? finalRaw : finalRaw?.items || [];
}
