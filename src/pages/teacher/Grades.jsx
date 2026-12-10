import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, Lock, MessageSquare, AlertTriangle } from "@/lib/icons";
import AppLoader from "@/components/shared/AppLoader";
import PageHeader from "@/components/shared/PageHeader";
import NoClassAssigned from "@/components/teacher/NoClassAssigned";
import AcademicSessionTermFilter from "@/components/grades/AcademicSessionTermFilter";
import { DEFAULT_GRADING_KEY } from "@/lib/reportCardPdf";
import { useSchoolDepartments, departmentLabel } from "@/lib/departments";
import {
  resolveEnrolledStudentsForSubject,
  normalizeSubjectKey,
  classifySubject,
} from "@/lib/subjectEnrollment";
import { toast } from "sonner";

function computeTotal(entry) {
  const total = (Number(entry.ca1) || 0) + (Number(entry.ca2) || 0) + (Number(entry.exam) || 0);
  return Math.round(total * 10) / 10;
}

function getGrade(total, scale) {
  const list = Array.isArray(scale) && scale.length > 0 ? scale : DEFAULT_GRADING_KEY;
  const rounded = Math.round(Number(total) || 0);
  const found = list.find((s) => rounded >= Number(s.min) && rounded <= Number(s.max));
  return found?.grade || "—";
}

function hasEnteredScore(entry) {
  if (!entry) return false;
  return (
    (entry.ca1 !== "" && entry.ca1 !== null && entry.ca1 !== undefined) ||
    (entry.ca2 !== "" && entry.ca2 !== null && entry.ca2 !== undefined) ||
    (entry.exam !== "" && entry.exam !== null && entry.exam !== undefined)
  );
}

export default function TeacherGrades() {
  const { school, teacher, loading } = useSchoolContext();
  const { departments: schoolDepartments } = useSchoolDepartments(school?.id);
  const [academicYearId, setAcademicYearId] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [subject, setSubject] = useState("");
  const [term, setTerm] = useState("term_1");
  const [entries, setEntries] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});
  const [saved, setSaved] = useState(false);
  const qc = useQueryClient();

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Class.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  // Load all school subjects so subject teachers see classes where they teach specific subjects
  const { data: allSubjects = [] } = useQuery({
    queryKey: ["subjects", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Subject.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  // Classes where this teacher is either homeroom/co-teacher OR assigned as a subject teacher
  const myClasses = useMemo(() => {
    if (!teacher) return [];
    const subjectClassIds = new Set(
      allSubjects.filter((s) => s.teacher_id === teacher.id).map((s) => s.class_id)
    );
    return classes.filter(
      (c) =>
        c.teacher_id === teacher.id ||
        (c.teacher_ids || []).includes(teacher.id) ||
        subjectClassIds.has(c.id)
    );
  }, [teacher, classes, allSubjects]);

  const myClassIds = useMemo(() => myClasses.map((c) => c.id), [myClasses]);

  const { data: students = [] } = useQuery({
    queryKey: ["students", "teacher-classes", myClassIds.join(",")],
    queryFn: () =>
      myClassIds.length > 0
        ? base44.entities.Student.filter({ class_id: { $in: myClassIds } }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: myClassIds.length > 0,
  });

  const selectedClassObj = useMemo(
    () => classes.find((c) => c.id === selectedClass) || null,
    [classes, selectedClass]
  );

  const allSelectedClassSubjects = useMemo(
    () => allSubjects.filter((s) => s.class_id === selectedClass),
    [allSubjects, selectedClass]
  );

  // Teachers only enter results for subjects they teach (plus unassigned subjects if they are the class homeroom teacher)
  const teachableSubjects = useMemo(() => {
    if (!teacher || !selectedClassObj) return [];
    const isHomeroomTeacher =
      selectedClassObj.teacher_id === teacher.id ||
      (selectedClassObj.teacher_ids || []).includes(teacher.id);

    return allSelectedClassSubjects.filter((s) => {
      if (s.teacher_id === teacher.id) return true;
      if (isHomeroomTeacher && !s.teacher_id) return true;
      return false;
    });
  }, [teacher, selectedClassObj, allSelectedClassSubjects]);

  const { data: classEnrollments = [] } = useQuery({
    queryKey: ["class-subject-enrollments", school?.id, selectedClass, academicYearId || "default", term],
    queryFn: () =>
      base44.entities.StudentSubjectEnrollment.filter({
        school_id: school.id,
        class_id: selectedClass,
        academic_year_id: academicYearId || "default",
        term,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(school?.id && selectedClass && term),
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () =>
      school
        ? base44.entities.GradingConfig.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  const { data: existingGrades = [] } = useQuery({
    queryKey: ["grade-entries", selectedClass, subject, term, academicYearId],
    queryFn: () =>
      selectedClass && subject && academicYearId
        ? base44.entities.GradeEntry.filter({
            class_id: selectedClass,
            subject,
            term,
            academic_year_id: academicYearId,
          }).then((r) => (Array.isArray(r) ? r : r?.items || []))
        : [],
    enabled: !!(selectedClass && subject && academicYearId),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const schoolConfig = config[0] || {};
  const weights = {
    ca1: schoolConfig.ca1_weight ?? 20,
    ca2: schoolConfig.ca2_weight ?? 20,
    exam: schoolConfig.exam_weight ?? 60,
  };

  const activeClassStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.class_id === selectedClass &&
          !["inactive", "transferred", "graduated"].includes(s.status)
      ),
    [students, selectedClass]
  );

  // STRICT ENROLLMENT FILTER: Only students enrolled in `subject` appear on this score sheet
  const { enrolledStudents, unassignedDeptStudents } = useMemo(() => {
    if (!selectedClassObj || !subject) {
      return { enrolledStudents: [], unassignedDeptStudents: [] };
    }
    return resolveEnrolledStudentsForSubject({
      students: activeClassStudents,
      cls: selectedClassObj,
      subjectName: subject,
      classSubjects: allSelectedClassSubjects,
      enrollments: classEnrollments,
      academicYearId: academicYearId || "default",
      term,
    });
  }, [
    activeClassStudents,
    selectedClassObj,
    subject,
    allSelectedClassSubjects,
    classEnrollments,
    academicYearId,
    term,
  ]);

  const selectedSubjectObj = useMemo(
    () =>
      allSelectedClassSubjects.find(
        (s) => normalizeSubjectKey(s.name) === normalizeSubjectKey(subject)
      ) || null,
    [allSelectedClassSubjects, subject]
  );

  useEffect(() => {
    const map = {};
    enrolledStudents.forEach((s) => {
      const existing = existingGrades.find((g) => g.student_id === s.id);
      map[s.id] = {
        ca1: existing?.ca1 ?? "",
        ca2: existing?.ca2 ?? "",
        exam: existing?.exam ?? "",
        is_locked: existing?.is_locked || false,
      };
    });
    setEntries(map);
  }, [existingGrades, enrolledStudents]);

  const isLocked = (studentId) => Boolean(entries[studentId]?.is_locked);

  const updateField = (studentId, field, value) => {
    if (value === "") {
      setEntries((prev) => ({
        ...prev,
        [studentId]: { ...prev[studentId], [field]: "" },
      }));
      return;
    }
    const num = parseFloat(value);
    if (Number.isNaN(num) || num < 0) return;
    const maxVal =
      field === "exam" ? weights.exam : field === "ca2" ? weights.ca2 : weights.ca1;
    if (num > maxVal) return;
    setEntries((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], [field]: value },
    }));
  };

  const gradedCount = useMemo(
    () => enrolledStudents.filter((s) => hasEnteredScore(entries[s.id])).length,
    [enrolledStudents, entries]
  );
  const incompleteCount = Math.max(0, enrolledStudents.length - gradedCount);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const enrolledIdSet = new Set(enrolledStudents.map((s) => s.id));

      // Delete unlocked existing entries for enrolled students (and clean up any unlocked unenrolled rows if present)
      for (const record of existingGrades) {
        if (!record.is_locked && (enrolledIdSet.has(record.student_id) || !enrolledIdSet.has(record.student_id))) {
          await base44.entities.GradeEntry.delete(record.id);
        }
      }

      // CRITICAL: Only save records for enrolled students where a score was ACTUALLY entered.
      // Never auto-assign 0 or F to unoffered subjects or to blank/incomplete enrolled students!
      const records = enrolledStudents
        .filter((s) => !isLocked(s.id) && hasEnteredScore(entries[s.id]))
        .map((s) => {
          const e = entries[s.id] || {};
          const numEntry = {
            ca1: e.ca1 === "" ? 0 : parseFloat(e.ca1) || 0,
            ca2: e.ca2 === "" ? 0 : parseFloat(e.ca2) || 0,
            exam: e.exam === "" ? 0 : parseFloat(e.exam) || 0,
          };
          const total = computeTotal(numEntry);
          return {
            student_id: s.id,
            class_id: selectedClass,
            school_id: school.id,
            subject,
            term,
            academic_year_id: academicYearId,
            teacher_id: teacher?.id,
            ...numEntry,
            total,
            grade: getGrade(total, schoolConfig.grade_scale),
          };
        });

      // Compute subject positions across ALL graded enrolled students (locked + newly saved)
      const lockedEnrolledRecords = existingGrades.filter(
        (g) => g.is_locked && enrolledIdSet.has(g.student_id)
      );

      let createdRecords = [];
      if (records.length > 0) {
        const created = await base44.entities.GradeEntry.bulkCreate(records);
        createdRecords = Array.isArray(created) ? created : created?.items || [];
      }

      const allSubjectEntries = [...lockedEnrolledRecords, ...createdRecords];
      const sorted = [...allSubjectEntries].sort((a, b) => (b.total || 0) - (a.total || 0));

      let rank = 1;
      await Promise.all(
        sorted.map((rec, idx) => {
          if (idx > 0 && Math.abs((rec.total || 0) - (sorted[idx - 1].total || 0)) > 0.001) {
            rank = idx + 1;
          }
          const isNew = createdRecords.some((c) => c.id === rec.id);
          return base44.entities.GradeEntry.update(rec.id, {
            position: rank,
            ...(isNew ? { is_locked: true } : {}),
          });
        })
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      setSaved(true);
      toast.success(
        incompleteCount > 0
          ? `Saved ${gradedCount} graded student(s). ${incompleteCount} enrolled student(s) remain incomplete.`
          : "Grades saved, locked & subject positions calculated"
      );
      setTimeout(() => setSaved(false), 3000);
    },
    onError: (err) => toast.error(err?.message || "Could not save grades."),
  });

  // One overall comment per student for the whole report card — written by the class teacher only
  const isClassTeacher = Boolean(
    teacher &&
      selectedClassObj &&
      (selectedClassObj.teacher_id === teacher.id ||
        (selectedClassObj.teacher_ids || []).includes(teacher.id))
  );

  const { data: termComments } = useQuery({
    queryKey: ["student-term-comments", selectedClass, term, academicYearId],
    queryFn: () =>
      base44.entities.StudentTermComment.filter({
        class_id: selectedClass,
        term,
        academic_year_id: academicYearId,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(isClassTeacher && selectedClass && academicYearId),
    staleTime: 0,
    refetchOnMount: "always",
  });

  useEffect(() => {
    const map = {};
    (termComments || []).forEach((c) => {
      map[c.student_id] = c.comment || "";
    });
    setCommentDrafts(map);
  }, [termComments]);

  const commentsDirty = activeClassStudents.some((s) => {
    const saved = (termComments || []).find((c) => c.student_id === s.id)?.comment || "";
    return (commentDrafts[s.id] || "").trim() !== saved.trim();
  });

  const saveCommentsMutation = useMutation({
    mutationFn: async () => {
      const existingByStudent = new Map((termComments || []).map((c) => [c.student_id, c]));
      for (const s of activeClassStudents) {
        const text = (commentDrafts[s.id] || "").trim();
        const existing = existingByStudent.get(s.id);
        if (existing) {
          if (!text) {
            await base44.entities.StudentTermComment.delete(existing.id);
          } else if ((existing.comment || "").trim() !== text) {
            await base44.entities.StudentTermComment.update(existing.id, {
              comment: text,
              teacher_id: teacher?.id,
            });
          }
        } else if (text) {
          await base44.entities.StudentTermComment.create({
            student_id: s.id,
            class_id: selectedClass,
            school_id: school.id,
            term,
            academic_year_id: academicYearId,
            teacher_id: teacher?.id,
            comment: text,
          });
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-term-comments"] });
      toast.success("Teacher comments saved");
    },
    onError: (err) => toast.error(err?.message || "Could not save comments."),
  });

  if (loading) return <AppLoader />;

  if (teacher && myClasses.length === 0) {
    return (
      <NoClassAssigned title="Grades" description="Enter assessment scores for your students" />
    );
  }

  return (
    <div>
      <PageHeader title="Grades" description="Enter assessment scores for enrolled students" />

      <div className="flex flex-col sm:flex-row gap-3 mb-5 flex-wrap">
        <Select
          value={selectedClass}
          onValueChange={(v) => {
            setSelectedClass(v);
            setSubject("");
          }}
        >
          <SelectTrigger className="w-full sm:w-48 h-10 rounded-none">
            <SelectValue placeholder="Select class" />
          </SelectTrigger>
          <SelectContent>
            {myClasses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={subject} onValueChange={setSubject} disabled={!selectedClass}>
          <SelectTrigger className="w-full sm:w-56 h-10 rounded-none">
            <SelectValue placeholder="Select subject you teach" />
          </SelectTrigger>
          <SelectContent>
            {teachableSubjects.map((s) => (
              <SelectItem key={s.id} value={s.name}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <AcademicSessionTermFilter
          schoolId={school?.id}
          academicYearId={academicYearId}
          onAcademicYearChange={setAcademicYearId}
          term={term}
          onTermChange={setTerm}
        />
      </div>

      {selectedClass && subject && (
        <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
          <div className="flex gap-2 flex-wrap">
            {[
              ["CA1", weights.ca1],
              ["CA2", weights.ca2],
              ["Exam", weights.exam],
            ].map(([label, w]) => (
              <Badge key={label} variant="secondary" className="text-xs rounded-none">
                {label}: {w} marks
              </Badge>
            ))}
            {selectedSubjectObj && classifySubject(selectedSubjectObj) === "department" && (
              <Badge className="bg-[#DBE1FF] text-[#1B2E5F] text-xs rounded-none">
                Department:{" "}
                {(selectedSubjectObj.department_codes || [])
                  .map((c) => departmentLabel(c, schoolDepartments))
                  .join(", ")}
              </Badge>
            )}
          </div>

          <span className="text-xs font-medium text-muted-foreground">
            {enrolledStudents.length} enrolled · {gradedCount} graded
            {incompleteCount > 0 ? ` · ${incompleteCount} incomplete` : ""}
          </span>
        </div>
      )}

      {selectedClass &&
        subject &&
        unassignedDeptStudents.length > 0 &&
        selectedSubjectObj &&
        classifySubject(selectedSubjectObj) === "department" && (
          <div className="mb-4 p-3 border border-[#D97706] bg-[#FEF3C7] text-[#78350F] text-xs flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {unassignedDeptStudents.length} student(s) in {selectedClassObj?.name} do not have a
              department assigned yet and are excluded from this department subject until assigned by
              an administrator.
            </span>
          </div>
        )}

      {selectedClass && subject && enrolledStudents.length > 0 ? (
        <Card className="border shadow-sm overflow-hidden rounded-none">
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-[1fr_72px_72px_72px_68px_64px] gap-1.5 px-4 py-3 bg-muted/50 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                <span>Enrolled Student</span>
                <span className="text-center">
                  CA1
                  <br />
                  <span className="font-normal normal-case">/{weights.ca1}</span>
                </span>
                <span className="text-center">
                  CA2
                  <br />
                  <span className="font-normal normal-case">/{weights.ca2}</span>
                </span>
                <span className="text-center">
                  Exam
                  <br />
                  <span className="font-normal normal-case">/{weights.exam}</span>
                </span>
                <span className="text-center">Total</span>
                <span className="text-center">Grade</span>
              </div>

              <div className="divide-y divide-border">
                {enrolledStudents.map((s) => {
                  const e = entries[s.id] || {};
                  const scored = hasEnteredScore(e);
                  const numEntry = {
                    ca1: parseFloat(e.ca1) || 0,
                    ca2: parseFloat(e.ca2) || 0,
                    exam: parseFloat(e.exam) || 0,
                  };
                  const total = computeTotal(numEntry);
                  const grade = getGrade(total, schoolConfig.grade_scale);
                  const locked = isLocked(s.id);

                  return (
                    <div key={s.id}>
                      <div className="grid grid-cols-[1fr_72px_72px_72px_68px_64px] gap-1.5 px-4 py-3 items-center">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                            {s.full_name?.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-sm truncate">{s.full_name}</p>
                            {s.department && (
                              <p className="text-[11px] text-muted-foreground">
                                {departmentLabel(s.department, schoolDepartments)}
                              </p>
                            )}
                          </div>
                          {locked && <Lock className="h-3 w-3 text-muted-foreground shrink-0" />}
                        </div>

                        {["ca1", "ca2", "exam"].map((field) => {
                          const maxVal =
                            field === "exam"
                              ? weights.exam
                              : field === "ca2"
                                ? weights.ca2
                                : weights.ca1;
                          return (
                            <Input
                              key={field}
                              type="number"
                              min={0}
                              max={maxVal}
                              value={e[field] ?? ""}
                              onChange={(ev) => updateField(s.id, field, ev.target.value)}
                              placeholder="—"
                              className="h-8 rounded-none text-center px-1 text-sm"
                              disabled={locked}
                            />
                          );
                        })}

                        <div className="text-center">
                          <span
                            className={`text-sm font-bold font-mono ${
                              !scored
                                ? "text-muted-foreground"
                                : total >= 70
                                  ? "text-success"
                                  : total >= 50
                                    ? "text-warning"
                                    : "text-destructive"
                            }`}
                          >
                            {scored ? total : "—"}
                          </span>
                        </div>

                        <div className="text-center">
                          {scored ? (
                            <Badge
                              className={`rounded-none ${
                                total >= 70
                                  ? "bg-success/10 text-success"
                                  : total >= 50
                                    ? "bg-warning/10 text-warning"
                                    : "bg-destructive/10 text-destructive"
                              }`}
                            >
                              {grade}
                            </Badge>
                          ) : (
                            <span className="text-[10px] font-semibold uppercase text-amber-700 bg-amber-50 px-1.5 py-0.5">
                              Incomp.
                            </span>
                          )}
                        </div>

                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-4 bg-muted/30 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Students left blank remain <strong>Incomplete</strong> and are never assigned 0 or F.
            </p>
            <div className="flex items-center gap-2 ml-auto">
              {saved && (
                <div className="flex items-center gap-2 px-4 py-2 bg-success/10 text-success text-sm font-medium">
                  <span>✓ Saved</span>
                </div>
              )}
              <Button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="rounded-none w-full sm:w-auto"
              >
                <Save className="h-4 w-4 mr-2" />
                {saveMutation.isPending ? "Saving..." : saved ? "Save changes" : "Save grades"}
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="border shadow-sm p-12 text-center text-muted-foreground rounded-none">
          {!selectedClass
            ? "Select a class"
            : teachableSubjects.length === 0
              ? "No subjects in this class are assigned to your teacher account"
              : !subject
                ? "Select a subject"
                : "No students are currently enrolled in this subject"}
        </Card>
      )}

      {selectedClass && isClassTeacher && academicYearId && activeClassStudents.length > 0 && (
        <Card className="border shadow-sm overflow-hidden rounded-none mt-6">
          <div className="px-4 py-3 bg-muted/50 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" />
            <div>
              <p className="text-sm font-semibold">Teacher's comment</p>
              <p className="text-xs text-muted-foreground">
                One comment per student for their whole report card this term.
              </p>
            </div>
          </div>
          <div className="divide-y divide-border">
            {activeClassStudents.map((s) => (
              <div key={s.id} className="px-4 py-3 space-y-1.5">
                <p className="text-sm font-medium">{s.full_name}</p>
                <Textarea
                  value={commentDrafts[s.id] || ""}
                  onChange={(ev) =>
                    setCommentDrafts((prev) => ({ ...prev, [s.id]: ev.target.value }))
                  }
                  placeholder="Write one comment for this student's report card..."
                  className="rounded-none resize-none text-sm"
                  rows={2}
                  maxLength={1000}
                />
              </div>
            ))}
          </div>
          <div className="p-4 bg-muted/30 flex justify-end">
            <Button
              onClick={() => saveCommentsMutation.mutate()}
              disabled={saveCommentsMutation.isPending || !commentsDirty}
              className="rounded-none w-full sm:w-auto"
            >
              <Save className="h-4 w-4 mr-2" />
              {saveCommentsMutation.isPending ? "Saving..." : "Save comments"}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
