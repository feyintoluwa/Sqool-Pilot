import { useState, useRef, useEffect, useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { bulkUpdateGrades } from "@/lib/bulkWrites";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { getActiveTermValue } from "@/lib/academicTerm";
import { useSubscription } from "@/hooks/useSubscription";
import { useSchoolDepartments, departmentLabel } from "@/lib/departments";
import {
  resolveStudentEnrolledSubjects,
  normalizeSubjectKey,
} from "@/lib/subjectEnrollment";
import { DEFAULT_GRADING_KEY, downloadBulkReportCardsPdf } from "@/lib/reportCardPdf";
import { filterValidFeeRecords, isStudentFeeCleared } from "@/lib/feeUtils";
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
  Lock,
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
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { canUseFeature } from "@/lib/subscriptionConfig";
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
  const { school, adminLevel, loading: schoolLoading } = useSchoolContext();
  const isScopedAdmin = adminLevel === "primary" || adminLevel === "secondary";
  const outletCtx = useOutletContext() || {};
  const { subscription } = useSubscription(school?.id);
  const { departments } = useSchoolDepartments(school?.id);

  const [academicYearId, setAcademicYearId] = useState("");
  const [termFilter, setTermFilter] = useState("term_1");
  const [termInitialized, setTermInitialized] = useState(false);
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [showConfig, setShowConfig] = useState(false);
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [visibleScoreCount, setVisibleScoreCount] = useState(40);
  const [lastPublishMessage, setLastPublishMessage] = useState("");
  const [editStudent, setEditStudent] = useState(null);
  const [enrollModalStudent, setEnrollModalStudent] = useState(null);
  const [bulkPdfProgress, setBulkPdfProgress] = useState(null); // { done, total } | null
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const qc = useQueryClient();

  const canBulkPdf = canUseFeature(subscription, "reportCardBulkExport");

  const handleBulkExportPdf = async () => {
    if (!canBulkPdf) {
      setUpgradeFeature("reportCardBulkExport");
      return;
    }
    if (!school?.id || selectedClass === "all" || bulkPdfProgress) return;
    const targetIds = searchedStudents.filter((sid) => {
      const st = studentStatusMap.get(sid)?.student || studentById.get(sid);
      return st?.class_id;
    });
    if (targetIds.length === 0) {
      toast.error("No active students to export in this class.");
      return;
    }

    setBulkPdfProgress({ done: 0, total: targetIds.length });
    const cards = [];
    let failed = 0;
    const CONCURRENCY = 3;
    let cursor = 0;

    const worker = async () => {
      while (cursor < targetIds.length) {
        const idx = cursor++;
        const sid = targetIds[idx];
        const st = studentStatusMap.get(sid)?.student || studentById.get(sid);
        try {
          const res = await base44.functions.invoke("generateReportCard", {
            student_id: sid,
            class_id: st?.class_id || selectedClass,
            school_id: school.id,
            term: termFilter,
            academic_year_id: academicYearId || null,
          });
          if (res?.data?.report_card) {
            cards[idx] = res.data.report_card;
          } else {
            failed++;
          }
        } catch {
          failed++;
        } finally {
          setBulkPdfProgress((prev) =>
            prev ? { done: prev.done + 1, total: prev.total } : null
          );
        }
      }
    };

    try {
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, targetIds.length) }, () => worker())
      );
      const validCards = cards.filter(Boolean);
      if (validCards.length === 0) {
        toast.error("Could not generate report cards for this class.");
        return;
      }
      const clsName = (classes.find((c) => c.id === selectedClass)?.name || "Class")
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, "_");
      const termLbl = TERM_OPTIONS.find((t) => t.value === termFilter)?.label || termFilter;
      await downloadBulkReportCardsPdf(
        validCards,
        `Report_Cards_${clsName}_${termLbl.replace(/\s+/g, "_")}.pdf`
      );
      toast.success(
        failed > 0
          ? `Downloaded ${validCards.length} report cards (${failed} skipped)`
          : `Downloaded ${validCards.length} report cards in one PDF`
      );
    } catch (err) {
      toast.error(err?.message || "Bulk PDF export failed.");
    } finally {
      setBulkPdfProgress(null);
    }
  };

  const { data: rawGrades = [], isLoading } = useQuery({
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

  const { data: rawStudents = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Student.filter({ school_id: school.id })
            .then(toArray)
            .then((rows) => rows.filter((s) => !s.is_archived))
        : [],
    enabled: !!school,
  });

  const { data: rawClasses = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      school ? base44.entities.Class.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const classes = useMemo(
    () => (isScopedAdmin ? rawClasses.filter((c) => c.level === adminLevel) : rawClasses),
    [rawClasses, isScopedAdmin, adminLevel]
  );
  const allowedClassIds = useMemo(() => new Set(classes.map((c) => c.id)), [classes]);
  const students = useMemo(
    () => (isScopedAdmin ? rawStudents.filter((s) => allowedClassIds.has(s.class_id)) : rawStudents),
    [rawStudents, isScopedAdmin, allowedClassIds]
  );
  const grades = useMemo(
    () => (isScopedAdmin ? rawGrades.filter((g) => allowedClassIds.has(g.class_id)) : rawGrades),
    [rawGrades, isScopedAdmin, allowedClassIds]
  );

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

  const { data: schoolFees = [], isFetched: schoolFeesFetched } = useQuery({
    queryKey: ["fees", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Fee.filter({ school_id: school.id }, undefined, 1000).then(toArray)
        : [],
    enabled: !!school,
  });

  const { data: rawFeeRecords = [] } = useQuery({
    queryKey: ["fee-records", school?.id, termFilter],
    queryFn: () =>
      school
        ? base44.entities.FeeRecord.filter(
            { school_id: school.id, term: termFilter },
            undefined,
            5000
          ).then(toArray)
        : [],
    enabled: !!school,
  });

  const feeRecords = useMemo(
    () => (schoolFeesFetched ? filterValidFeeRecords(rawFeeRecords, schoolFees) : rawFeeRecords),
    [rawFeeRecords, schoolFees, schoolFeesFetched]
  );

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

  // Get set of student IDs who have cleared ALL valid fee records for this term
  const paidStudentIds = useMemo(() => {
    const byStudent = new Map();
    for (const r of feeRecords) {
      if (!r?.student_id) continue;
      if (!byStudent.has(r.student_id)) byStudent.set(r.student_id, []);
      byStudent.get(r.student_id).push(r);
    }
    const cleared = new Set();
    for (const [sid, recs] of byStudent.entries()) {
      if (isStudentFeeCleared(recs, schoolFees)) cleared.add(sid);
    }
    return cleared;
  }, [feeRecords, schoolFees]);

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

  // Auto-select current academic year & active term on load
  useEffect(() => {
    if (academicYears.length === 0) return;
    const current = academicYears.find((y) => y.is_current) || academicYears[0];
    if (!academicYearId && current?.id) {
      setAcademicYearId(current.id);
    }
    if (!termInitialized && current) {
      setTermFilter(getActiveTermValue(current));
      setTermInitialized(true);
    }
  }, [academicYears, academicYearId, termInitialized]);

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
      const style = window.getComputedStyle(scroller);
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
    return <PageSkeleton variant="band" rows={5} label="Loading grades" />;

  const enrollModalClass = enrollModalStudent
    ? classes.find((c) => c.id === enrollModalStudent.class_id) || null
    : null;

  const activeSessionName =
    academicYears.find((y) => y.id === academicYearId)?.name ||
    academicYears.find((y) => y.is_current)?.name ||
    String(new Date().getFullYear());
  const activeTermLabel = TERM_OPTIONS.find((t) => t.value === termFilter)?.label || "Term 1";

  const allFilteredLocked =
    filtered.length > 0 && filtered.every((g) => Boolean(g.is_locked));
  const anyFilteredPublished = filtered.some((g) => Boolean(g.report_published));
  const allFilteredPublished =
    filtered.length > 0 && filtered.every((g) => Boolean(g.report_published));

  const governanceLabel = `${allFilteredPublished ? "Published" : anyFilteredPublished ? "Partial" : "Draft"} · ${
    allFilteredLocked ? "Locked" : "Unlocked"
  }`;

  const caMax = (schoolConfig.ca1_weight ?? 20) + (schoolConfig.ca2_weight ?? 20);
  const examMax = schoolConfig.exam_weight ?? 60;
  const visibleGrades = filtered.slice(0, visibleScoreCount);

  const handleRefresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["grade-entries"] }),
      qc.invalidateQueries({ queryKey: ["students", school?.id] }),
      qc.invalidateQueries({ queryKey: ["subject-enrollments"] }),
    ]);
  };

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        ref={rootRef}
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Administrative Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                {school?.name || "SQOOL PILOT"}
              </span>
              <span className="text-[14px] leading-[20px] font-normal text-white/95 truncate">
                Administration
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openConfig}
                aria-label="Grading settings"
                className="inline-flex items-center gap-1.5 px-2.5 h-10 border border-white/40 text-white bg-[#0A52D4] text-[12px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
              >
                <Icon name="tune" style={{ fontSize: "18px" }} />
                <span className="hidden sm:inline">Grading config</span>
              </button>
              <button
                type="button"
                onClick={() => outletCtx.toggleSidebar?.()}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
              >
                <Icon name="menu" style={{ fontSize: "20px" }} />
              </button>
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[12px] leading-[16px] text-white/90 tabular-nums">
                {activeSessionName} · {activeTermLabel}
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white text-balance"
              >
                Grades &amp; assessment
              </h1>
            </div>
            <button
              type="button"
              onClick={openConfig}
              aria-label="Grading settings"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
            >
              <Icon name="tune" style={{ fontSize: "20px" }} />
            </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3 lg:px-6 lg:pt-4">
          {/* Alert banner for Senior Secondary students without an assigned department */}
          {unassignedSssStudents.length > 0 && (
            <div className="border-y lg:border border-[#D97706] bg-[#FEF3C7] dark:bg-amber-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertTriangle className="h-4 w-4 text-[#78350F] dark:text-amber-300 shrink-0 mt-0.5" />
                <div className="text-[12px] text-[#78350F] dark:text-amber-200">
                  <p className="font-semibold">
                    {unassignedSssStudents.length} senior secondary student
                    {unassignedSssStudents.length === 1 ? " is" : "s are"} missing an academic department.
                  </p>
                  <p className="mt-0.5 opacity-90">
                    Assign departments before publishing their report cards.
                  </p>
                </div>
              </div>
              <Link
                to="/admin/subjects"
                className="inline-flex items-center px-3 py-1.5 bg-[#78350F] text-white text-[11px] uppercase tracking-[0.6px] font-semibold hover:bg-[#5C280B] shrink-0 rounded-none"
              >
                Assign Departments
              </Link>
            </div>
          )}

          {/* Grading Config Panel */}
          {showConfig && configForm && (
            <section className="bg-white dark:bg-[#1D1F27] border-y lg:border border-[#0A52D4] px-4 lg:px-6 py-4 flex flex-col gap-4 rounded-none">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className={LABEL_CLS}>ASSESSMENT WEIGHTS &amp; RANKING</span>
                  <h3 style={FONT_HEADLINE} className="text-[18px] font-bold">
                    Grading &amp; ranking settings
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfig(false)}
                  aria-label="Close config"
                  className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center rounded-none"
                >
                  <Icon name="close" style={{ fontSize: "18px" }} />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  ["CA1 Max", "ca1_weight"],
                  ["CA2 Max", "ca2_weight"],
                  ["Exam Max", "exam_weight"],
                ].map(([label, field]) => (
                  <div key={field} className="flex flex-col gap-1">
                    <Label className={LABEL_CLS}>{label}</Label>
                    <Input
                      type="number"
inputMode="decimal"
                      min={0}
                      max={100}
                      value={configForm[field] ?? ""}
                      onChange={(e) =>
                        setConfigForm((f) => ({
                          ...f,
                          [field]: e.target.value === "" ? "" : parseInt(e.target.value, 10),
                        }))
                      }
                      onBlur={(e) => {
                        if (e.target.value === "") setConfigForm((f) => ({ ...f, [field]: 0 }));
                      }}
                      className="h-10 rounded-none font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <Label className={LABEL_CLS}>Class Position Ranking Policy</Label>
                  <Select
                    value={configForm.ranking_policy || "department_average"}
                    onValueChange={(v) => setConfigForm((f) => ({ ...f, ranking_policy: v }))}
                  >
                    <SelectTrigger className="h-10 rounded-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="department_average">
                        Department Cohort (Rank SSS peers within same department)
                      </SelectItem>
                      <SelectItem value="cohort_exact_subjects">
                        Exact Subject Combination (Rank peers with identical subjects)
                      </SelectItem>
                      <SelectItem value="class_average">Whole Class by Enrolled Average</SelectItem>
                      <SelectItem value="disabled">Disable Class Position on Report Cards</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className={LABEL_CLS}>Low Attendance Threshold (%)</Label>
                  <Input
                    type="number"
inputMode="decimal"
                    min={0}
                    max={100}
                    value={configForm.attendance_threshold ?? ""}
                    onChange={(e) =>
                      setConfigForm((f) => ({
                        ...f,
                        attendance_threshold:
                          e.target.value === "" ? "" : parseInt(e.target.value, 10),
                      }))
                    }
                    onBlur={(e) => {
                      if (e.target.value === "") {
                        setConfigForm((f) => ({ ...f, attendance_threshold: 75 }));
                      }
                    }}
                    className="h-10 rounded-none font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
                <Button variant="outline" onClick={() => setShowConfig(false)} className="rounded-none">
                  Cancel
                </Button>
                <Button
                  onClick={() => saveConfigMutation.mutate(configForm)}
                  disabled={saveConfigMutation.isPending}
                  className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
                >
                  {saveConfigMutation.isPending ? "Saving..." : "Save config"}
                </Button>
              </div>
            </section>
          )}

          {/* Section 1: Student Search & Academic Filters */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
              <Icon
                name="search"
                className="text-[#434654] dark:text-[#C3C6D7] pl-3 shrink-0"
                style={{ fontSize: "20px" }}
              />
              <input
                type="search"
                aria-label="Search student name or admission number"
                placeholder="Search student or admission no..."
                value={studentSearch}
                onChange={(e) => {
                  setStudentSearch(e.target.value);
                  setVisibleScoreCount(40);
                }}
                className="w-full bg-transparent border-0 px-2.5 py-2.5 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none focus:ring-0 rounded-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="filter-session" className={LABEL_CLS}>
                  SESSION
                </label>
                <select
                  id="filter-session"
                  value={academicYearId}
                  onChange={(e) => setAcademicYearId(e.target.value)}
                  style={FONT_MONO}
                  className={`${SELECT_CLS} text-[13px] font-semibold`}
                >
                  {academicYears.length === 0 ? (
                    <option value="">Current session</option>
                  ) : (
                    academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="filter-term" className={LABEL_CLS}>
                  TERM
                </label>
                <select
                  id="filter-term"
                  value={termFilter}
                  onChange={(e) => setTermFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  {TERM_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="filter-class" className={LABEL_CLS}>
                  CLASS
                </label>
                <select
                  id="filter-class"
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setVisibleScoreCount(40);
                  }}
                  className={SELECT_CLS}
                >
                  <option value="all">All classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="filter-subject" className={LABEL_CLS}>
                  SUBJECT
                </label>
                <select
                  id="filter-subject"
                  value={selectedSubject}
                  onChange={(e) => {
                    setSelectedSubject(e.target.value);
                    setVisibleScoreCount(40);
                  }}
                  className={SELECT_CLS}
                >
                  <option value="all">All subjects</option>
                  {uniqueSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Section 2: Grade Governance (Lock / Unlock & Publish) */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL_CLS}>GRADE GOVERNANCE</span>
              <span
                className={`px-2 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none shrink-0 ${
                  allFilteredPublished
                    ? "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]"
                    : "bg-[#FEF3C7] dark:bg-amber-900/40 text-[#78350F] dark:text-amber-200"
                }`}
              >
                {governanceLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={lockMutation.isPending || enrolledOnlyGrades.length === 0}
                onClick={() => lockMutation.mutate({ locked: !allFilteredLocked })}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 disabled:opacity-50"
              >
                <Icon name={allFilteredLocked ? "lock_open" : "lock"} style={{ fontSize: "18px" }} />
                <span>{allFilteredLocked ? "Unlock grades" : "Lock grades"}</span>
              </button>

              <button
                type="button"
                disabled={enrolledOnlyGrades.length === 0}
                onClick={() => setShowPublishDialog(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-50"
              >
                <Icon name="publish" style={{ fontSize: "18px" }} />
                <span>Publish grades</span>
              </button>
            </div>

            {lastPublishMessage && (
              <div className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex items-start gap-2 rounded-none">
                <Icon name="check_circle" className="text-[#0A52D4] shrink-0" style={{ fontSize: "18px" }} />
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  {lastPublishMessage}
                </p>
              </div>
            )}
          </section>

          {/* Section 3: Student Assessment Records */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Student scores
              </h2>
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                {filtered.length} {filtered.length === 1 ? "record" : "records"}
              </span>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                Loading assessment records…
              </div>
            ) : visibleGrades.length === 0 ? (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-4 py-8 text-center flex flex-col items-center gap-1">
                <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  No enrolled subject grades recorded for this term
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  Adjust your session, term, class, or subject filters above.
                </p>
              </div>
            ) : (
              <>
                <ul className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {visibleGrades.map((row) => {
                    const st = studentById.get(row.student_id);
                    const total = row.total ?? 0;
                    const caSum = (Number(row.ca1) || 0) + (Number(row.ca2) || 0);
                    const examScore = row.exam ?? 0;
                    const scoreBadgeCls =
                      total >= 75
                        ? "bg-[#0A52D4] text-white"
                        : total >= 50
                          ? "bg-[#FEF3C7] text-[#78350F]"
                          : "bg-[#FFDAD6] text-[#93000A]";
                    const isLocked = Boolean(row.is_locked);
                    const isRowLocking =
                      rowLockMutation.isPending && rowLockMutation.variables?.id === row.id;

                    return (
                      <li
                        key={row.id}
                        className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3 flex flex-col gap-2.5 rounded-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                            <Link
                              to={`/admin/students/${row.student_id}`}
                              style={FONT_HEADLINE}
                              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:text-[#0A52D4] dark:hover:text-[#B4C5FF] truncate"
                            >
                              {st?.full_name || "Unknown"}
                            </Link>
                            <span
                              style={FONT_MONO}
                              className="text-[12px] leading-[18px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums truncate"
                            >
                              {[st?.admission_number || "No ID", getClassName(row.class_id)]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>

                          <span
                            style={FONT_MONO}
                            className={`px-2 py-1 text-[13px] leading-[18px] font-semibold tabular-nums rounded-none shrink-0 ${scoreBadgeCls}`}
                          >
                            {row.total != null ? `${row.total}%` : "—"}
                            {row.grade ? ` · ${row.grade}` : ""}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-2">
                          <div className="flex flex-col min-w-0">
                            <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                              {row.subject || "Subject"}
                            </span>
                            <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                              CA {caSum}/{caMax} · Exam {examScore}/{examMax}
                              {row.report_published ? " · Published" : ""}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={isRowLocking}
                            onClick={() =>
                              rowLockMutation.mutate({ id: row.id, locked: !isLocked })
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 border text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none shrink-0 transition-colors ${
                              isLocked
                                ? "border-[#0A52D4] bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]"
                                : "border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED]"
                            }`}
                          >
                            <Icon name={isLocked ? "lock" : "lock_open"} style={{ fontSize: "15px" }} />
                            <span>{isLocked ? "Locked" : "Unlocked"}</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {filtered.length > visibleScoreCount && (
                  <button
                    type="button"
                    onClick={() => setVisibleScoreCount((n) => n + 40)}
                    className="w-full py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[12px] font-semibold uppercase tracking-[0.5px] text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#EDEDF8] rounded-none"
                  >
                    Load more ({filtered.length - visibleScoreCount} remaining)
                  </button>
                )}
              </>
            )}
          </section>

          {/* Section 4: Per-Student Enrollment Completeness & Individual Publish / Report Card */}
          {(studentSearch.trim().length > 0 || selectedClass !== "all") && (
            <section
              ref={publishSectionRef}
              className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <span className={LABEL_CLS}>INDIVIDUAL REPORT CARDS</span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Student completeness &amp; publishing
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {selectedClass !== "all" && searchedStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkExportPdf}
                      disabled={Boolean(bulkPdfProgress)}
                      className="inline-flex items-center gap-1.5 px-3 h-8 border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] dark:border-[#B4C5FF] hover:bg-[#DBE1FF]/30 disabled:opacity-60 text-[11px] font-semibold uppercase tracking-[0.4px] rounded-none"
                    >
                      <Icon name={canBulkPdf ? "picture_as_pdf" : "lock"} style={{ fontSize: "15px" }} />
                      <span>
                        {bulkPdfProgress
                          ? `Exporting ${bulkPdfProgress.done}/${bulkPdfProgress.total}…`
                          : "Bulk PDF"}
                      </span>
                    </button>
                  )}
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                    {searchedStudents.length} shown
                  </span>
                </div>
              </div>

              {searchedStudents.length === 0 ? (
                <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] py-3">
                  No active students found matching your filter.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {searchedStudents.map((studentId) => {
                    const status = studentStatusMap.get(studentId);
                    const student = status?.student || studentById.get(studentId);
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
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/60 dark:bg-[#191B23] rounded-none"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-[14px] truncate">
                              {getStudentName(studentId)}
                            </p>
                            {deptName && (
                              <Badge variant="outline" className="text-[10px] rounded-none">
                                {deptName}
                              </Badge>
                            )}
                            {needsDept && (
                              <Badge className="bg-[#FEF3C7] text-[#78350F] border border-[#D97706] text-[10px] rounded-none">
                                Needs Department
                              </Badge>
                            )}
                          </div>
                          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5 tabular-nums">
                            {cls?.name || "—"} · {gradedCount}/{enrolledCount} enrolled subject(s) graded
                          </p>
                          {!needsDept && missingSubjects.length > 0 && (
                            <p className="text-[11px] text-[#78350F] dark:text-amber-300 font-medium mt-0.5">
                              Missing:{" "}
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

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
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
                              variant="outline"
                              className="rounded-none h-8 text-xs"
                              onClick={() => setEnrollModalStudent(student)}
                            >
                              <BookOpen className="h-3.5 w-3.5 mr-1" />
                              Subjects
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-none h-8 text-xs"
                            onClick={() =>
                              setEditStudent(
                                student || { id: studentId, full_name: getStudentName(studentId) }
                              )
                            }
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant={isPublished ? "outline" : "default"}
                            className={`rounded-none h-8 text-xs ${!isPublished ? "bg-[#0A52D4] hover:bg-[#003CA4]" : ""}`}
                            disabled={isPending}
                            onClick={() =>
                              studentPublishMutation.mutate({ studentId, publish: !isPublished })
                            }
                          >
                            {isPending ? (
                              <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                            ) : isPublished ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5 mr-1" />
                                Unpublish
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5 mr-1" />
                                Publish
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>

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

      <UpgradeModal
        open={Boolean(upgradeFeature)}
        onClose={() => setUpgradeFeature(null)}
        featureKey={upgradeFeature || "reportCardBulkExport"}
        currentPlan={subscription?.current_plan}
      />
      </div>
    </PullToRefresh>
  );
}