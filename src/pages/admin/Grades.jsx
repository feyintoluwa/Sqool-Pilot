import { useState, useRef, useEffect, useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { bulkUpdateGrades } from "@/lib/bulkWrites";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useSchoolDepartments, departmentLabel } from "@/lib/departments";
import {
  resolveStudentEnrolledSubjects,
  normalizeSubjectKey,
} from "@/lib/subjectEnrollment";
import { DEFAULT_GRADING_KEY } from "@/lib/reportCardPdf";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Send,
  AlertTriangle,
  Eye,
  EyeOff,
  Pencil,
  BookOpen,
} from "@/lib/icons";
import Icon from "@/components/ui/icon";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";
import AppLoader from "@/components/shared/AppLoader";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import StudentReportCardButton from "@/components/grades/StudentReportCardButton";
import StudentGradeEditor from "@/components/grades/StudentGradeEditor";
import StudentSubjectEnrollmentModal from "@/components/students/StudentSubjectEnrollmentModal";
import { toast } from "sonner";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const SELECT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const TERM_OPTIONS = [
  { value: "term_1", label: "Term 1" },
  { value: "term_2", label: "Term 2" },
  { value: "term_3", label: "Term 3" },
];

const toArray = (res) => (Array.isArray(res) ? res : res?.items || []);

export default function AdminGrades() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const outletCtx = useOutletContext() || {};
  const { subscription } = useSubscription(school?.id);
  const { departments } = useSchoolDepartments(school?.id);

  const [academicYearId, setAcademicYearId] = useState("");
  const [termFilter, setTermFilter] = useState("term_1");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [showConfig, setShowConfig] = useState(false);
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [visibleScoreCount, setVisibleScoreCount] = useState(40);
  const [lastPublishMessage, setLastPublishMessage] = useState("");
  const [editStudent, setEditStudent] = useState(null);
  const [enrollModalStudent, setEnrollModalStudent] = useState(null);
  const qc = useQueryClient();

  const { data: grades = [], isLoading } = useQuery({
    queryKey: ["grade-entries", school?.id, termFilter, selectedClass, academicYearId],
    queryFn: () => {
      if (!school) return [];
      const filter = { school_id: school.id, term: termFilter };
      if (academicYearId) filter.academic_year_id = academicYearId;
      if (selectedClass !== "all") filter.class_id = selectedClass;
      return base44.entities.GradeEntry.filter(filter).then(toArray);
    },
    enabled: !!school,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () =>
      school ? base44.entities.Student.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      school ? base44.entities.Class.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects", school?.id],
    queryFn: () =>
      school ? base44.entities.Subject.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const { data: enrollments = [] } = useQuery({
    queryKey: ["subject-enrollments", school?.id, termFilter, selectedClass, academicYearId],
    queryFn: () => {
      if (!school) return [];
      const filter = { school_id: school.id, term: termFilter };
      if (selectedClass !== "all") filter.class_id = selectedClass;
      return base44.entities.StudentSubjectEnrollment.filter(filter).then(toArray);
    },
    enabled: !!school,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      school ? base44.entities.AcademicYear.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () =>
      school ? base44.entities.GradingConfig.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const { data: feeRecords = [] } = useQuery({
    queryKey: ["fee-records", school?.id, termFilter],
    queryFn: () =>
      school
        ? base44.entities.FeeRecord.filter({ school_id: school.id, term: termFilter }).then(toArray)
        : [],
    enabled: !!school,
  });

  const schoolConfig = config[0] || {
    ca1_weight: 20,
    ca2_weight: 20,
    exam_weight: 60,
    attendance_window_end: "10:00",
    attendance_threshold: 75,
    ranking_policy: "department_average",
    grade_scale: DEFAULT_GRADING_KEY,
  };
  const [configForm, setConfigForm] = useState(null);

  const openConfig = () => {
    setConfigForm({
      ...schoolConfig,
      ranking_policy: schoolConfig.ranking_policy || "department_average",
    });
    setShowConfig(true);
  };

  const saveConfigMutation = useMutation({
    mutationFn: async (data) => {
      if (config[0]?.id) {
        await base44.entities.GradingConfig.update(config[0].id, data);
      } else {
        await base44.entities.GradingConfig.create({ ...data, school_id: school.id });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["grading-config"] });
      setShowConfig(false);
      toast.success("Settings saved");
    },
  });

  // Resolve authoritative enrolled subjects and completeness for each student
  const studentStatusMap = useMemo(() => {
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const subjectsByClass = new Map();
    for (const s of subjects) {
      if (!s.class_id) continue;
      if (!subjectsByClass.has(s.class_id)) subjectsByClass.set(s.class_id, []);
      subjectsByClass.get(s.class_id).push(s);
    }

    const gradesByStudent = new Map();
    for (const g of grades) {
      if (!g.student_id) continue;
      if (!gradesByStudent.has(g.student_id)) gradesByStudent.set(g.student_id, []);
      gradesByStudent.get(g.student_id).push(g);
    }

    const map = new Map();
    for (const student of students) {
      const cls = classMap.get(student.class_id) || null;
      const classSubjects = subjectsByClass.get(student.class_id) || [];
      const rawGrades = gradesByStudent.get(student.id) || [];
      const hasLocked = rawGrades.some((g) => g.is_locked || g.report_published);

      const resolved = resolveStudentEnrolledSubjects({
        student,
        cls,
        classSubjects,
        enrollments,
        academicYearId: academicYearId || "default",
        term: termFilter,
        freezeToExplicitSnapshot: hasLocked,
      });

      const legacyNoCatalog = resolved.subjects.length === 0 && classSubjects.length === 0;
      const allowedKeys = new Set(resolved.subjects.map((s) => s.subject_key));
      const enrolledGrades = legacyNoCatalog
        ? rawGrades
        : rawGrades.filter((g) => allowedKeys.has(normalizeSubjectKey(g.subject)));

      const gradedKeys = new Set(enrolledGrades.map((g) => normalizeSubjectKey(g.subject)));
      const missingSubjects = legacyNoCatalog
        ? []
        : resolved.subjects.filter((s) => !gradedKeys.has(s.subject_key));

      const isComplete =
        !resolved.needsDepartmentReview &&
        (legacyNoCatalog
          ? enrolledGrades.length > 0
          : resolved.subjects.length > 0 && missingSubjects.length === 0);

      map.set(student.id, {
        student,
        cls,
        classSubjects,
        resolved,
        legacyNoCatalog,
        allowedKeys,
        enrolledGrades,
        missingSubjects,
        isComplete,
      });
    }
    return map;
  }, [students, classes, subjects, enrollments, grades, academicYearId, termFilter]);

  // Filter table grades strictly to each student's enrolled subjects so unoffered subjects never pollute admin views/totals
  const enrolledOnlyGrades = useMemo(() => {
    return grades.filter((g) => {
      const status = studentStatusMap.get(g.student_id);
      if (!status) return true;
      if (status.legacyNoCatalog) return true;
      return status.allowedKeys.has(normalizeSubjectKey(g.subject));
    });
  }, [grades, studentStatusMap]);

  const unassignedSssStudents = useMemo(() => {
    const list = [];
    for (const status of studentStatusMap.values()) {
      const st = status.student;
      if (["inactive", "transferred", "graduated"].includes(st.status)) continue;
      if (selectedClass !== "all" && st.class_id !== selectedClass) continue;
      if (status.resolved.needsDepartmentReview) {
        list.push(st);
      }
    }
    return list;
  }, [studentStatusMap, selectedClass]);

  // Lock / unlock in one bulk server call
  const lockMutation = useMutation({
    mutationFn: async ({ locked }) => {
      const filter = { school_id: school.id, term: termFilter, is_locked: !locked };
      if (academicYearId) filter.academic_year_id = academicYearId;
      if (selectedClass !== "all") filter.class_id = selectedClass;
      if (selectedSubject !== "all") filter.subject = selectedSubject;
      let updated = 0;
      let hasMore = true;
      while (hasMore) {
        const result = await base44.entities.GradeEntry.updateMany(filter, {
          $set: { is_locked: locked },
        });
        updated += result?.updated || 0;
        hasMore = !!result?.has_more;
      }
      return updated;
    },
    onSuccess: (count, { locked }) => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      if (count === 0) {
        toast.info(
          locked ? "These grades are already locked." : "These grades are already open for editing."
        );
        return;
      }
      toast.success(
        locked
          ? `${count} grade record${count === 1 ? "" : "s"} locked. Teachers can no longer edit them.`
          : `${count} grade record${count === 1 ? "" : "s"} unlocked. Teachers can edit them again.`
      );
    },
    onError: () => toast.error("Could not change the grade lock. Please try again."),
  });

  // Get set of student IDs who have at least one paid fee record for this term
  const paidStudentIds = useMemo(
    () => new Set(feeRecords.filter((r) => r.status === "paid").map((r) => r.student_id)),
    [feeRecords]
  );

  // Bulk publish: publishes ONLY complete students and ONLY their enrolled subjects
  const publishMutation = useMutation({
    mutationFn: async ({ paidOnly }) => {
      const candidateStudentIds = [...new Set(grades.map((g) => g.student_id).filter(Boolean))];
      let publishedStudentsCount = 0;
      let skippedIncompleteCount = 0;
      const toNotify = [];
      const publishIds = [];
      const unpublishIds = [];

      for (const sid of candidateStudentIds) {
        if (paidOnly && !paidStudentIds.has(sid)) continue;
        const status = studentStatusMap.get(sid);
        if (!status) continue;

        if (!status.isComplete || status.enrolledGrades.length === 0) {
          skippedIncompleteCount += 1;
          continue;
        }

        const enrolledIds = new Set(status.enrolledGrades.map((g) => g.id));
        const allStudentTermGrades = grades.filter((g) => g.student_id === sid);
        for (const g of allStudentTermGrades) {
          if (enrolledIds.has(g.id)) {
            publishIds.push(g.id);
          } else if (g.report_published) {
            // Unpublish any stray unenrolled subject grade so it never leaks
            unpublishIds.push(g.id);
          }
        }

        publishedStudentsCount += 1;
        toNotify.push({
          student_id: status.student.id,
          full_name: status.student.full_name,
          parent_email: status.student.parent_email,
          parent_name: status.student.parent_name,
        });
      }

      if (publishIds.length > 0) {
        await bulkUpdateGrades(publishIds.map((id) => ({ id, report_published: true })));
      }
      if (unpublishIds.length > 0) {
        await bulkUpdateGrades(unpublishIds.map((id) => ({ id, report_published: false })));
      }

      if (toNotify.length > 0) {
        await base44.functions.invoke("notifyReportCardPublished", {
          school_id: school.id,
          term: termFilter,
          school_name: school?.name,
          students: toNotify,
        });
      }

      return { publishedStudentsCount, skippedIncompleteCount };
    },
    onSuccess: ({ publishedStudentsCount, skippedIncompleteCount }) => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      setShowPublishDialog(false);
      if (publishedStudentsCount > 0) {
        const termLbl = TERM_OPTIONS.find((t) => t.value === termFilter)?.label || termFilter;
        setLastPublishMessage(
          `${termLbl} grades published for ${publishedStudentsCount} student${publishedStudentsCount === 1 ? "" : "s"} to Parent and Student portals.`
        );
        toast.success(
          `Published report cards for ${publishedStudentsCount} student${publishedStudentsCount === 1 ? "" : "s"} and notified parents`
        );
      }
      if (skippedIncompleteCount > 0) {
        toast.warning(
          `Skipped ${skippedIncompleteCount} student${skippedIncompleteCount === 1 ? "" : "s"} with incomplete enrolled subject scores or unassigned department.`
        );
      } else if (publishedStudentsCount === 0) {
        toast.info("No complete student results matched the selected filter.");
      }
    },
  });

  // Toggle lock for a single grade row
  const rowLockMutation = useMutation({
    mutationFn: async ({ id, locked }) => {
      await base44.entities.GradeEntry.update(id, { is_locked: locked });
      return { id, locked };
    },
    onSuccess: ({ locked }) => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      toast.success(locked ? "Grade record locked" : "Grade record unlocked");
    },
    onError: () => toast.error("Could not update grade lock."),
  });

  // Auto-select current academic year on load
  useEffect(() => {
    if (!academicYearId && academicYears.length > 0) {
      const current = academicYears.find((y) => y.is_current) || academicYears[0];
      if (current?.id) setAcademicYearId(current.id);
    }
  }, [academicYears, academicYearId]);

  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const uniqueSubjects = useMemo(
    () => [...new Set(enrolledOnlyGrades.map((g) => g.subject).filter(Boolean))].sort(),
    [enrolledOnlyGrades]
  );
  const filtered = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return enrolledOnlyGrades.filter((g) => {
      if (selectedSubject !== "all" && g.subject !== selectedSubject) return false;
      if (!q) return true;
      const st = studentById.get(g.student_id);
      const hay = `${st?.full_name || ""} ${st?.admission_number || ""} ${g.subject || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [enrolledOnlyGrades, selectedSubject, studentSearch, studentById]);
  const getStudentName = (id) => studentById.get(id)?.full_name || "Unknown";

  // Per-student publish toggle — validates enrolled subject completeness before publishing
  const studentPublishMutation = useMutation({
    mutationFn: async ({ studentId, publish, lock }) => {
      const student = students.find((s) => s.id === studentId);
      const cls = classes.find((c) => c.id === student?.class_id) || null;
      const filter = { school_id: school.id, student_id: studentId, term: termFilter };
      if (academicYearId) filter.academic_year_id = academicYearId;

      const [studentGradesRaw, classSubjectsRaw, studentEnrollmentsRaw] = await Promise.all([
        base44.entities.GradeEntry.filter(filter),
        student?.class_id
          ? base44.entities.Subject.filter({ school_id: school.id, class_id: student.class_id })
          : Promise.resolve([]),
        student?.class_id
          ? base44.entities.StudentSubjectEnrollment.filter({
              school_id: school.id,
              student_id: studentId,
              class_id: student.class_id,
              term: termFilter,
            })
          : Promise.resolve([]),
      ]);

      const studentGrades = toArray(studentGradesRaw);
      const classSubjects = toArray(classSubjectsRaw);
      const studentEnrollments = toArray(studentEnrollmentsRaw);

      if (!publish) {
        if (studentGrades.length === 0) {
          toast.info("No published grades to unpublish for this student.");
          return { studentId, publish, skipped: true };
        }
        await bulkUpdateGrades(
          studentGrades.map((g) => ({ id: g.id, report_published: false }))
        );
        return { studentId, publish };
      }

      const resolved = resolveStudentEnrolledSubjects({
        student,
        cls,
        classSubjects,
        enrollments: studentEnrollments,
        academicYearId: academicYearId || "default",
        term: termFilter,
      });

      if (resolved.needsDepartmentReview) {
        toast.error(
          "This senior secondary student has no department assigned. Assign a department before publishing."
        );
        return { studentId, publish, skipped: true };
      }

      const legacyNoCatalog = resolved.subjects.length === 0 && classSubjects.length === 0;
      const allowedKeys = new Set(resolved.subjects.map((s) => s.subject_key));
      const enrolledGrades = legacyNoCatalog
        ? studentGrades
        : studentGrades.filter((g) => allowedKeys.has(normalizeSubjectKey(g.subject)));

      const gradedKeys = new Set(enrolledGrades.map((g) => normalizeSubjectKey(g.subject)));
      const missing = legacyNoCatalog
        ? []
        : resolved.subjects.filter((s) => !gradedKeys.has(s.subject_key));

      if (missing.length > 0) {
        toast.error(
          `Incomplete results — missing scores for enrolled subject(s): ${missing
            .map((s) => s.subject_name)
            .join(", ")}`
        );
        return { studentId, publish, skipped: true };
      }

      if (enrolledGrades.length === 0) {
        toast.error("No enrolled subject grades found for this student in the selected term");
        return { studentId, publish, skipped: true };
      }

      const enrolledIds = new Set(enrolledGrades.map((g) => g.id));
      const publishPayload = lock
        ? { report_published: true, is_locked: true }
        : { report_published: true };
      const publishIds = [];
      const unpublishIds = [];
      for (const g of studentGrades) {
        if (enrolledIds.has(g.id)) publishIds.push(g.id);
        else if (g.report_published) unpublishIds.push(g.id);
      }
      if (publishIds.length > 0) {
        await bulkUpdateGrades(publishIds.map((id) => ({ id, ...publishPayload })));
      }
      if (unpublishIds.length > 0) {
        await bulkUpdateGrades(unpublishIds.map((id) => ({ id, report_published: false })));
      }

      if (student) {
        await base44.functions.invoke("notifyReportCardPublished", {
          school_id: school.id,
          term: termFilter,
          school_name: school?.name,
          students: [
            {
              student_id: student.id,
              full_name: student.full_name,
              parent_email: student.parent_email,
              parent_name: student.parent_name,
            },
          ],
        });
      }
      return { studentId, publish };
    },
    onSuccess: ({ publish, skipped }) => {
      if (skipped) return;
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      toast.success(
        publish ? "Report card published for student" : "Report card unpublished for student"
      );
    },
  });

  // Search across all active students (scoped to selectedClass if set) so incomplete/ungraded students are also visible
  const searchedStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const activeRoster = students.filter(
      (s) =>
        !["inactive", "transferred", "graduated"].includes(s.status) &&
        (selectedClass === "all" || s.class_id === selectedClass)
    );
    if (!q) {
      return selectedClass !== "all" ? activeRoster.map((s) => s.id) : [];
    }
    return activeRoster
      .filter(
        (s) =>
          (s.full_name || "").toLowerCase().includes(q) ||
          (s.admission_number || "").toLowerCase().includes(q)
      )
      .map((s) => s.id);
  }, [students, studentSearch, selectedClass]);

  const getClassName = (id) => classes.find((c) => c.id === id)?.name || "—";
  const publishSectionRef = useRef(null);
  const rootRef = useRef(null);
  const [showFab, setShowFab] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let scroller = root.parentElement;
    while (scroller && scroller !== document.body) {
      const style = getComputedStyle(scroller);
      if (/(auto|scroll)/.test(style.overflowY)) break;
      scroller = scroller.parentElement;
    }
    if (!scroller || scroller === document.body) scroller = window;

    const onScroll = () => {
      const top = scroller === window ? window.scrollY : scroller.scrollTop;
      const section = publishSectionRef.current;
      const sectionVisible =
        section && section.getBoundingClientRect().top < window.innerHeight * 0.85;
      setShowFab(top > 250 && !sectionVisible);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  const getScoreColor = (score) =>
    score >= 70
      ? "bg-emerald-50 text-emerald-700"
      : score >= 50
        ? "bg-amber-50 text-amber-700"
        : "bg-red-50 text-red-700";

  const columns = [
    {
      key: "student",
      label: "Student",
      render: (row) => <span className="font-medium">{getStudentName(row.student_id)}</span>,
    },
    {
      key: "class",
      label: "Class",
      render: (row) => {
        const st = students.find((s) => s.id === row.student_id);
        const deptText = st?.department ? departmentLabel(st.department, departments) : "";
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="secondary">{getClassName(row.class_id)}</Badge>
            {deptText && (
              <Badge variant="outline" className="text-[10px]">
                {deptText}
              </Badge>
            )}
          </div>
        );
      },
    },
    { key: "subject", label: "Subject", sortable: true },
    {
      key: "ca1",
      label: `CA1 /${schoolConfig.ca1_weight ?? 20}`,
      numeric: true,
      sortable: true,
      render: (row) => <span className="text-sm">{row.ca1 ?? "—"}</span>,
    },
    {
      key: "ca2",
      label: `CA2 /${schoolConfig.ca2_weight ?? 20}`,
      numeric: true,
      sortable: true,
      render: (row) => <span className="text-sm">{row.ca2 ?? "—"}</span>,
    },
    {
      key: "exam",
      label: `Exam /${schoolConfig.exam_weight ?? 60}`,
      numeric: true,
      sortable: true,
      render: (row) => <span className="text-sm">{row.exam ?? "—"}</span>,
    },
    {
      key: "total",
      label: "Total",
      numeric: true,
      sortable: true,
      align: "center",
      render: (row) => <Badge className={getScoreColor(row.total)}>{row.total ?? "—"}</Badge>,
    },
    {
      key: "grade",
      label: "Grade",
      align: "center",
      sortable: true,
      render: (row) => <span className="font-bold">{row.grade || "—"}</span>,
    },
    {
      key: "pos",
      label: "Pos.",
      numeric: true,
      sortable: true,
      sortAccessor: (row) => row.position,
      render: (row) => (row.position ? `#${row.position}` : "—"),
    },
    {
      key: "status",
      label: "",
      render: (row) => (
        <div className="flex gap-1">
          {row.is_locked && (
            <Badge className="bg-red-50 text-red-600">
              <Lock className="h-3 w-3 mr-1" />
              Locked
            </Badge>
          )}
          {row.report_published && (
            <Badge className="bg-emerald-50 text-emerald-600">Published</Badge>
          )}
          {!row.is_locked && !row.report_published && (
            <Badge className="bg-amber-50 text-amber-700">Unlocked</Badge>
          )}
        </div>
      ),
    },
  ];

  if (schoolLoading)
    return <PageSkeleton variant="plain" rows={5} label="Loading grades" />;

  const enrollModalClass = enrollModalStudent
    ? classes.find((c) => c.id === enrollModalStudent.class_id) || null
    : null;

  return (
    <div ref={rootRef}>
      <PageHeader
        title="Grades & Assessments"
        description="Manage enrolled subject results, locking, ranking policy, and report card publishing"
        actions={
          <Button variant="outline" onClick={openConfig} className="rounded-none">
            <Settings className="h-4 w-4 mr-2" />
            Grading Config
          </Button>
        }
      />

      {/* Alert banner for Senior Secondary students without an assigned department */}
      {unassignedSssStudents.length > 0 && (
        <div className="mb-5 border border-amber-500 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900">
              <p className="font-semibold">
                {unassignedSssStudents.length} senior secondary student
                {unassignedSssStudents.length === 1 ? " is" : "s are"} missing an academic department
                assignment.
              </p>
              <p className="mt-0.5 text-amber-800">
                Students without an assigned department are flagged for admin review and cannot have
                report cards published until their department and enrolled subjects are confirmed.
              </p>
            </div>
          </div>
          <Link
            to="/admin/subjects"
            className="inline-flex items-center px-3 py-1.5 bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 shrink-0"
          >
            Assign Departments
          </Link>
        </div>
      )}

      {/* Grading Config Panel */}
      {showConfig && configForm && (
        <Card className="border shadow-sm p-6 mb-6 rounded-none">
          <h3 className="font-semibold mb-4">Grading &amp; Ranking Settings</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-5">
            {[
              ["CA1 Max Marks", "ca1_weight"],
              ["CA2 Max Marks", "ca2_weight"],
              ["Exam Max Marks", "exam_weight"],
            ].map(([label, field]) => (
              <div key={field}>
                <Label className="text-xs">{label}</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={configForm[field] ?? 0}
                  onChange={(e) =>
                    setConfigForm((f) => ({ ...f, [field]: parseInt(e.target.value, 10) || 0 }))
                  }
                  className="mt-1 h-9 rounded-none"
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            <div>
              <Label className="text-xs">Class Position Ranking Policy</Label>
              <Select
                value={configForm.ranking_policy || "department_average"}
                onValueChange={(v) => setConfigForm((f) => ({ ...f, ranking_policy: v }))}
              >
                <SelectTrigger className="mt-1 h-9 rounded-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="department_average">
                    Department Cohort (Rank SSS peers within same department)
                  </SelectItem>
                  <SelectItem value="cohort_exact_subjects">
                    Exact Subject Combination (Rank peers with identical subjects)
                  </SelectItem>
                  <SelectItem value="class_average">
                    Whole Class by Enrolled Average
                  </SelectItem>
                  <SelectItem value="disabled">
                    Disable Class Position on Report Cards
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Averages and positions use only each student&apos;s enrolled subjects. Unoffered
                subjects never penalize totals or class positions.
              </p>
            </div>
            <div>
              <Label className="text-xs">Low Attendance Threshold (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={configForm.attendance_threshold || 75}
                onChange={(e) =>
                  setConfigForm((f) => ({
                    ...f,
                    attendance_threshold: parseInt(e.target.value, 10) || 75,
                  }))
                }
                className="mt-1 h-9 rounded-none"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() => saveConfigMutation.mutate(configForm)}
              disabled={saveConfigMutation.isPending}
              className="rounded-none"
            >
              {saveConfigMutation.isPending ? "Saving..." : "Save Config"}
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowConfig(false)}
              className="rounded-none"
            >
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {/* Filters & Actions */}
      <div className="flex flex-col gap-3 mb-5">
        <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
          <AcademicSessionTermFilter
            schoolId={school?.id}
            academicYearId={academicYearId}
            onAcademicYearChange={setAcademicYearId}
            term={termFilter}
            onTermChange={setTermFilter}
          />
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-full sm:w-48 h-10 rounded-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Classes</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={selectedSubject} onValueChange={setSelectedSubject}>
            <SelectTrigger className="w-full sm:w-48 h-10 rounded-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Enrolled Subjects</SelectItem>
              {uniqueSubjects.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => lockMutation.mutate({ locked: true })}
            disabled={lockMutation.isPending || enrolledOnlyGrades.length === 0}
            className="rounded-none flex-1 sm:flex-none"
          >
            <Lock className="h-4 w-4 mr-2" />
            Lock
          </Button>
          <Button
            variant="outline"
            onClick={() => lockMutation.mutate({ locked: false })}
            disabled={lockMutation.isPending || enrolledOnlyGrades.length === 0}
            className="rounded-none flex-1 sm:flex-none"
          >
            <Unlock className="h-4 w-4 mr-2" />
            Unlock
          </Button>
          <Button
            onClick={() => setShowPublishDialog(true)}
            disabled={enrolledOnlyGrades.length === 0}
            className="rounded-none flex-1 sm:flex-none"
          >
            <Send className="h-4 w-4 mr-2" />
            Publish &amp; Notify
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        paginate
        emptyMessage="No enrolled subject grades recorded for this term"
      />

      {/* Per-Student Enrollment Completeness & Publish / Unpublish */}
      <Card ref={publishSectionRef} className="border shadow-sm p-5 mt-6 rounded-none">
        <h3 className="font-semibold mb-1">Student Result Completeness &amp; Publishing</h3>
        <p className="text-sm text-muted-foreground mb-4">
          {selectedClass === "all"
            ? "Search for any student (or select a class above) to review enrolled subjects, check incomplete scores, and publish report cards."
            : "Review enrolled subject completeness and publish report cards for students in this class."}
        </p>
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9 h-10 rounded-none"
            placeholder="Search student name or admission number..."
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
          />
        </div>
        {(studentSearch.trim().length > 0 || selectedClass !== "all") &&
          (searchedStudents.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No active students found matching your filter.
            </p>
          ) : (
            <div className="space-y-2">
              {searchedStudents.map((studentId) => {
                const status = studentStatusMap.get(studentId);
                const student = status?.student || students.find((s) => s.id === studentId);
                const cls = status?.cls || classes.find((c) => c.id === student?.class_id);
                const enrolledGrades = status?.enrolledGrades || [];
                const enrolledCount = status?.legacyNoCatalog
                  ? enrolledGrades.length
                  : status?.resolved?.subjects?.length || 0;
                const gradedCount = enrolledGrades.length;
                const missingSubjects = status?.missingSubjects || [];
                const needsDept = Boolean(status?.resolved?.needsDepartmentReview);
                const isPublished = enrolledGrades.some((g) => g.report_published);
                const isPending =
                  studentPublishMutation.isPending &&
                  studentPublishMutation.variables?.studentId === studentId;
                const deptName = student?.department
                  ? departmentLabel(student.department, departments)
                  : "";

                return (
                  <div
                    key={studentId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 border border-border bg-muted/20"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-8 w-8 bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0 mt-0.5">
                        {getStudentName(studentId).charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium text-sm truncate">
                            {getStudentName(studentId)}
                          </p>
                          {deptName && (
                            <Badge variant="outline" className="text-[10px]">
                              {deptName}
                            </Badge>
                          )}
                          {needsDept && (
                            <Badge className="bg-amber-100 text-amber-900 border border-amber-400 text-[10px]">
                              Needs Department
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {cls?.name || "—"} · {gradedCount}/{enrolledCount} enrolled subject(s)
                          graded
                        </p>
                        {!needsDept && missingSubjects.length > 0 && (
                          <p className="text-[11px] text-amber-700 font-medium mt-0.5">
                            Incomplete — missing:{" "}
                            {missingSubjects
                              .slice(0, 4)
                              .map((s) => s.subject_name)
                              .join(", ")}
                            {missingSubjects.length > 4
                              ? ` (+${missingSubjects.length - 4} more)`
                              : ""}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      {!needsDept && enrolledCount > 0 && (
                        <Badge
                          className={
                            missingSubjects.length === 0
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          }
                        >
                          {missingSubjects.length === 0 ? "Complete" : "Incomplete"}
                        </Badge>
                      )}
                      <Badge
                        className={
                          isPublished
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-muted text-muted-foreground"
                        }
                      >
                        {isPublished ? "Published" : "Unpublished"}
                      </Badge>
                      <StudentReportCardButton
                        studentId={studentId}
                        classId={student?.class_id}
                        schoolId={school?.id}
                        term={termFilter}
                        academicYearId={academicYearId}
                        label="Preview"
                        subscription={subscription}
                      />
                      {student && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-none"
                          onClick={() => setEnrollModalStudent(student)}
                        >
                          <BookOpen className="h-3.5 w-3.5 mr-1.5" />
                          Subjects
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-none"
                        onClick={() =>
                          setEditStudent(
                            student || { id: studentId, full_name: getStudentName(studentId) }
                          )
                        }
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1.5" />
                        Edit grades
                      </Button>
                      <Button
                        size="sm"
                        variant={isPublished ? "outline" : "default"}
                        className="rounded-none"
                        disabled={isPending}
                        onClick={() =>
                          studentPublishMutation.mutate({ studentId, publish: !isPublished })
                        }
                      >
                        {isPending ? (
                          <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        ) : isPublished ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 mr-1.5" />
                            Unpublish
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 mr-1.5" />
                            Publish
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
      </Card>

      {/* Floating scroll-to-publish button */}
      <button
        onClick={() =>
          publishSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
        }
        className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-none bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 transition-all duration-300 text-sm font-medium ${
          showFab
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 translate-y-4 pointer-events-none"
        }`}
        title="Jump to Publish / Unpublish"
      >
        <ArrowDown className="h-4 w-4" />
        Publish Students
      </button>

      {/* Publish Dialog */}
      <Dialog open={showPublishDialog} onOpenChange={setShowPublishDialog}>
        <DialogContent className="sm:max-w-md rounded-none">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="h-5 w-5" />
              Publish Report Cards
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              Choose which students&apos; report cards to publish for{" "}
              <strong>
                {termFilter.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
              </strong>
              . Only students with complete scores across all of their enrolled subjects are
              published:
            </p>
            <div className="space-y-3">
              <button
                onClick={() => publishMutation.mutate({ paidOnly: true })}
                disabled={publishMutation.isPending}
                className="w-full flex items-start gap-3 p-4 rounded-none border-2 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 transition-colors text-left"
              >
                <div className="h-5 w-5 bg-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-white text-xs font-bold">✓</span>
                </div>
                <div>
                  <p className="font-semibold text-emerald-800">Paid &amp; Complete Students Only</p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Publish for students with complete enrolled subject grades who have at least one
                    fee marked <strong>Paid</strong> this term ({paidStudentIds.size} paid students)
                  </p>
                </div>
              </button>
              <button
                onClick={() => publishMutation.mutate({ paidOnly: false })}
                disabled={publishMutation.isPending}
                className="w-full flex items-start gap-3 p-4 rounded-none border-2 border-border bg-card hover:bg-muted transition-colors text-left"
              >
                <div className="h-5 w-5 bg-muted-foreground flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-white text-xs font-bold">★</span>
                </div>
                <div>
                  <p className="font-semibold">All Complete Students</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Publish report cards for all students with complete enrolled subject results
                    regardless of fee payment status
                  </p>
                </div>
              </button>
            </div>
            {publishMutation.isPending && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <AppLoader className="h-auto" />
                Publishing complete enrolled results and notifying parents...
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowPublishDialog(false)}
              disabled={publishMutation.isPending}
              className="rounded-none"
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Correct enrolled grades for one student — unlock, edit, then republish */}
      <StudentGradeEditor
        open={!!editStudent}
        onClose={() => setEditStudent(null)}
        student={editStudent}
        school={school}
        term={termFilter}
        academicYearId={academicYearId}
        gradeScale={schoolConfig.grade_scale}
        weights={{
          ca1: schoolConfig.ca1_weight ?? 20,
          ca2: schoolConfig.ca2_weight ?? 20,
          exam: schoolConfig.exam_weight ?? 60,
        }}
        subscription={subscription}
        onChanged={() => qc.invalidateQueries({ queryKey: ["grade-entries"] })}
        onRepublish={() =>
          studentPublishMutation.mutateAsync({
            studentId: editStudent.id,
            publish: true,
            lock: true,
          })
        }
      />

      {/* Adjust enrolled subjects / department for one student */}
      <StudentSubjectEnrollmentModal
        open={!!enrollModalStudent}
        onClose={() => setEnrollModalStudent(null)}
        student={enrollModalStudent}
        cls={enrollModalClass}
        school={school}
        departments={departments}
        academicYears={academicYears}
        defaultAcademicYearId={academicYearId}
        defaultTerm={termFilter}
      />
    </div>
  );
}