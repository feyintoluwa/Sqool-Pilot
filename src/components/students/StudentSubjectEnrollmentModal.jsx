import { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSchoolDepartments, departmentLabel, normalizeDepartmentCode } from "@/lib/departments";
import {
  isSeniorSecondaryClass,
  classifySubject,
  normalizeSubjectKey,
  buildEnrollmentKey,
  resolveStudentEnrolledSubjects,
  syncStudentTermEnrollments,
} from "@/lib/subjectEnrollment";

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

export default function StudentSubjectEnrollmentModal({
  open,
  onClose,
  student,
  schoolId,
  classes = [],
  defaultAcademicYearId = "",
  defaultTerm = "term_1",
}) {
  const qc = useQueryClient();
  const { departments } = useSchoolDepartments(schoolId);

  const [academicYearId, setAcademicYearId] = useState(defaultAcademicYearId);
  const [term, setTerm] = useState(defaultTerm || "term_1");
  const [customSubjectInput, setCustomSubjectInput] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [deptSaving, setDeptSaving] = useState(false);

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.AcademicYear.filter({ school_id: schoolId }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: Boolean(open && schoolId),
  });

  useEffect(() => {
    if (!academicYearId && academicYears.length > 0) {
      const curr = academicYears.find((y) => y.is_current) || academicYears[0];
      if (curr?.id) setAcademicYearId(curr.id);
    }
  }, [academicYears, academicYearId]);

  const studentClass = useMemo(
    () => classes.find((c) => c.id === student?.class_id) || null,
    [classes, student?.class_id]
  );

  const effectiveYearId = academicYearId || "default";

  const { data: classSubjects = [] } = useQuery({
    queryKey: ["class-subjects", schoolId, student?.class_id],
    queryFn: () =>
      base44.entities.Subject.filter({
        school_id: schoolId,
        class_id: student.class_id,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(open && schoolId && student?.class_id),
  });

  const { data: termEnrollments = [], refetch: refetchEnrollments } = useQuery({
    queryKey: ["student-subject-enrollments", schoolId, student?.id, student?.class_id, effectiveYearId, term],
    queryFn: () =>
      base44.entities.StudentSubjectEnrollment.filter({
        school_id: schoolId,
        student_id: student.id,
        class_id: student.class_id,
        academic_year_id: effectiveYearId,
        term,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(open && schoolId && student?.id && student?.class_id),
  });

  const resolved = useMemo(
    () =>
      resolveStudentEnrolledSubjects({
        student,
        cls: studentClass,
        classSubjects,
        enrollments: termEnrollments,
        academicYearId: effectiveYearId,
        term,
      }),
    [student, studentClass, classSubjects, termEnrollments, effectiveYearId, term]
  );

  const enrolledKeySet = useMemo(
    () => new Set(resolved.subjects.map((s) => s.subject_key)),
    [resolved.subjects]
  );

  // Build unified catalog of all subjects in this class + any manual subjects already enrolled
  const allSubjectRows = useMemo(() => {
    const map = new Map();
    classSubjects.forEach((s) => {
      const k = normalizeSubjectKey(s.name);
      if (!k || map.has(k)) return;
      const cat = classifySubject(s);
      map.set(k, {
        key: k,
        subject_id: s.id,
        name: s.name.trim(),
        category: cat,
        department_codes: Array.isArray(s.department_codes) ? s.department_codes : [],
      });
    });

    resolved.subjects.forEach((s) => {
      if (map.has(s.subject_key)) return;
      map.set(s.subject_key, {
        key: s.subject_key,
        subject_id: s.subject_id || "",
        name: s.subject_name,
        category: s.allocation_source === "manual" ? "elective" : s.allocation_source,
        department_codes: s.department_code ? [s.department_code] : [],
      });
    });

    return Array.from(map.values()).sort((a, b) => {
      const order = { compulsory: 0, department: 1, elective: 2 };
      const oa = order[a.category] ?? 2;
      const ob = order[b.category] ?? 2;
      if (oa !== ob) return oa - ob;
      return a.name.localeCompare(b.name);
    });
  }, [classSubjects, resolved.subjects]);

  const invalidateAll = () => {
    refetchEnrollments();
    qc.invalidateQueries({ queryKey: ["student-subject-enrollments"] });
    qc.invalidateQueries({ queryKey: ["class-subject-enrollments"] });
    qc.invalidateQueries({ queryKey: ["students"] });
    qc.invalidateQueries({ queryKey: ["student-profile", student?.id] });
  };

  const handleAssignDepartment = async (newDeptCode) => {
    if (!student?.id || !studentClass?.id) return;
    setDeptSaving(true);
    try {
      const normalized = normalizeDepartmentCode(newDeptCode);
      await base44.entities.Student.update(student.id, { department: normalized });
      const updatedStudent = { ...student, department: normalized };
      await syncStudentTermEnrollments({
        base44,
        schoolId,
        student: updatedStudent,
        cls: studentClass,
        classSubjects,
        academicYearId: effectiveYearId,
        term,
      });
      invalidateAll();
      toast.success(
        normalized
          ? `Assigned to ${departmentLabel(normalized, departments)} & allocated subjects`
          : "Department cleared"
      );
    } catch (err) {
      toast.error(err?.message || "Could not update department.");
    } finally {
      setDeptSaving(false);
    }
  };

  const handleToggleSubject = async (subjRow, currentlyEnrolled) => {
    if (!student?.id || !studentClass?.id) return;
    setBusyKey(subjRow.key);
    try {
      // Ensure baseline explicit records exist first for this term so toggling is deterministic
      const synced = await syncStudentTermEnrollments({
        base44,
        schoolId,
        student,
        cls: studentClass,
        classSubjects,
        academicYearId: effectiveYearId,
        term,
      });

      const matching = synced.filter(
        (r) => normalizeSubjectKey(r.subject_name) === subjRow.key
      );

      if (currentlyEnrolled) {
        // Drop subject for this student in this term
        if (matching.length > 0) {
          const primary = matching[0];
          if (primary.allocation_source === "manual") {
            await base44.entities.StudentSubjectEnrollment.delete(primary.id);
          } else {
            await base44.entities.StudentSubjectEnrollment.update(primary.id, {
              is_excluded: true,
            });
          }
          // Clean up any extra duplicates if present
          for (const extra of matching.slice(1)) {
            await base44.entities.StudentSubjectEnrollment.delete(extra.id);
          }
        } else {
          await base44.entities.StudentSubjectEnrollment.create({
            school_id: schoolId,
            student_id: student.id,
            class_id: studentClass.id,
            academic_year_id: effectiveYearId,
            term,
            subject_id: subjRow.subject_id || "",
            subject_name: subjRow.name,
            enrollment_key: buildEnrollmentKey({
              studentId: student.id,
              classId: studentClass.id,
              academicYearId: effectiveYearId,
              term,
              subjectName: subjRow.name,
            }),
            allocation_source: "manual",
            department_code: "",
            is_excluded: true,
          });
        }
        toast.success(`Removed ${subjRow.name} for this term`);
      } else {
        // Enroll subject for this student in this term
        if (matching.length > 0) {
          await base44.entities.StudentSubjectEnrollment.update(matching[0].id, {
            is_excluded: false,
          });
        } else {
          await base44.entities.StudentSubjectEnrollment.create({
            school_id: schoolId,
            student_id: student.id,
            class_id: studentClass.id,
            academic_year_id: effectiveYearId,
            term,
            subject_id: subjRow.subject_id || "",
            subject_name: subjRow.name,
            enrollment_key: buildEnrollmentKey({
              studentId: student.id,
              classId: studentClass.id,
              academicYearId: effectiveYearId,
              term,
              subjectName: subjRow.name,
            }),
            allocation_source: "manual",
            department_code: normalizeDepartmentCode(student.department),
            is_excluded: false,
          });
        }
        toast.success(`Enrolled in ${subjRow.name}`);
      }

      invalidateAll();
    } catch (err) {
      toast.error(err?.message || "Could not update subject enrollment.");
    } finally {
      setBusyKey("");
    }
  };

  const handleAddCustomSubject = async () => {
    const trimmed = customSubjectInput.trim();
    if (!trimmed || !student?.id || !studentClass?.id) return;
    const key = normalizeSubjectKey(trimmed);
    if (enrolledKeySet.has(key)) {
      toast.error(`"${trimmed}" is already enrolled for this student.`);
      return;
    }
    setBusyKey("__custom__");
    try {
      await handleToggleSubject(
        { key, subject_id: "", name: trimmed, category: "elective", department_codes: [] },
        false
      );
      setCustomSubjectInput("");
    } finally {
      setBusyKey("");
    }
  };

  const handleResetToDefaults = async () => {
    if (!student?.id || !studentClass?.id) return;
    setBusyKey("__reset__");
    try {
      await syncStudentTermEnrollments({
        base44,
        schoolId,
        student,
        cls: studentClass,
        classSubjects,
        academicYearId: effectiveYearId,
        term,
        resetManualOverrides: true,
      });
      invalidateAll();
      toast.success("Reset to class compulsory & department subjects for this term");
    } catch (err) {
      toast.error(err?.message || "Could not reset enrollments.");
    } finally {
      setBusyKey("");
    }
  };

  if (!student) return null;

  const isSenior = isSeniorSecondaryClass(studentClass);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-none border-[#C3C6D7]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-bold">
            Subject Enrollment — {student.full_name}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 pt-1">
          {/* Session & Term Scope Notice */}
          <div className="border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]">
                Class: <strong>{studentClass?.name || "Unassigned"}</strong> ·{" "}
                {isSenior ? "Senior Secondary" : "General / Non-Departmental"}
              </span>
              <span className="text-[12px] font-semibold text-[#0A52D4]">
                {resolved.subjects.length} enrolled subject
                {resolved.subjects.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                aria-label="Academic session"
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
                className="border border-[#C3C6D7] bg-white dark:bg-[#1D1F27] px-2.5 py-2 text-[13px] font-medium rounded-none"
              >
                {academicYears.length === 0 ? (
                  <option value="">Current Session</option>
                ) : (
                  academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      Session: {y.name} {y.is_current ? "(Current)" : ""}
                    </option>
                  ))
                )}
              </select>

              <select
                aria-label="Term"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="border border-[#C3C6D7] bg-white dark:bg-[#1D1F27] px-2.5 py-2 text-[13px] font-medium rounded-none"
              >
                {TERMS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
              Changes apply only to the selected session and term and never modify historical term results.
            </p>
          </div>

          {/* Senior Secondary Department Selector */}
          {isSenior && (
            <div className="border border-[#C3C6D7] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]">
                  Academic Department
                </span>
                {!student.department && (
                  <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#78350F] text-[11px] font-semibold">
                    Needs Department Assignment
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {departments.map((d) => {
                  const active = normalizeDepartmentCode(student.department) === d.code;
                  return (
                    <button
                      key={d.code}
                      type="button"
                      disabled={deptSaving}
                      onClick={() => handleAssignDepartment(d.code)}
                      className={`px-3 py-1.5 border text-[12px] font-semibold rounded-none transition-colors ${
                        active
                          ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                          : "bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] border-[#C3C6D7] hover:bg-[#F3F3FE]"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subject Checklist */}
          {!studentClass ? (
            <div className="border border-[#C3C6D7] p-6 text-center text-[13px] text-[#434654]">
              Assign this student to a class first to manage subject enrollments.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]">
                  Class &amp; Department Subjects
                </span>
                <button
                  type="button"
                  disabled={busyKey === "__reset__"}
                  onClick={handleResetToDefaults}
                  className="text-[12px] font-semibold text-[#0A52D4] hover:underline disabled:opacity-50"
                >
                  {busyKey === "__reset__" ? "Resetting…" : "Reset to defaults"}
                </button>
              </div>

              {allSubjectRows.length === 0 ? (
                <div className="border border-[#C3C6D7] p-5 text-center text-[13px] text-[#434654]">
                  No subjects have been added to {studentClass.name} yet. Add subjects in Departments &amp; Subjects or add a manual subject below.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] border border-[#C3C6D7] max-h-72 overflow-y-auto scrollbar-thin">
                  {allSubjectRows.map((row) => {
                    const isEnrolled = enrolledKeySet.has(row.key);
                    const isRowBusy = busyKey === row.key;
                    const deptNames = (row.department_codes || [])
                      .map((c) => departmentLabel(c, departments))
                      .filter(Boolean)
                      .join(", ");

                    return (
                      <li
                        key={row.key}
                        className="px-3 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-[#1D1F27]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                            {row.name}
                          </p>
                          <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                            {row.category === "compulsory"
                              ? "Compulsory (All class students)"
                              : row.category === "department"
                                ? `Department: ${deptNames || "Assigned"}`
                                : "Manual / Elective"}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleToggleSubject(row, isEnrolled)}
                          className={`px-3 py-1.5 text-[12px] font-semibold rounded-none border transition-colors shrink-0 ${
                            isEnrolled
                              ? "bg-[#DCFCE7] text-[#14532D] border-[#15803D]/30 hover:bg-[#FFDAD6] hover:text-[#93000A]"
                              : "bg-[#F3F3FE] text-[#434654] border-[#C3C6D7] hover:bg-[#0A52D4] hover:text-white"
                          }`}
                        >
                          {isRowBusy ? "Saving…" : isEnrolled ? "Enrolled ✓" : "Add +"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Manual Extra Subject Entry */}
              <div className="flex items-stretch gap-2">
                <input
                  type="text"
                  value={customSubjectInput}
                  onChange={(e) => setCustomSubjectInput(e.target.value)}
                  placeholder="Add additional elective subject for this student…"
                  className="flex-1 border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] rounded-none focus:outline-none focus:border-[#0A52D4]"
                />
                <button
                  type="button"
                  disabled={!customSubjectInput.trim() || Boolean(busyKey)}
                  onClick={handleAddCustomSubject}
                  className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#C3C6D7] bg-white dark:bg-[#191B23] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE]"
            >
              Done
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
