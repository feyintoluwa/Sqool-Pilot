import { useState, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { bulkCreateGrades, bulkDeleteGrades, bulkUpdateGrades } from "@/lib/bulkWrites";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Save,
  Lock,
  MessageSquare,
  AlertTriangle,
  Sparkles,
  Check,
  ChevronLeft,
  ChevronRight,
  Search,
  User,
  BookOpen,
} from "@/lib/icons";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PageHeader from "@/components/shared/PageHeader";
import NoClassAssigned from "@/components/teacher/NoClassAssigned";
import AcademicSessionTermFilter from "@/components/grades/AcademicSessionTermFilter";
import { DEFAULT_GRADING_KEY } from "@/lib/reportCardPdf";
import { useSchoolDepartments, departmentLabel } from "@/lib/departments";
import {
  resolveStudentEnrolledSubjects,
  resolveEnrolledStudentsForSubject,
  normalizeSubjectKey,
  classifySubject,
} from "@/lib/subjectEnrollment";
import { generateAutomatedTeacherComments } from "@/lib/automatedTeacherComments";
import { toast } from "sonner";

const toArray = (res) => (Array.isArray(res) ? res : res?.items || []);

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
  const { school, teacher, currentYear, currentTermValue, loading } = useSchoolContext();
  const { canUse } = useSubscription(school?.id);
  const canAutoComments = canUse("automatedTeacherComments");
  const { departments: schoolDepartments } = useSchoolDepartments(school?.id);
  const qc = useQueryClient();

  const [entryMode, setEntryMode] = useState("student"); // "student" | "subject"
  const [academicYearId, setAcademicYearId] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [term, setTerm] = useState("term_1");
  const [termInitialized, setTermInitialized] = useState(false);

  // Sync to school's active academic session & active term on initial load
  useEffect(() => {
    if (!currentYear) return;
    if (!academicYearId && currentYear.id) {
      setAcademicYearId(currentYear.id);
    }
    if (!termInitialized && currentTermValue) {
      setTerm(currentTermValue);
      setTermInitialized(true);
    }
  }, [currentYear, currentTermValue, academicYearId, termInitialized]);

  // Student-mode state
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [studentRows, setStudentRows] = useState({}); // { [subjectKey]: { subject, ca1, ca2, exam, existingId, isLocked } }
  const [commentDraft, setCommentDraft] = useState("");
  const [justRecordedGrades, setJustRecordedGrades] = useState(false);
  const commentPanelRef = useRef(null);

  // Subject-mode state (optional bulk sheet for any subject in the teacher's assigned class)
  const [selectedSubject, setSelectedSubject] = useState("");
  const [subjectEntries, setSubjectEntries] = useState({});

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      school ? base44.entities.Class.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  // Teachers record grades for students in their ASSIGNED classes (not restricted by subject taught)
  const myClasses = useMemo(() => {
    if (!teacher) return [];
    return classes.filter(
      (c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id)
    );
  }, [teacher, classes]);

  const myClassIds = useMemo(() => myClasses.map((c) => c.id), [myClasses]);

  // Auto-select the teacher's assigned class on first load
  useEffect(() => {
    if (myClasses.length > 0 && (!selectedClass || !myClassIds.includes(selectedClass))) {
      setSelectedClass(myClasses[0].id);
    }
  }, [myClasses, myClassIds, selectedClass]);

  const { data: allSubjects = [] } = useQuery({
    queryKey: ["subjects", school?.id],
    queryFn: () =>
      school ? base44.entities.Subject.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  // ALL subjects configured for the teacher's assigned class (not filtered by Subject.teacher_id)
  const classSubjects = useMemo(
    () => allSubjects.filter((s) => s.class_id === selectedClass),
    [allSubjects, selectedClass]
  );

  const { data: students = [] } = useQuery({
    queryKey: ["students", "teacher-classes", myClassIds.join(",")],
    queryFn: () =>
      myClassIds.length > 0
        ? base44.entities.Student.filter({ class_id: { $in: myClassIds } }).then(toArray)
        : [],
    enabled: myClassIds.length > 0,
  });

  const selectedClassObj = useMemo(
    () => classes.find((c) => c.id === selectedClass) || null,
    [classes, selectedClass]
  );

  const activeClassStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.class_id === selectedClass &&
            !["inactive", "transferred", "graduated"].includes(s.status)
        )
        .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "")),
    [students, selectedClass]
  );

  const filteredRosterStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return activeClassStudents;
    return activeClassStudents.filter(
      (s) =>
        (s.full_name || "").toLowerCase().includes(q) ||
        (s.admission_number || "").toLowerCase().includes(q)
    );
  }, [activeClassStudents, studentSearch]);

  // Auto-select first active student in the selected class
  useEffect(() => {
    if (activeClassStudents.length === 0) {
      setSelectedStudentId("");
      return;
    }
    if (!selectedStudentId || !activeClassStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(activeClassStudents[0].id);
      setJustRecordedGrades(false);
    }
  }, [activeClassStudents, selectedStudentId]);

  const { data: classEnrollments = [] } = useQuery({
    queryKey: [
      "class-subject-enrollments",
      school?.id,
      selectedClass,
      academicYearId || "default",
      term,
    ],
    queryFn: () =>
      base44.entities.StudentSubjectEnrollment.filter({
        school_id: school.id,
        class_id: selectedClass,
        academic_year_id: academicYearId || "default",
        term,
      }).then(toArray),
    enabled: Boolean(school?.id && selectedClass && term),
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () =>
      school ? base44.entities.GradingConfig.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  // Load ALL GradeEntries for this assigned class, session, and term in one query for instant student switching
  const { data: classGrades = [], isLoading: gradesLoading } = useQuery({
    queryKey: ["grade-entries", "teacher-class", selectedClass, term, academicYearId],
    queryFn: () => {
      const q = { class_id: selectedClass, term };
      if (school?.id) q.school_id = school.id;
      if (academicYearId) q.academic_year_id = academicYearId;
      return base44.entities.GradeEntry.filter(q).then(toArray);
    },
    enabled: Boolean(selectedClass && term && academicYearId),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { data: termComments = [] } = useQuery({
    queryKey: ["student-term-comments", selectedClass, term, academicYearId],
    queryFn: () => {
      const q = { class_id: selectedClass, term };
      if (school?.id) q.school_id = school.id;
      if (academicYearId) q.academic_year_id = academicYearId;
      return base44.entities.StudentTermComment.filter(q).then(toArray);
    },
    enabled: Boolean(selectedClass && term && academicYearId),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const schoolConfig = config[0] || {};
  const weights = useMemo(
    () => ({
      ca1: schoolConfig.ca1_weight ?? 20,
      ca2: schoolConfig.ca2_weight ?? 20,
      exam: schoolConfig.exam_weight ?? 60,
    }),
    [schoolConfig.ca1_weight, schoolConfig.ca2_weight, schoolConfig.exam_weight]
  );

  // Compute enrollment & progress summary for every student in the class
  const studentProgressMap = useMemo(() => {
    const gradesByStudent = new Map();
    for (const g of classGrades) {
      if (!g.student_id) continue;
      if (!gradesByStudent.has(g.student_id)) gradesByStudent.set(g.student_id, []);
      gradesByStudent.get(g.student_id).push(g);
    }
    const commentsByStudent = new Map(termComments.map((c) => [c.student_id, c]));

    const map = new Map();
    for (const st of activeClassStudents) {
      const rawGrades = gradesByStudent.get(st.id) || [];
      const hasLocked = rawGrades.some((g) => g.is_locked || g.report_published);
      const resolved = resolveStudentEnrolledSubjects({
        student: st,
        cls: selectedClassObj,
        classSubjects,
        enrollments: classEnrollments,
        academicYearId: academicYearId || "default",
        term,
        freezeToExplicitSnapshot: hasLocked,
      });

      // Fallback if school has not yet added Subject catalog items for this class
      let enrolledSubjectsList = resolved.subjects;
      if (enrolledSubjectsList.length === 0 && classSubjects.length === 0 && rawGrades.length > 0) {
        const seen = new Set();
        enrolledSubjectsList = rawGrades
          .filter((g) => {
            const k = normalizeSubjectKey(g.subject);
            if (!k || seen.has(k)) return false;
            seen.add(k);
            return true;
          })
          .map((g) => ({
            subject_id: "",
            subject_name: g.subject,
            subject_key: normalizeSubjectKey(g.subject),
            allocation_source: "compulsory",
            department_code: "",
          }));
      }

      const allowedSet = new Set(enrolledSubjectsList.map((s) => s.subject_key));
      const validGrades = rawGrades.filter(
        (g) => allowedSet.has(normalizeSubjectKey(g.subject)) && hasEnteredScore(g)
      );

      const gradeByKey = new Map();
      for (const g of validGrades) {
        const k = normalizeSubjectKey(g.subject);
        if (!gradeByKey.has(k)) gradeByKey.set(k, g);
      }

      const gradedList = Array.from(gradeByKey.values());
      const avg =
        gradedList.length > 0
          ? Math.round(
              (gradedList.reduce((acc, g) => acc + computeTotal(g), 0) / gradedList.length) * 10
            ) / 10
          : null;

      map.set(st.id, {
        student: st,
        resolved,
        enrolledSubjects: enrolledSubjectsList,
        gradeByKey,
        rawGrades,
        gradedCount: gradedList.length,
        enrolledCount: enrolledSubjectsList.length,
        average: avg,
        commentRecord: commentsByStudent.get(st.id) || null,
      });
    }
    return map;
  }, [
    activeClassStudents,
    classGrades,
    termComments,
    selectedClassObj,
    classSubjects,
    classEnrollments,
    academicYearId,
    term,
  ]);

  const activeStudent = useMemo(
    () => activeClassStudents.find((s) => s.id === selectedStudentId) || null,
    [activeClassStudents, selectedStudentId]
  );

  const activeStudentInfo = activeStudent ? studentProgressMap.get(activeStudent.id) : null;
  const activeEnrolledSubjects = activeStudentInfo?.enrolledSubjects || [];

  // Hydrate form rows when active student or server grades change
  const activeGradesSignature = useMemo(() => {
    if (!activeStudentInfo) return "";
    const subSig = activeStudentInfo.enrolledSubjects.map((s) => s.subject_key).join(",");
    const grdSig = activeStudentInfo.rawGrades
      .map(
        (g) =>
          `${g.id}:${g.ca1 ?? ""}:${g.ca2 ?? ""}:${g.exam ?? ""}:${g.is_locked ? 1 : 0}:${g.report_published ? 1 : 0}`
      )
      .join("|");
    return `${activeStudent?.id}::${term}::${academicYearId}::${subSig}::${grdSig}`;
  }, [activeStudent?.id, term, academicYearId, activeStudentInfo]);

  useEffect(() => {
    if (!activeStudentInfo) {
      setStudentRows({});
      return;
    }
    const next = {};
    activeStudentInfo.enrolledSubjects.forEach((subj) => {
      const existing = activeStudentInfo.gradeByKey.get(subj.subject_key) || null;
      next[subj.subject_key] = {
        subject: subj.subject_name,
        subjectKey: subj.subject_key,
        allocationSource: subj.allocation_source,
        ca1: existing?.ca1 ?? "",
        ca2: existing?.ca2 ?? "",
        exam: existing?.exam ?? "",
        existingId: existing?.id || null,
        isLocked: Boolean(existing?.is_locked || existing?.report_published),
      };
    });
    setStudentRows(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGradesSignature]);

  // Hydrate saved Teacher's Comment when switching students/terms
  const savedStudentComment = activeStudentInfo?.commentRecord?.comment || "";
  useEffect(() => {
    setCommentDraft(savedStudentComment);
  }, [activeStudent?.id, term, academicYearId, savedStudentComment]);

  const updateStudentScoreField = (subjectKey, field, value) => {
    if (value === "") {
      setStudentRows((prev) => ({
        ...prev,
        [subjectKey]: { ...prev[subjectKey], [field]: "" },
      }));
      return;
    }
    const num = parseFloat(value);
    if (Number.isNaN(num) || num < 0) return;
    const maxVal =
      field === "exam" ? weights.exam : field === "ca2" ? weights.ca2 : weights.ca1;
    if (num > maxVal) return;
    setStudentRows((prev) => ({
      ...prev,
      [subjectKey]: { ...prev[subjectKey], [field]: value },
    }));
  };

  // Compute live scored subjects for the active student -> drives Automated Teacher's Comments
  const activeScoredSubjects = useMemo(() => {
    return activeEnrolledSubjects
      .map((subj) => {
        const row = studentRows[subj.subject_key];
        if (!row || !hasEnteredScore(row)) return null;
        const total = computeTotal({
          ca1: parseFloat(row.ca1) || 0,
          ca2: parseFloat(row.ca2) || 0,
          exam: parseFloat(row.exam) || 0,
        });
        return {
          subject: subj.subject_name,
          ca1: parseFloat(row.ca1) || 0,
          ca2: parseFloat(row.ca2) || 0,
          exam: parseFloat(row.exam) || 0,
          total,
          grade: getGrade(total, schoolConfig.grade_scale),
        };
      })
      .filter(Boolean);
  }, [activeEnrolledSubjects, studentRows, schoolConfig.grade_scale]);

  const liveStudentAverage = useMemo(() => {
    if (activeScoredSubjects.length === 0) return null;
    const sum = activeScoredSubjects.reduce((acc, s) => acc + s.total, 0);
    return Math.round((sum / activeScoredSubjects.length) * 10) / 10;
  }, [activeScoredSubjects]);

  // Generate 4 tailored automated Teacher's Comments based on this particular student's grades
  const automatedComments = useMemo(
    () =>
      generateAutomatedTeacherComments({
        studentName: activeStudent?.full_name || "",
        subjectScores: activeScoredSubjects,
        weights,
      }),
    [activeStudent?.full_name, activeScoredSubjects, weights]
  );

  const studentGradesDirty = useMemo(() => {
    if (!activeStudentInfo) return false;
    return activeStudentInfo.enrolledSubjects.some((subj) => {
      const row = studentRows[subj.subject_key];
      if (!row || row.isLocked) return false;
      const orig = activeStudentInfo.gradeByKey.get(subj.subject_key) || null;
      if (!orig) return hasEnteredScore(row);
      return (
        String(orig.ca1 ?? "") !== String(row.ca1 ?? "") ||
        String(orig.ca2 ?? "") !== String(row.ca2 ?? "") ||
        String(orig.exam ?? "") !== String(row.exam ?? "")
      );
    });
  }, [activeStudentInfo, studentRows]);

  const commentDirty = commentDraft.trim() !== savedStudentComment.trim();

  // Save grades for the currently selected student across all their enrolled subjects
  const saveStudentGradesMutation = useMutation({
    mutationFn: async () => {
      if (!activeStudent || !activeStudentInfo || !school?.id) return { savedCount: 0 };
      const touchedSubjectNames = new Set();
      let savedCount = 0;

      const updates = [];
      const creates = [];
      const deletes = [];

      for (const subj of activeStudentInfo.enrolledSubjects) {
        const row = studentRows[subj.subject_key];
        if (!row || row.isLocked) continue;

        const existing = activeStudentInfo.gradeByKey.get(subj.subject_key) || null;
        const scored = hasEnteredScore(row);

        if (!scored) {
          if (existing && !existing.is_locked && !existing.report_published) {
            deletes.push(existing.id);
            touchedSubjectNames.add(subj.subject_name);
          }
          continue;
        }

        const ca1 = row.ca1 === "" ? 0 : parseFloat(row.ca1) || 0;
        const ca2 = row.ca2 === "" ? 0 : parseFloat(row.ca2) || 0;
        const exam = row.exam === "" ? 0 : parseFloat(row.exam) || 0;
        const total = computeTotal({ ca1, ca2, exam });
        const grade = getGrade(total, schoolConfig.grade_scale);

        if (existing) {
          updates.push({ id: existing.id, ca1, ca2, exam, total, grade, teacher_id: teacher?.id });
        } else {
          creates.push({
            student_id: activeStudent.id,
            class_id: selectedClass,
            school_id: school.id,
            subject: subj.subject_name,
            term,
            academic_year_id: academicYearId,
            teacher_id: teacher?.id,
            ca1,
            ca2,
            exam,
            total,
            grade,
            is_locked: false,
            report_published: false,
          });
        }
        savedCount += 1;
        touchedSubjectNames.add(subj.subject_name);
      }

      if (deletes.length > 0) await bulkDeleteGrades(deletes);
      if (updates.length > 0) await bulkUpdateGrades(updates);
      if (creates.length > 0) await bulkCreateGrades(creates);

      // Recalculate positions for every touched subject in one read and one bulk save
      if (touchedSubjectNames.size > 0) {
        const q = {
          school_id: school.id,
          class_id: selectedClass,
          subject: { $in: [...touchedSubjectNames] },
          term,
        };
        if (academicYearId) q.academic_year_id = academicYearId;
        const allGrades = toArray(await base44.entities.GradeEntry.filter(q)).filter(
          hasEnteredScore
        );

        const bySubject = new Map();
        for (const rec of allGrades) {
          if (!bySubject.has(rec.subject)) bySubject.set(rec.subject, []);
          bySubject.get(rec.subject).push(rec);
        }

        const positionUpdates = [];
        for (const subjectGrades of bySubject.values()) {
          const sorted = [...subjectGrades].sort((a, b) => (b.total || 0) - (a.total || 0));
          let rank = 1;
          sorted.forEach((rec, idx) => {
            if (idx > 0 && Math.abs((rec.total || 0) - (sorted[idx - 1].total || 0)) > 0.001) {
              rank = idx + 1;
            }
            if (rec.position !== rank) positionUpdates.push({ id: rec.id, position: rank });
          });
        }
        if (positionUpdates.length > 0) await bulkUpdateGrades(positionUpdates);
      }

      return { savedCount };
    },
    onSuccess: ({ savedCount }) => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      setJustRecordedGrades(true);

      // If no comment has been drafted or saved yet, pre-fill the first automated suggestion on Pro/Max
      if (canAutoComments && !commentDraft.trim() && automatedComments.length > 0) {
        setCommentDraft(automatedComments[0].text);
      }

      toast.success(
        savedCount > 0
          ? canAutoComments
            ? `Recorded ${savedCount} subject score(s) for ${activeStudent?.full_name}. Choose or overwrite the automated Teacher's Comment below.`
            : `Recorded ${savedCount} subject score(s) for ${activeStudent?.full_name}. Enter a Teacher's Comment below.`
          : `Updated grades for ${activeStudent?.full_name}`
      );

      setTimeout(() => {
        commentPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 120);
    },
    onError: (err) => toast.error(err?.message || "Could not save student grades."),
  });

  // Save Teacher's Comment for the active student
  const saveStudentCommentMutation = useMutation({
    mutationFn: async ({ advanceNext = false } = {}) => {
      if (!activeStudent || !school?.id) return { advanceNext };
      const text = commentDraft.trim();
      const existing = activeStudentInfo?.commentRecord || null;

      if (existing) {
        if (!text) {
          await base44.entities.StudentTermComment.delete(existing.id);
        } else {
          await base44.entities.StudentTermComment.update(existing.id, {
            comment: text,
            teacher_id: teacher?.id,
          });
        }
      } else if (text) {
        await base44.entities.StudentTermComment.create({
          student_id: activeStudent.id,
          class_id: selectedClass,
          school_id: school.id,
          term,
          academic_year_id: academicYearId,
          teacher_id: teacher?.id,
          comment: text,
        });
      }

      return { advanceNext };
    },
    onSuccess: ({ advanceNext }) => {
      qc.invalidateQueries({ queryKey: ["student-term-comments"] });
      toast.success(`Teacher's comment saved for ${activeStudent?.full_name}`);
      if (advanceNext && nextStudent) {
        setSelectedStudentId(nextStudent.id);
        setJustRecordedGrades(false);
      }
    },
    onError: (err) => toast.error(err?.message || "Could not save teacher's comment."),
  });

  // Save BOTH grades and comment in one tap when both have changes
  const handleSaveGradesAndComment = async (advanceNext = false) => {
    if (studentGradesDirty) {
      await saveStudentGradesMutation.mutateAsync();
    }
    await saveStudentCommentMutation.mutateAsync({ advanceNext });
  };

  // Prev / Next student navigation
  const currentStudentIndex = activeClassStudents.findIndex((s) => s.id === selectedStudentId);
  const prevStudent =
    currentStudentIndex > 0 ? activeClassStudents[currentStudentIndex - 1] : null;
  const nextStudent =
    currentStudentIndex >= 0 && currentStudentIndex < activeClassStudents.length - 1
      ? activeClassStudents[currentStudentIndex + 1]
      : null;

  // ── Optional "By Subject" mode helpers (all class subjects, not restricted by Subject.teacher_id)
  const { enrolledStudents: subjectEnrolledStudents, unassignedDeptStudents } = useMemo(() => {
    if (!selectedClassObj || !selectedSubject) {
      return { enrolledStudents: [], unassignedDeptStudents: [] };
    }
    return resolveEnrolledStudentsForSubject({
      students: activeClassStudents,
      cls: selectedClassObj,
      subjectName: selectedSubject,
      classSubjects,
      enrollments: classEnrollments,
      academicYearId: academicYearId || "default",
      term,
    });
  }, [
    activeClassStudents,
    selectedClassObj,
    selectedSubject,
    classSubjects,
    classEnrollments,
    academicYearId,
    term,
  ]);

  const selectedSubjectObj = useMemo(
    () =>
      classSubjects.find(
        (s) => normalizeSubjectKey(s.name) === normalizeSubjectKey(selectedSubject)
      ) || null,
    [classSubjects, selectedSubject]
  );

  const existingSubjectGrades = useMemo(
    () =>
      classGrades.filter(
        (g) => normalizeSubjectKey(g.subject) === normalizeSubjectKey(selectedSubject)
      ),
    [classGrades, selectedSubject]
  );

  useEffect(() => {
    if (entryMode !== "subject") return;
    const map = {};
    subjectEnrolledStudents.forEach((s) => {
      const existing = existingSubjectGrades.find((g) => g.student_id === s.id);
      map[s.id] = {
        ca1: existing?.ca1 ?? "",
        ca2: existing?.ca2 ?? "",
        exam: existing?.exam ?? "",
        existingId: existing?.id || null,
        is_locked: Boolean(existing?.is_locked || existing?.report_published),
      };
    });
    setSubjectEntries(map);
  }, [entryMode, existingSubjectGrades, subjectEnrolledStudents]);

  const updateSubjectModeField = (studentId, field, value) => {
    if (value === "") {
      setSubjectEntries((prev) => ({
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
    setSubjectEntries((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], [field]: value },
    }));
  };

  const saveSubjectSheetMutation = useMutation({
    mutationFn: async () => {
      if (!selectedClass || !selectedSubject || !school?.id) return;
      const updates = [];
      const creates = [];
      const deletes = [];

      for (const s of subjectEnrolledStudents) {
        const e = subjectEntries[s.id] || {};
        if (e.is_locked) continue;
        const existing = existingSubjectGrades.find((g) => g.student_id === s.id);
        if (!hasEnteredScore(e)) {
          if (existing && !existing.is_locked && !existing.report_published) {
            deletes.push(existing.id);
          }
          continue;
        }
        const numEntry = {
          ca1: e.ca1 === "" ? 0 : parseFloat(e.ca1) || 0,
          ca2: e.ca2 === "" ? 0 : parseFloat(e.ca2) || 0,
          exam: e.exam === "" ? 0 : parseFloat(e.exam) || 0,
        };
        const total = computeTotal(numEntry);
        const grade = getGrade(total, schoolConfig.grade_scale);

        if (existing) {
          updates.push({ id: existing.id, ...numEntry, total, grade, teacher_id: teacher?.id });
        } else {
          creates.push({
            student_id: s.id,
            class_id: selectedClass,
            school_id: school.id,
            subject: selectedSubject,
            term,
            academic_year_id: academicYearId,
            teacher_id: teacher?.id,
            ...numEntry,
            total,
            grade,
            is_locked: false,
            report_published: false,
          });
        }
      }

      if (deletes.length > 0) await bulkDeleteGrades(deletes);
      if (updates.length > 0) await bulkUpdateGrades(updates);
      if (creates.length > 0) await bulkCreateGrades(creates);

      const q = {
        school_id: school.id,
        class_id: selectedClass,
        subject: selectedSubject,
        term,
      };
      if (academicYearId) q.academic_year_id = academicYearId;
      const refreshed = toArray(await base44.entities.GradeEntry.filter(q)).filter(
        hasEnteredScore
      );
      const sorted = [...refreshed].sort((a, b) => (b.total || 0) - (a.total || 0));
      const positionUpdates = [];
      let rank = 1;
      sorted.forEach((rec, idx) => {
        if (idx > 0 && Math.abs((rec.total || 0) - (sorted[idx - 1].total || 0)) > 0.001) {
          rank = idx + 1;
        }
        if (rec.position !== rank) positionUpdates.push({ id: rec.id, position: rank });
      });
      if (positionUpdates.length > 0) await bulkUpdateGrades(positionUpdates);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      toast.success(
        `${selectedSubject} grades saved. Switch to Record by Student to pick automated Teacher's Comments.`
      );
    },
    onError: (err) => toast.error(err?.message || "Could not save subject grades."),
  });

  if (loading) return <PageSkeleton variant="plain" rows={5} label="Loading grades" />;

  if (teacher && myClasses.length === 0) {
    return (
      <NoClassAssigned
        title="Grades"
        description="Record assessment scores and teacher's comments for students in your assigned class"
      />
    );
  }

  const matchedAutomatedOption = automatedComments.find(
    (opt) => opt.text.trim() === commentDraft.trim()
  );
  const allActiveRowsLocked =
    activeEnrolledSubjects.length > 0 &&
    activeEnrolledSubjects.every((s) => studentRows[s.subject_key]?.isLocked);
  const isReportPublishedForActive = Boolean(
    activeStudentInfo?.rawGrades?.some((g) => g.report_published)
  );

  return (
    <div>
      <PageHeader
        title="Class Grades & Comments"
        description="Record grades for students in your assigned class and select or customize automated teacher's comments"
      />

      {/* Top Controls: Assigned Class + Session/Term + Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
          <Select
            value={selectedClass}
            onValueChange={(v) => {
              setSelectedClass(v);
              setSelectedSubject("");
              setSelectedStudentId("");
              setJustRecordedGrades(false);
            }}
          >
            <SelectTrigger className="w-full sm:w-52 h-10 rounded-none">
              <SelectValue placeholder="Select assigned class" />
            </SelectTrigger>
            <SelectContent>
              {myClasses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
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

        <div className="inline-flex border border-border bg-card shrink-0">
          <button
            type="button"
            onClick={() => setEntryMode("student")}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors ${
              entryMode === "student"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Record by Student
          </button>
          <button
            type="button"
            onClick={() => setEntryMode("subject")}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-l border-border transition-colors ${
              entryMode === "subject"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            By Subject Sheet
          </button>
        </div>
      </div>

      {/* ── MODE 1: RECORD BY STUDENT (PRIMARY) ────────────────────────────────── */}
      {entryMode === "student" ? (
        !selectedClass ? (
          <Card className="border shadow-sm p-12 text-center text-muted-foreground rounded-none">
            Select an assigned class to record student grades.
          </Card>
        ) : activeClassStudents.length === 0 ? (
          <Card className="border shadow-sm p-12 text-center text-muted-foreground rounded-none">
            No active students found in {selectedClassObj?.name || "this class"} yet.
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-5 items-start">
            {/* Left Sidebar: Assigned Class Student Roster */}
            <Card className="border shadow-sm overflow-hidden rounded-none">
              <div className="p-3 border-b border-border bg-muted/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {selectedClassObj?.name} Students
                  </span>
                  <Badge variant="secondary" className="rounded-none text-[11px]">
                    {activeClassStudents.length}
                  </Badge>
                </div>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search student..."
                    className="pl-8 h-8 text-xs rounded-none"
                  />
                </div>
              </div>

              <div className="max-h-[300px] lg:max-h-[620px] overflow-y-auto divide-y divide-border">
                {filteredRosterStudents.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6 px-3">
                    No students match &ldquo;{studentSearch}&rdquo;
                  </p>
                ) : (
                  filteredRosterStudents.map((st) => {
                    const info = studentProgressMap.get(st.id);
                    const isSelected = st.id === selectedStudentId;
                    const graded = info?.gradedCount || 0;
                    const enrolled = info?.enrolledCount || 0;
                    const complete = enrolled > 0 && graded >= enrolled;
                    const hasComment = Boolean(info?.commentRecord?.comment?.trim());
                    const deptText = st.department
                      ? departmentLabel(st.department, schoolDepartments)
                      : "";

                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setSelectedStudentId(st.id);
                          setJustRecordedGrades(false);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start justify-between gap-2 ${
                          isSelected
                            ? "bg-primary/10 border-l-4 border-l-primary"
                            : "hover:bg-muted/50"
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-sm truncate ${
                              isSelected ? "font-semibold text-primary" : "font-medium"
                            }`}
                          >
                            {st.full_name}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            {deptText && (
                              <span className="text-[10px] text-muted-foreground font-medium">
                                {deptText}
                              </span>
                            )}
                            {info?.resolved?.needsDepartmentReview && (
                              <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1">
                                Needs Dept
                              </span>
                            )}
                            {hasComment && (
                              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1">
                                ✓ Comment
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`inline-block text-[11px] font-mono font-semibold px-1.5 py-0.5 ${
                              complete
                                ? "bg-emerald-50 text-emerald-700"
                                : graded > 0
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {graded}/{enrolled}
                          </span>
                          {info?.average !== null && info?.average !== undefined && (
                            <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                              {info.average}%
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Right Column: Active Student Grade Sheet + Automated Teacher's Comments */}
            <div className="space-y-5 min-w-0">
              {activeStudent && (
                <>
                  {/* Active Student Header & Prev/Next Switcher */}
                  <Card className="border shadow-sm p-4 rounded-none">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold shrink-0">
                          {activeStudent.full_name?.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-base font-bold truncate">
                              {activeStudent.full_name}
                            </h2>
                            {activeStudent.department && (
                              <Badge variant="outline" className="rounded-none text-xs">
                                {departmentLabel(activeStudent.department, schoolDepartments)}
                              </Badge>
                            )}
                            {allActiveRowsLocked && (
                              <Badge className="bg-red-50 text-red-600 rounded-none text-xs">
                                <Lock className="h-3 w-3 mr-1" />
                                {isReportPublishedForActive ? "Published" : "Locked by Admin"}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {selectedClassObj?.name} · {activeScoredSubjects.length} of{" "}
                            {activeEnrolledSubjects.length} enrolled subject(s) recorded
                            {liveStudentAverage !== null
                              ? ` · Average: ${liveStudentAverage}% (${getGrade(
                                  liveStudentAverage,
                                  schoolConfig.grade_scale
                                )})`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!prevStudent}
                          onClick={() => {
                            if (prevStudent) {
                              setSelectedStudentId(prevStudent.id);
                              setJustRecordedGrades(false);
                            }
                          }}
                          className="rounded-none h-8 px-2.5 text-xs"
                        >
                          <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                          Prev
                        </Button>
                        <span className="text-xs font-mono text-muted-foreground px-1.5">
                          {currentStudentIndex + 1}/{activeClassStudents.length}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!nextStudent}
                          onClick={() => {
                            if (nextStudent) {
                              setSelectedStudentId(nextStudent.id);
                              setJustRecordedGrades(false);
                            }
                          }}
                          className="rounded-none h-8 px-2.5 text-xs"
                        >
                          Next
                          <ChevronRight className="h-3.5 w-3.5 ml-1" />
                        </Button>
                      </div>
                    </div>

                    {activeStudentInfo?.resolved?.needsDepartmentReview && (
                      <div className="mt-3 p-2.5 border border-amber-400 bg-amber-50 text-amber-900 text-xs flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          This senior secondary student does not have a department assigned yet.
                          Only compulsory class subjects are shown until a department (e.g. Science,
                          Arts, Commercial) is assigned in <strong>My Class</strong> or by an admin.
                        </span>
                      </div>
                    )}
                  </Card>

                  {/* Student Enrolled Subjects Score Sheet */}
                  <Card className="border shadow-sm overflow-hidden rounded-none">
                    <div className="px-4 py-3 border-b border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">
                          Step 1 · Record {activeStudent.full_name.split(/\s+/)[0]}&apos;s Subject
                          Grades
                        </p>
                        <p className="text-xs text-muted-foreground">
                          All enrolled subjects for this student in {selectedClassObj?.name} (CA1:{" "}
                          {weights.ca1}, CA2: {weights.ca2}, Exam: {weights.exam})
                        </p>
                      </div>
                    </div>

                    {gradesLoading ? (
                      <div className="p-10 text-center text-sm text-muted-foreground">
                        Loading student grades…
                      </div>
                    ) : activeEnrolledSubjects.length === 0 ? (
                      <div className="p-10 text-center text-sm text-muted-foreground">
                        No subjects have been added to {selectedClassObj?.name} yet. Ask your school
                        administrator to configure subjects for this class under{" "}
                        <strong>Departments &amp; Subjects</strong>.
                      </div>
                    ) : (
                      <>
                        <div className="overflow-x-auto">
                          <div className="min-w-[580px]">
                            <div className="grid grid-cols-[1fr_76px_76px_76px_68px_68px] gap-1.5 px-4 py-2.5 bg-muted/50 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                              <span>Subject</span>
                              <span className="text-center">CA1 /{weights.ca1}</span>
                              <span className="text-center">CA2 /{weights.ca2}</span>
                              <span className="text-center">Exam /{weights.exam}</span>
                              <span className="text-center">Total</span>
                              <span className="text-center">Grade</span>
                            </div>

                            <div className="divide-y divide-border">
                              {activeEnrolledSubjects.map((subj) => {
                                const row = studentRows[subj.subject_key] || {
                                  ca1: "",
                                  ca2: "",
                                  exam: "",
                                  isLocked: false,
                                };
                                const scored = hasEnteredScore(row);
                                const total = computeTotal({
                                  ca1: parseFloat(row.ca1) || 0,
                                  ca2: parseFloat(row.ca2) || 0,
                                  exam: parseFloat(row.exam) || 0,
                                });
                                const grade = getGrade(total, schoolConfig.grade_scale);

                                return (
                                  <div
                                    key={subj.subject_key}
                                    className="grid grid-cols-[1fr_76px_76px_76px_68px_68px] gap-1.5 px-4 py-2.5 items-center"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-medium text-sm truncate">
                                        {subj.subject_name}
                                      </span>
                                      {subj.allocation_source === "department" && (
                                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 bg-primary/10 text-primary shrink-0">
                                          Dept
                                        </span>
                                      )}
                                      {row.isLocked && (
                                        <Lock className="h-3 w-3 text-muted-foreground shrink-0" />
                                      )}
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
                                          value={row[field] ?? ""}
                                          onChange={(ev) =>
                                            updateStudentScoreField(
                                              subj.subject_key,
                                              field,
                                              ev.target.value
                                            )
                                          }
                                          placeholder="—"
                                          disabled={
                                            row.isLocked ||
                                            saveStudentGradesMutation.isPending ||
                                            !academicYearId
                                          }
                                          className="h-8 rounded-none text-center px-1 text-sm"
                                        />
                                      );
                                    })}

                                    <div className="text-center">
                                      <span
                                        className={`text-sm font-bold font-mono ${
                                          !scored
                                            ? "text-muted-foreground"
                                            : total >= 70
                                              ? "text-emerald-700"
                                              : total >= 50
                                                ? "text-amber-700"
                                                : "text-red-600"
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
                                              ? "bg-emerald-50 text-emerald-700"
                                              : total >= 50
                                                ? "bg-amber-50 text-amber-800"
                                                : "bg-red-50 text-red-700"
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
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="p-4 bg-muted/30 border-t border-border flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-muted-foreground">
                            Subjects left blank remain <strong>Incomplete</strong> (never assigned 0
                            or F).
                          </p>
                          <Button
                            type="button"
                            onClick={() => saveStudentGradesMutation.mutate()}
                            disabled={
                              saveStudentGradesMutation.isPending ||
                              allActiveRowsLocked ||
                              !academicYearId
                            }
                            className="rounded-none w-full sm:w-auto"
                          >
                            <Save className="h-4 w-4 mr-2" />
                            {saveStudentGradesMutation.isPending
                              ? "Recording grades..."
                              : studentGradesDirty
                                ? "Record Student Grades"
                                : "Update Student Grades"}
                          </Button>
                        </div>
                      </>
                    )}
                  </Card>

                  {/* Step 2: Automated Teacher's Comments (Generated from this student's grades) */}
                  <Card
                    ref={commentPanelRef}
                    className={`border shadow-sm overflow-hidden rounded-none transition-colors ${
                      justRecordedGrades ? "border-primary ring-1 ring-primary" : ""
                    }`}
                  >
                    <div className="px-4 py-3 border-b border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-primary shrink-0" />
                        <div>
                          <p className="text-sm font-semibold">
                            Step 2 · Automated Teacher&apos;s Comment for{" "}
                            {activeStudent.full_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Generated directly from this student&apos;s recorded grades — click any
                            option to use it, or overwrite it below.
                          </p>
                        </div>
                      </div>

                      {savedStudentComment.trim() && !commentDirty && (
                        <Badge className="bg-emerald-50 text-emerald-700 rounded-none text-xs">
                          <Check className="h-3 w-3 mr-1" />
                          Comment Saved
                        </Badge>
                      )}
                    </div>

                    <div className="p-4 space-y-4">
                      {!canAutoComments ? (
                        <div className="p-3 border border-border bg-muted/30 flex items-center gap-2.5 text-xs text-muted-foreground">
                          <Lock className="h-4 w-4 shrink-0 text-primary" />
                          <span>
                            Automated comment suggestions are available on the <strong>Pro</strong> and <strong>Max</strong> plans. You can still write and save a custom Teacher&apos;s Comment below.
                          </span>
                        </div>
                      ) : automatedComments.length === 0 ? (
                        <div className="p-4 border border-dashed border-border bg-muted/20 text-xs text-muted-foreground text-center">
                          Enter at least one subject score above for{" "}
                          <strong>{activeStudent.full_name}</strong> to automatically generate
                          personalized Teacher&apos;s Comment options.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              {automatedComments.length} Automated Comments Based on{" "}
                              {activeStudent.full_name.split(/\s+/)[0]}&apos;s Grades (
                              {liveStudentAverage}% Avg)
                            </span>
                            {matchedAutomatedOption ? (
                              <Badge
                                variant="outline"
                                className="rounded-none text-[11px] border-primary text-primary"
                              >
                                Using: {matchedAutomatedOption.label}
                              </Badge>
                            ) : commentDraft.trim() ? (
                              <Badge variant="secondary" className="rounded-none text-[11px]">
                                Custom / Overwritten
                              </Badge>
                            ) : null}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {automatedComments.map((option, idx) => {
                              const isSelected = commentDraft.trim() === option.text.trim();
                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  disabled={isReportPublishedForActive}
                                  onClick={() => setCommentDraft(option.text)}
                                  className={`text-left p-3 border transition-colors flex flex-col justify-between gap-2 ${
                                    isSelected
                                      ? "border-primary bg-primary/5"
                                      : "border-border bg-card hover:bg-muted/40"
                                  }`}
                                >
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                                        Option {idx + 1} · {option.label}
                                      </span>
                                      {isSelected ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                                          <Check className="h-3.5 w-3.5" />
                                          Selected
                                        </span>
                                      ) : (
                                        <span className="text-[11px] font-medium text-muted-foreground">
                                          Use comment
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs leading-relaxed text-foreground">
                                      {option.text}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Editable / Overwritable Teacher's Comment Box */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold flex items-center gap-1.5">
                            <MessageSquare className="h-3.5 w-3.5 text-primary" />
                            Final Report Card Teacher&apos;s Comment (Use selected option or type to
                            overwrite)
                          </label>
                          {commentDraft.trim() && !isReportPublishedForActive && (
                            <button
                              type="button"
                              onClick={() => setCommentDraft("")}
                              className="text-xs text-muted-foreground hover:text-foreground underline"
                            >
                              Clear to write from scratch
                            </button>
                          )}
                        </div>
                        <Textarea
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder={`Select one of the automated comments above or write a custom comment for ${activeStudent.full_name}'s report card...`}
                          rows={3}
                          maxLength={1000}
                          disabled={isReportPublishedForActive || !academicYearId}
                          className="rounded-none text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <Button
                          type="button"
                          variant={studentGradesDirty ? "outline" : "default"}
                          disabled={
                            saveStudentCommentMutation.isPending ||
                            saveStudentGradesMutation.isPending ||
                            isReportPublishedForActive ||
                            !academicYearId ||
                            (!commentDirty && !studentGradesDirty)
                          }
                          onClick={() => handleSaveGradesAndComment(false)}
                          className="rounded-none w-full sm:w-auto"
                        >
                          <Save className="h-4 w-4 mr-2" />
                          {saveStudentCommentMutation.isPending ||
                          saveStudentGradesMutation.isPending
                            ? "Saving..."
                            : studentGradesDirty
                              ? "Save Grades & Comment"
                              : "Save Teacher's Comment"}
                        </Button>

                        {nextStudent && (
                          <Button
                            type="button"
                            onClick={() => handleSaveGradesAndComment(true)}
                            disabled={
                              saveStudentCommentMutation.isPending ||
                              saveStudentGradesMutation.isPending ||
                              isReportPublishedForActive ||
                              !academicYearId
                            }
                            className="rounded-none w-full sm:w-auto"
                          >
                            Save &amp; Next Student
                            <ChevronRight className="h-4 w-4 ml-1.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                </>
              )}
            </div>
          </div>
        )
      ) : (
        /* ── MODE 2: BY SUBJECT SHEET (ALL SUBJECTS IN ASSIGNED CLASS) ────────── */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Select
              value={selectedSubject}
              onValueChange={setSelectedSubject}
              disabled={!selectedClass}
            >
              <SelectTrigger className="w-full sm:w-64 h-10 rounded-none">
                <SelectValue placeholder="Select any class subject" />
              </SelectTrigger>
              <SelectContent>
                {classSubjects.map((s) => (
                  <SelectItem key={s.id} value={s.name}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {selectedClass && selectedSubject && (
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
            )}
          </div>

          {selectedClass &&
            selectedSubject &&
            unassignedDeptStudents.length > 0 &&
            selectedSubjectObj &&
            classifySubject(selectedSubjectObj) === "department" && (
              <div className="p-3 border border-[#D97706] bg-[#FEF3C7] text-[#78350F] text-xs flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {unassignedDeptStudents.length} student(s) in {selectedClassObj?.name} do not have
                  a department assigned yet and are excluded from this department subject until
                  assigned.
                </span>
              </div>
            )}

          {selectedClass && selectedSubject && subjectEnrolledStudents.length > 0 ? (
            <Card className="border shadow-sm overflow-hidden rounded-none">
              <div className="overflow-x-auto">
                <div className="min-w-[660px]">
                  <div className="grid grid-cols-[1fr_72px_72px_72px_64px_64px_110px] gap-1.5 px-4 py-3 bg-muted/50 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    <span>Enrolled Student</span>
                    <span className="text-center">CA1 /{weights.ca1}</span>
                    <span className="text-center">CA2 /{weights.ca2}</span>
                    <span className="text-center">Exam /{weights.exam}</span>
                    <span className="text-center">Total</span>
                    <span className="text-center">Grade</span>
                    <span className="text-right">Comment</span>
                  </div>

                  <div className="divide-y divide-border">
                    {subjectEnrolledStudents.map((s) => {
                      const e = subjectEntries[s.id] || {};
                      const scored = hasEnteredScore(e);
                      const total = computeTotal({
                        ca1: parseFloat(e.ca1) || 0,
                        ca2: parseFloat(e.ca2) || 0,
                        exam: parseFloat(e.exam) || 0,
                      });
                      const grade = getGrade(total, schoolConfig.grade_scale);
                      const locked = Boolean(e.is_locked);

                      return (
                        <div
                          key={s.id}
                          className="grid grid-cols-[1fr_72px_72px_72px_64px_64px_110px] gap-1.5 px-4 py-3 items-center"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="h-7 w-7 bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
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
                                onChange={(ev) =>
                                  updateSubjectModeField(s.id, field, ev.target.value)
                                }
                                placeholder="—"
                                className="h-8 rounded-none text-center px-1 text-sm"
                                disabled={locked}
                              />
                            );
                          })}

                          <div className="text-center font-mono text-sm font-bold">
                            {scored ? total : "—"}
                          </div>

                          <div className="text-center">
                            {scored ? (
                              <Badge className="rounded-none" variant="secondary">
                                {grade}
                              </Badge>
                            ) : (
                              <span className="text-[10px] font-semibold uppercase text-amber-700 bg-amber-50 px-1.5 py-0.5">
                                Incomp.
                              </span>
                            )}
                          </div>

                          <div className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStudentId(s.id);
                                setEntryMode("student");
                              }}
                              className="text-xs font-semibold text-primary hover:underline"
                            >
                              Auto comment →
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="p-4 bg-muted/30 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Students left blank remain <strong>Incomplete</strong> and are never assigned 0 or
                  F.
                </p>
                <Button
                  type="button"
                  onClick={() => saveSubjectSheetMutation.mutate()}
                  disabled={saveSubjectSheetMutation.isPending}
                  className="rounded-none w-full sm:w-auto"
                >
                  <Save className="h-4 w-4 mr-2" />
                  {saveSubjectSheetMutation.isPending ? "Saving..." : `Save ${selectedSubject}`}
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="border shadow-sm p-12 text-center text-muted-foreground rounded-none">
              {!selectedClass
                ? "Select an assigned class"
                : classSubjects.length === 0
                  ? "No subjects have been added to this class yet"
                  : !selectedSubject
                    ? "Select any class subject above to enter scores across the class"
                    : "No students are currently enrolled in this subject"}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}