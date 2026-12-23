import { useState, useMemo, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { Pencil, Camera, Upload, Loader2, Trash2 } from "@/lib/icons";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import usePhotoUrls from "@/hooks/usePhotoUrls";
import { uploadStudentPhoto } from "@/lib/photoStorage";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate, filterExpectedSchoolDayRecords } from "@/lib/schoolCalendar";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/lib/AuthContext";
import { filterValidFeeRecords, toArray as feeToArray } from "@/lib/feeUtils";
import { canUseFeature } from "@/lib/subscriptionConfig";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import ParentInviteModal from "@/components/admin/ParentInviteModal";
import ArchiveRecordDialog from "@/components/admin/ArchiveRecordDialog";
import BackLink from "@/components/shared/BackLink";
import { downloadReportCardPdf } from "@/lib/reportCardPdf";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PullToRefresh from "@/components/shared/PullToRefresh";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import StudentForm from "@/components/students/StudentForm";
import StudentActionsMenu from "@/components/students/StudentActionsMenu";
import StudentSubjectEnrollmentModal from "@/components/students/StudentSubjectEnrollmentModal";
import { departmentLabel, useSchoolDepartments } from "@/lib/departments";
import {
  isSeniorSecondaryClass,
  resolveStudentEnrolledSubjects,
  syncStudentTermEnrollments,
} from "@/lib/subjectEnrollment";
import { archiveAndDelete } from "@/lib/recycleBin";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function getInitials(name, fallback = "ST") {
  const words = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function formatHomeroomName(fullName) {
  if (!fullName) return "";
  const honorifics = new Set(["mr", "mr.", "mrs", "mrs.", "ms", "ms.", "miss", "dr", "dr.", "prof", "prof."]);
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((p) => !honorifics.has(p.toLowerCase()));
  if (parts.length === 0) return fullName.trim();
  if (parts.length === 1) return parts[0];
  return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
}

function padTwo(n) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function capitalizeWord(val) {
  if (!val) return "";
  const str = String(val).trim();
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
}

function formatDateSafe(d) {
  if (!d) return "—";
  try {
    return format(parseISO(d), "dd MMM yyyy");
  } catch {
    return String(d);
  }
}

function formatPrettyTerm(rawTerm) {
  if (!rawTerm) return "";
  if (rawTerm === "term_1") return "First Term";
  if (rawTerm === "term_2") return "Second Term";
  if (rawTerm === "term_3") return "Third Term";
  return rawTerm;
}

function getHeaderStatusBadge(student, todayStatus) {
  if (student?.status === "inactive") {
    return { label: "Inactive", className: "bg-[#FFDAD6] text-[#93000A]" };
  }
  if (student?.status === "transferred") {
    return { label: "Transferred", className: "bg-[#FEF3C7] text-[#78350F]" };
  }
  if (student?.status === "graduated") {
    return { label: "Graduated", className: "bg-[#DBE1FF] text-[#1B2E5F]" };
  }
  if (todayStatus === "closed") {
    return { label: "School closed", className: "bg-[#E7E7F2] text-[#434654]" };
  }
  if (todayStatus === "present") {
    return { label: "In today", className: "bg-[#DCFCE7] text-[#14532D]" };
  }
  if (todayStatus === "late") {
    return { label: "Late today", className: "bg-[#FEF3C7] text-[#78350F]" };
  }
  if (todayStatus === "absent") {
    return { label: "Absent today", className: "bg-[#FFDAD6] text-[#93000A]" };
  }
  if (todayStatus === "excused") {
    return { label: "Excused today", className: "bg-[#DBE1FF] text-[#1B2E5F]" };
  }
  return { label: "Active", className: "bg-[#DCFCE7] text-[#14532D]" };
}

function getAttendanceBadge(status) {
  if (status === "present") return { label: "Present", className: "bg-[#DCFCE7] text-[#14532D]" };
  if (status === "late") return { label: "Late", className: "bg-[#FEF3C7] text-[#78350F]" };
  if (status === "excused") return { label: "Excused", className: "bg-[#DBE1FF] text-[#1B2E5F]" };
  return { label: "Absent", className: "bg-[#FFDAD6] text-[#93000A]" };
}

function getFeeBadge(record) {
  const due = Number(record?.amount_due) || 0;
  const paid = Number(record?.amount_paid) || 0;
  if (record?.status === "paid" || (due > 0 && paid >= due)) {
    return { label: "Paid", className: "bg-[#DCFCE7] text-[#14532D]" };
  }
  if (record?.status === "overdue" || record?.flagged) {
    return { label: "Overdue", className: "bg-[#FFDAD6] text-[#93000A]" };
  }
  if (paid > 0) {
    return { label: "Partial", className: "bg-[#FEF3C7] text-[#78350F]" };
  }
  return { label: "Unpaid", className: "bg-[#EDEDF8] dark:bg-[#282A32] text-[#434654] dark:text-[#C3C6D7]" };
}

function KeyValueRow({ label, value, mono = false, accent = false, href }) {
  const display = value !== undefined && value !== null && String(value).trim() !== "" ? value : "—";
  const isPlaceholder = display === "—";

  return (
    <li className="py-2.5 flex items-center justify-between gap-4">
      <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
        {label}
      </span>
      {href && !isPlaceholder ? (
        <a
          href={href}
          style={mono ? FONT_MONO : undefined}
          className={`text-right truncate ${
            mono
              ? "text-[13px] leading-[18px] font-semibold tabular-nums"
              : "text-[14px] leading-[20px]"
          } ${
            accent
              ? "text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
              : "text-[#191B23] dark:text-[#E1E2ED] hover:text-[#0A52D4]"
          }`}
        >
          {display}
        </a>
      ) : (
        <span
          style={mono ? FONT_MONO : undefined}
          className={`text-right break-words ${
            mono
              ? "text-[13px] leading-[18px] font-semibold tabular-nums"
              : "text-[14px] leading-[20px] font-medium"
          } ${
            isPlaceholder
              ? "text-[#737686] dark:text-[#8D90A0] font-normal"
              : accent
                ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                : "text-[#191B23] dark:text-[#E1E2ED]"
          }`}
        >
          {display}
        </span>
      )}
    </li>
  );
}

export default function StudentProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [editing, setEditing] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [enrollmentModalOpen, setEnrollmentModalOpen] = useState(false);
  const [reportTerm, setReportTerm] = useState("");
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [academicTab, setAcademicTab] = useState("subjects"); // "subjects" | "attendance"

  const today = format(new Date(), "yyyy-MM-dd");

  const { data: student, isLoading } = useQuery({
    queryKey: ["student-profile", id],
    queryFn: () =>
      base44.entities.Student.filter({ id }).then((r) => {
        const list = Array.isArray(r) ? r : r?.items || [];
        return list[0] || null;
      }),
    enabled: !!id,
  });

  const studentSchoolId = student?.school_id || school?.id;
  const resolvePhoto = usePhotoUrls([student?.photo_url]);
  const studentPhotoUrl = resolvePhoto(student?.photo_url);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !student?.id) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (JPG, PNG, or WebP).");
      return;
    }
    setPhotoUploading(true);
    try {
      const key = await uploadStudentPhoto(student.id, file);
      await base44.entities.Student.update(student.id, { photo_url: key });
      qc.invalidateQueries({ queryKey: ["student-profile", id] });
      qc.invalidateQueries({ queryKey: ["students"] });
      toast.success("Student photo updated");
      setPhotoOpen(false);
    } catch (err) {
      toast.error(err?.message || "Could not upload student photo.");
    } finally {
      setPhotoUploading(false);
      e.target.value = "";
    }
  };

  const handleRemovePhoto = async () => {
    if (!student?.id) return;
    setPhotoUploading(true);
    try {
      await base44.entities.Student.update(student.id, { photo_url: "" });
      qc.invalidateQueries({ queryKey: ["student-profile", id] });
      qc.invalidateQueries({ queryKey: ["students"] });
      toast.info("Student photo removed");
      setPhotoOpen(false);
    } catch (err) {
      toast.error(err?.message || "Could not remove student photo.");
    } finally {
      setPhotoUploading(false);
    }
  };
  const { subscription, userRole } = useSubscription(studentSchoolId);
  const { departments: schoolDepartments } = useSchoolDepartments(studentSchoolId);
  const isReportLocked = !canUseFeature(subscription, "reportCardPdfExport");

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", studentSchoolId],
    queryFn: () =>
      studentSchoolId
        ? base44.entities.Class.filter({ school_id: studentSchoolId }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!studentSchoolId,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", studentSchoolId],
    queryFn: () =>
      studentSchoolId
        ? base44.entities.Teacher.filter({ school_id: studentSchoolId }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!studentSchoolId,
  });

  const { data: classSubjects = [] } = useQuery({
    queryKey: ["class-subjects", studentSchoolId, student?.class_id],
    queryFn: () =>
      base44.entities.Subject.filter(
        { school_id: studentSchoolId, class_id: student.class_id },
        { limit: 50 }
      ).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(studentSchoolId && student?.class_id),
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["student-attendance", id],
    queryFn: () =>
      base44.entities.Attendance.filter(
        { student_id: id },
        { sort: "-date", limit: 250 }
      ).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!id,
  });

  const { data: grades = [] } = useQuery({
    queryKey: ["student-grades", id],
    queryFn: () =>
      base44.entities.GradeEntry.filter(
        { student_id: id },
        { sort: "-created_date", limit: 100 }
      ).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!id,
  });

  const { data: schoolFees = [], isFetched: schoolFeesFetched } = useQuery({
    queryKey: ["fees", studentSchoolId],
    queryFn: () =>
      base44.entities.Fee.filter({ school_id: studentSchoolId }, undefined, 1000).then(feeToArray),
    enabled: !!studentSchoolId,
  });

  const { data: rawFeeRecords = [] } = useQuery({
    queryKey: ["student-fees", id],
    queryFn: () =>
      base44.entities.FeeRecord.filter({ student_id: id }, { limit: 200 }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!id,
  });

  const feeRecords = useMemo(
    () => (schoolFeesFetched ? filterValidFeeRecords(rawFeeRecords, schoolFees) : rawFeeRecords),
    [rawFeeRecords, schoolFees, schoolFeesFetched]
  );

  const { data: parentLinks = [] } = useQuery({
    queryKey: ["student-parent-links", id],
    queryFn: () =>
      base44.entities.ParentStudentLink.filter({ student_id: id }, { limit: 10 }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!id,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", studentSchoolId],
    queryFn: () =>
      studentSchoolId
        ? base44.entities.AcademicYear.filter({ school_id: studentSchoolId }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!studentSchoolId,
  });

  const currentAcademicYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );

  const { data: studentEnrollments = [] } = useQuery({
    queryKey: ["student-subject-enrollments", studentSchoolId, id],
    queryFn: () =>
      base44.entities.StudentSubjectEnrollment.filter({
        school_id: studentSchoolId,
        student_id: id,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(studentSchoolId && id),
  });

  const ensureParentLink = async (studentId, studentName, parentEmail) => {
    if (!parentEmail || !studentSchoolId) return;
    const email = parentEmail.toLowerCase().trim();
    const existingRaw = await base44.entities.ParentStudentLink.filter({
      school_id: studentSchoolId,
      student_id: studentId,
    });
    const existing = Array.isArray(existingRaw) ? existingRaw : existingRaw?.items || [];
    const alreadyLinked = existing.find((l) => l.parent_email?.toLowerCase().trim() === email);
    if (!alreadyLinked) {
      await base44.entities.ParentStudentLink.create({
        school_id: studentSchoolId,
        parent_id: email,
        parent_email: email,
        student_id: studentId,
        student_name: studentName || "",
        relationship: "Guardian",
      });
      try {
        await base44.functions.invoke("claimAppRole", {
          role: "sync_parent_links",
          email,
          school_id: studentSchoolId,
        });
      } catch (_) {}
    }
  };

  const updateMutation = useMutation({
    mutationFn: async ({ id: targetId, data }) => {
      await base44.entities.Student.update(targetId, data);
      if (data.parent_email) {
        await ensureParentLink(targetId, data.full_name || student?.full_name, data.parent_email);
      }
      const nextClassId = data.class_id || student?.class_id;
      const cls = classes.find((c) => c.id === nextClassId);
      if (cls && studentSchoolId) {
        const clsSubjectsRaw = await base44.entities.Subject.filter({
          school_id: studentSchoolId,
          class_id: cls.id,
        });
        const clsSubs = Array.isArray(clsSubjectsRaw) ? clsSubjectsRaw : clsSubjectsRaw?.items || [];
        await syncStudentTermEnrollments({
          base44,
          schoolId: studentSchoolId,
          student: { ...student, ...data, id: targetId },
          cls,
          classSubjects: clsSubs,
          academicYearId: currentAcademicYear?.id || "default",
          term: effectiveReportTerm || "term_1",
        }).catch(() => {});
      }
      if (studentSchoolId) {
        await base44.functions
          .invoke("feeOperations", {
            action: "sync_student_fees",
            school_id: studentSchoolId,
            student_id: targetId,
          })
          .catch(() => {});
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["student-profile", id] });
      qc.invalidateQueries({ queryKey: ["student-attendance", id] });
      qc.invalidateQueries({ queryKey: ["student-parent-links", id] });
      qc.invalidateQueries({ queryKey: ["student-subject-enrollments"] });
      qc.invalidateQueries({ queryKey: ["class-subject-enrollments"] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      qc.invalidateQueries({ queryKey: ["student-fees", id] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      toast.success("Student updated");
      setEditing(false);
    },
    onError: (err) => toast.error(err?.message || "Couldn't update student. Try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!student) throw new Error("Student not found");
      await archiveAndDelete("Student", student, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      toast.success("Student moved to Recycle Bin");
      navigate("/admin/students");
    },
    onError: () => toast.error("Couldn't remove student. Try again."),
  });

  // ── Derived display values ─────────────────────────────────────────────────
  const studentClass = useMemo(
    () => classes.find((c) => c.id === student?.class_id) || null,
    [classes, student?.class_id]
  );
  const className = studentClass?.name || "Unassigned";

  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const homeroomTeacher = useMemo(() => {
    if (!studentClass) return null;
    const tid =
      studentClass.teacher_id ||
      (Array.isArray(studentClass.teacher_ids) && studentClass.teacher_ids.length > 0
        ? studentClass.teacher_ids[0]
        : null);
    return tid ? teacherMap.get(tid) || null : null;
  }, [studentClass, teacherMap]);

  const homeroomShort = homeroomTeacher ? formatHomeroomName(homeroomTeacher.full_name) : "";

  const activeTermInfo = useMemo(() => {
    for (const yr of academicYears) {
      const terms = Array.isArray(yr.terms) ? yr.terms : [];
      const byActiveFlag = terms.find((t) => t.is_active);
      if (byActiveFlag) return byActiveFlag;
      const byDate = terms.find((t) => t.start_date <= today && t.end_date >= today);
      if (byDate) return byDate;
    }
    if (academicYears[0]?.terms?.[0]) return academicYears[0].terms[0];
    return null;
  }, [academicYears, today]);

  const termDisplayLabel = useMemo(() => {
    if (activeTermInfo?.name) return activeTermInfo.name;
    if (grades[0]?.term) return formatPrettyTerm(grades[0].term);
    if (attendance[0]?.term) return formatPrettyTerm(attendance[0].term);
    return "Current Term";
  }, [activeTermInfo, grades, attendance]);

  const { calendarData } = useSchoolCalendar();
  const isTodayClosed = useMemo(
    () => !classifyDate(today, calendarData).isExpectedSchoolDay,
    [today, calendarData]
  );

  const validAttendance = useMemo(
    () => filterExpectedSchoolDayRecords(attendance, calendarData),
    [attendance, calendarData]
  );

  const termAttendance = useMemo(() => {
    if (activeTermInfo?.start_date && activeTermInfo?.end_date) {
      const inRange = validAttendance.filter(
        (a) => a.date >= activeTermInfo.start_date && a.date <= activeTermInfo.end_date
      );
      if (inRange.length > 0) return inRange;
    }
    return validAttendance;
  }, [validAttendance, activeTermInfo]);

  const todayRecord = useMemo(
    () =>
      isTodayClosed
        ? { status: "closed" }
        : attendance.find((a) => a.date === today) || null,
    [attendance, today, isTodayClosed]
  );

  const totalMarkedDays = termAttendance.length;
  const presentDays = useMemo(
    () => termAttendance.filter((a) => a.status === "present" || a.status === "late").length,
    [termAttendance]
  );
  const lateDays = useMemo(
    () => termAttendance.filter((a) => a.status === "late").length,
    [termAttendance]
  );
  const presentRateStr =
    totalMarkedDays > 0 ? `${((presentDays / totalMarkedDays) * 100).toFixed(1)}%` : "—";

  // Default report card term to the student's most recent published grade term (or active school term)
  const inferredReportTerm = useMemo(() => {
    const published = grades.find((g) => g.report_published && g.term);
    if (published?.term) return published.term;
    if (grades[0]?.term) return grades[0].term;
    for (const yr of academicYears) {
      const terms = Array.isArray(yr.terms) ? yr.terms : [];
      const idx = terms.findIndex(
        (t) => t.is_active || (t.start_date <= today && t.end_date >= today)
      );
      if (idx >= 0 && idx <= 2) return `term_${idx + 1}`;
    }
    return "term_1";
  }, [grades, academicYears, today]);

  const effectiveReportTerm = reportTerm || inferredReportTerm;

  useEffect(() => {
    if (!reportTerm && inferredReportTerm) {
      setReportTerm(inferredReportTerm);
    }
  }, [inferredReportTerm, reportTerm]);

  const handleDownloadReportCard = async () => {
    if (isReportLocked) {
      setShowUpgrade(true);
      return;
    }
    const matchingGrade =
      grades.find((g) => g.term === effectiveReportTerm && g.report_published) ||
      grades.find((g) => g.term === effectiveReportTerm) ||
      grades[0];
    const targetClassId = student?.class_id || matchingGrade?.class_id;
    if (!targetClassId || !studentSchoolId) {
      toast.error("Assign this student to a class before downloading a report card.");
      return;
    }
    const currentYear = academicYears.find((y) => y.is_current) || academicYears[0];
    const targetAcademicYearId = matchingGrade?.academic_year_id || currentYear?.id || null;

    setDownloadingReport(true);
    try {
      const res = await base44.functions.invoke("generateReportCard", {
        student_id: student.id,
        class_id: targetClassId,
        school_id: studentSchoolId,
        term: effectiveReportTerm,
        academic_year_id: targetAcademicYearId,
      });
      if (res.data?.error) {
        toast.error(res.data.error);
      } else if (res.data?.report_card) {
        await downloadReportCardPdf(res.data.report_card);
        toast.success("Report card downloaded");
      } else {
        toast.error("Could not generate report card. Please try again.");
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.error || err?.message || "Failed to download report card."
      );
    } finally {
      setDownloadingReport(false);
    }
  };

  // Unified Subjects + Grades rows — strictly scoped to ONLY subjects this student is enrolled in!
  const resolvedEnrollment = useMemo(
    () =>
      resolveStudentEnrolledSubjects({
        student,
        cls: studentClass,
        classSubjects,
        enrollments: studentEnrollments,
        academicYearId: currentAcademicYear?.id || "default",
        term: effectiveReportTerm,
      }),
    [
      student,
      studentClass,
      classSubjects,
      studentEnrollments,
      currentAcademicYear?.id,
      effectiveReportTerm,
    ]
  );

  const subjectGradeRows = useMemo(() => {
    const termGrades = grades.filter((g) => g.term === effectiveReportTerm);
    const activeGrades = termGrades.length > 0 ? termGrades : grades;

    const gradeBySubject = new Map();
    activeGrades.forEach((g) => {
      const key = (g.subject || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (key && !gradeBySubject.has(key)) {
        gradeBySubject.set(key, g);
      }
    });

    const rows = [];
    const enrolledList = resolvedEnrollment.subjects;

    if (enrolledList.length > 0) {
      enrolledList.forEach((enr, idx) => {
        const subjTeacher = enr.teacher_id ? teacherMap.get(enr.teacher_id) : null;
        const teacherShort = subjTeacher ? formatHomeroomName(subjTeacher.full_name) : "";
        const g = gradeBySubject.get(enr.subject_key) || null;
        const sourceTag =
          enr.allocation_source === "department"
            ? `${departmentLabel(enr.department_code || student?.department, schoolDepartments) || "DEPT"}`
            : enr.allocation_source === "manual"
              ? "ELECTIVE"
              : "COMPULSORY";

        rows.push({
          id: `enr-${enr.subject_key}`,
          code: g?.total !== undefined && g?.total !== null ? `${g.total}%` : `S-${padTwo(idx + 1)}`,
          eyebrow: g
            ? `${sourceTag} · CA1 ${g.ca1 ?? 0} · CA2 ${g.ca2 ?? 0} · EXAM ${g.exam ?? 0}`
            : `${sourceTag}${teacherShort ? ` · ${teacherShort.toUpperCase()}` : " · NO SCORE YET"}`,
          title: teacherShort && g ? `${enr.subject_name} (${teacherShort})` : enr.subject_name,
          badge: g?.grade
            ? {
                label: `Grade ${g.grade}`,
                className:
                  String(g.grade).startsWith("A") || String(g.grade).startsWith("B")
                    ? "bg-[#DCFCE7] text-[#14532D]"
                    : String(g.grade).startsWith("F")
                      ? "bg-[#FFDAD6] text-[#93000A]"
                      : "bg-[#DBE1FF] text-[#1B2E5F]",
              }
            : {
                label: "Incomplete",
                className: "bg-[#FEF3C7] text-[#78350F]",
              },
        });
      });
      return rows;
    }

    // Fallback ONLY when class has zero Subject catalog records yet (legacy data)
    if (classSubjects.length === 0) {
      activeGrades.forEach((g) => {
        rows.push({
          id: `grade-${g.id}`,
          code: g.total !== undefined && g.total !== null ? `${g.total}%` : "—",
          eyebrow: `CA1 ${g.ca1 ?? 0} · CA2 ${g.ca2 ?? 0} · EXAM ${g.exam ?? 0}`,
          title: g.subject,
          badge: {
            label: g.grade ? `Grade ${g.grade}` : "Recorded",
            className: "bg-[#DBE1FF] text-[#1B2E5F]",
          },
        });
      });
    }

    return rows;
  }, [
    resolvedEnrollment.subjects,
    classSubjects.length,
    grades,
    effectiveReportTerm,
    teacherMap,
    student?.department,
    schoolDepartments,
  ]);

  // Fees summary
  const { totalFees, totalPaid, outstandingFees } = useMemo(() => {
    const due = feeRecords.reduce((sum, f) => sum + (Number(f.amount_due) || 0), 0);
    const paid = feeRecords.reduce((sum, f) => sum + (Number(f.amount_paid) || 0), 0);
    return {
      totalFees: due,
      totalPaid: paid,
      outstandingFees: Math.max(0, due - paid),
    };
  }, [feeRecords]);

  // Medical & Administrative Note Strip
  const medicalNoteInfo = useMemo(() => {
    if (!student) return { tone: "info", title: "", subtitle: "" };
    const hasSpecial = Boolean(student.special_needs);
    const hasMedNotes = Boolean(student.medical_notes && student.medical_notes.trim());
    const hasAdminDesc = Boolean(student.description && student.description.trim());

    const parts = [
      student.blood_group ? `Blood group ${student.blood_group}` : null,
      hasSpecial ? "Special needs flagged" : null,
      hasMedNotes ? student.medical_notes.trim() : null,
      hasAdminDesc ? student.description.trim() : null,
    ].filter(Boolean);

    return {
      tone: hasSpecial ? "warning" : "info",
      title: hasSpecial
        ? "Special needs & medical note"
        : hasMedNotes
          ? "Medical note on file"
          : hasAdminDesc
            ? "Administrative note on file"
            : "Health & administrative notes",
      subtitle: parts.length > 0 ? parts.join(" · ") : "No medical conditions or special alerts recorded",
    };
  }, [student]);

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["student-profile", id] }),
      qc.invalidateQueries({ queryKey: ["student-attendance", id] }),
      qc.invalidateQueries({ queryKey: ["student-grades", id] }),
      qc.invalidateQueries({ queryKey: ["student-fees", id] }),
      qc.invalidateQueries({ queryKey: ["student-parent-links", id] }),
      qc.invalidateQueries({ queryKey: ["class-subjects", studentSchoolId, student?.class_id] }),
    ]);

  if (isLoading) return <PageSkeleton variant="band" rows={4} label="Loading student profile" />;

  if (!student) {
    return (
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] min-h-[60vh] flex flex-col"
        style={FONT_BODY}
      >
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex items-center gap-3"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <BackLink
            to="/admin/students"
            aria-label="Back to Student Directory"
            className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="arrow_back" style={{ fontSize: "20px" }} />
          </BackLink>
          <span className="text-[14px] leading-[20px] font-semibold">Student record</span>
        </header>
        <div className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] p-6 text-center text-[14px] text-[#434654] dark:text-[#C3C6D7]">
          Student record not found.
        </div>
      </div>
    );
  }

  const primaryPhone = (student.parent_phone || student.guardian2_phone || "").trim();
  const guardian1Phone = (student.parent_phone || "").trim();
  const guardian1Email = (student.parent_email || "").trim();
  const guardian2Name = (student.guardian2_name || "").trim();
  const guardian2Phone = (student.guardian2_phone || "").trim();
  const guardian2Email = (student.guardian2_email || "").trim();
  const hasGuardian2 = Boolean(guardian2Name || guardian2Phone || guardian2Email);

  const matchingLink = parentLinks.find(
    (l) =>
      guardian1Email &&
      l.parent_email &&
      l.parent_email.toLowerCase().trim() === guardian1Email.toLowerCase()
  );
  const relationshipTag = matchingLink?.relationship || (student.parent_name ? "Guardian" : "");
  const primaryGuardianLabel = student.parent_name
    ? relationshipTag
      ? `${student.parent_name} (${relationshipTag})`
      : student.parent_name
    : "—";

  const rawAdm = (student.admission_number || "").trim();
  const rawLin = (student.student_id || "").trim();
  const cleanHeaderCode = (rawAdm || rawLin).replace(/^#/, "");
  const idDisplay = cleanHeaderCode ? `ID #${cleanHeaderCode}` : "No ID assigned";
  const isSeniorStudentClass = isSeniorSecondaryClass(studentClass);
  const deptLabel = departmentLabel(student.department, schoolDepartments);
  const headerSubtitle = homeroomShort
    ? `${idDisplay} · Homeroom ${homeroomShort}`
    : deptLabel
      ? `${idDisplay} · ${deptLabel}`
      : idDisplay;

  const statusBadge = getHeaderStatusBadge(student, todayRecord?.status);

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Contextual Royal Blue Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <BackLink
              to={student.is_archived ? "/admin/archive" : "/admin/students"}
              aria-label={student.is_archived ? "Back to School Archive" : "Back to Student Directory"}
              className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
            >
              <Icon name="arrow_back" style={{ fontSize: "20px" }} />
            </BackLink>

            <div className="flex flex-col items-center min-w-0">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
                STUDENT RECORD
              </span>
              <span className="text-[14px] leading-[20px] text-white truncate max-w-[200px]">
                {className}
              </span>
            </div>

            {primaryPhone ? (
              <a
                href={`tel:${primaryPhone}`}
                aria-label="Call primary guardian"
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
              >
                <Icon name="call" style={{ fontSize: "20px" }} />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  toast.info("Add a guardian phone number to enable direct calling.");
                  setEditing(true);
                }}
                aria-label="Call primary guardian"
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
              >
                <Icon name="call" style={{ fontSize: "20px" }} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPhotoOpen(true)}
              aria-label={studentPhotoUrl ? "Update student photo" : "Add student photo"}
              title={studentPhotoUrl ? "Update student photo" : "Add student photo"}
              className="relative w-14 h-14 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0 overflow-hidden group border border-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              {studentPhotoUrl ? (
                <img
                  src={studentPhotoUrl}
                  alt={student.full_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
                >
                  {getInitials(student.full_name)}
                </span>
              )}
              <span className="absolute bottom-0 right-0 w-5 h-5 bg-[#003CA4]/90 text-white flex items-center justify-center">
                <Camera className="h-3 w-3" />
              </span>
            </button>

            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h1
                  style={FONT_HEADLINE}
                  className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white truncate"
                >
                  {student.full_name}
                </h1>
                <span
                  className={`px-2 py-1 rounded-none shrink-0 ${
                    student.is_archived
                      ? "bg-[#E7E7F2] text-[#191B23]"
                      : statusBadge.className
                  }`}
                >
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                    {student.is_archived ? "Archived" : statusBadge.label}
                  </span>
                </span>
              </div>
              <span className="text-[12px] leading-[16px] tabular-nums text-white truncate">
                {headerSubtitle}
              </span>
            </div>
          </div>
        </header>

        <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
          {student.is_archived && (
            <section className="bg-[#F3F3FE] dark:bg-[#191B23] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 bg-[#DBE1FF] text-[#1B2E5F] border border-[#0A52D4]/30 flex items-center justify-center rounded-none shrink-0">
                  <Icon name="inventory_2" style={{ fontSize: "18px" }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    Archived student record
                  </p>
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                    Archived{student.archived_at ? ` on ${formatDateSafe(student.archived_at)}` : ""}
                    {student.archived_by ? ` by ${student.archived_by}` : ""}
                    {student.archived_reason ? ` · Reason: ${student.archived_reason}` : ""}
                  </p>
                </div>
              </div>
              <Link
                to="/admin/archive"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] rounded-none shrink-0"
              >
                <Icon name="unarchive" style={{ fontSize: "16px" }} />
                <span>Manage in School Archive</span>
              </Link>
            </section>
          )}
          {/* Flagged Senior Secondary Student Without Department */}
          {resolvedEnrollment.needsDepartmentReview && (
            <section className="bg-[#FEF3C7] border-b lg:border border-[#D97706] px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-7 h-7 bg-[#D97706] text-white flex items-center justify-center rounded-none shrink-0 mt-0.5">
                  <Icon name="warning" style={{ fontSize: "18px" }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#78350F]">
                    Senior secondary student flagged for department assignment
                  </p>
                  <p className="text-[12px] text-[#78350F]/90">
                    Assign a department below to automatically allocate department subjects alongside compulsory class subjects.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {schoolDepartments.map((d) => (
                  <button
                    key={d.code}
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({ id: student.id, data: { department: d.code } })
                    }
                    className="px-3 py-1.5 bg-[#78350F] text-white text-[12px] font-semibold rounded-none hover:opacity-90 disabled:opacity-50"
                  >
                    Assign {d.label}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Row 1: Term Summary + Fees Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-4">
            {/* Section 1: Term Summary & Report Card Download */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
              <div className="flex items-end justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    TERM SUMMARY
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Academic &amp; attendance
                  </h2>
                </div>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  {termDisplayLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
                <div className="p-3 flex flex-col gap-2">
                  <div className="w-6 h-1 bg-[#0A52D4]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {presentRateStr}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Present
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                      {totalMarkedDays > 0
                        ? `${presentDays} of ${totalMarkedDays} days`
                        : "No marks yet"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2">
                  <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {padTwo(lateDays)}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Late
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                      This term
                    </span>
                  </div>
                </div>
              </div>

              {/* Report Card Term Picker & Download Action */}
              <div className="flex items-stretch gap-2">
                <select
                  aria-label="Select report card term"
                  value={effectiveReportTerm}
                  onChange={(e) => setReportTerm(e.target.value)}
                  className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] px-2.5 py-2 text-[12px] leading-[16px] font-semibold rounded-none focus:outline-none focus:border-[#0A52D4] shrink-0"
                >
                  <option value="term_1">1st Term</option>
                  <option value="term_2">2nd Term</option>
                  <option value="term_3">3rd Term</option>
                </select>

                <button
                  type="button"
                  onClick={handleDownloadReportCard}
                  disabled={downloadingReport}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003CA4]"
                >
                  <Icon
                    name={downloadingReport ? "progress_activity" : isReportLocked ? "lock" : "download"}
                    style={{ fontSize: "18px" }}
                    className={downloadingReport ? "animate-spin" : ""}
                  />
                  <span>{downloadingReport ? "Generating PDF…" : "Download report card"}</span>
                </button>
              </div>
            </section>

            {/* Section 2: Bursary & Fee Summary */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
              <div className="flex items-end justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    BURSARY &amp; BILLING
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Fees summary
                  </h2>
                </div>
                <Link
                  to="/admin/fee-records"
                  className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] transition-colors duration-100 shrink-0"
                >
                  Fee records
                </Link>
              </div>

              <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
                <div className="p-3 flex flex-col gap-2">
                  <div className="w-6 h-1 bg-[#0A52D4]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[16px] sm:text-[18px] leading-[24px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED] truncate"
                  >
                    ₦{totalFees.toLocaleString()}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Total due
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                      {feeRecords.length} record{feeRecords.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2">
                  <div className="w-6 h-1 bg-[#15803D]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[16px] sm:text-[18px] leading-[24px] font-bold tabular-nums text-[#15803D] dark:text-[#DCFCE7] truncate"
                  >
                    ₦{totalPaid.toLocaleString()}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Total paid
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                      Recorded
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2">
                  <div
                    className={`w-6 h-1 ${
                      outstandingFees > 0 ? "bg-[#D97706]" : "bg-[#DFE1F3] dark:bg-[#434654]"
                    }`}
                  />
                  <span
                    style={FONT_HEADLINE}
                    className={`text-[16px] sm:text-[18px] leading-[24px] font-bold tabular-nums truncate ${
                      outstandingFees > 0
                        ? "text-[#93000A] dark:text-[#FFB4AB]"
                        : "text-[#191B23] dark:text-[#E1E2ED]"
                    }`}
                  >
                    ₦{outstandingFees.toLocaleString()}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Balance
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                      {outstandingFees > 0 ? "Outstanding" : "Cleared"}
                    </span>
                  </div>
                </div>
              </div>

              {feeRecords.length > 0 ? (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654] max-h-36 overflow-y-auto scrollbar-thin">
                  {feeRecords.slice(0, 4).map((f) => {
                    const badge = getFeeBadge(f);
                    return (
                      <li key={f.id} className="py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                            {f.fee_name || "Tuition / School Fee"}
                          </p>
                          <p className="text-[11px] leading-[15px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                            Paid ₦{(Number(f.amount_paid) || 0).toLocaleString()} of ₦
                            {(Number(f.amount_due) || 0).toLocaleString()}
                            {f.term ? ` · ${formatPrettyTerm(f.term)}` : ""}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-none shrink-0 ${badge.className}`}>
                          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                            {badge.label}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  No fee invoices recorded for this student yet.
                </div>
              )}
            </section>
          </div>

          {/* Row 2: Personal & Admission Biodata + Guardian & Family Contacts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-4">
            {/* Section 3: Personal & Admission Details */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    STUDENT BIODATA
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Personal &amp; admission
                  </h2>
                </div>
                <span className="text-[12px] leading-[16px] capitalize text-[#434654] dark:text-[#C3C6D7]">
                  {student.status || "active"}
                </span>
              </div>

              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                <KeyValueRow label="Admission number" value={rawAdm} mono accent />
                <KeyValueRow label="LIN number" value={rawLin} mono />
                <KeyValueRow label="Admission date" value={formatDateSafe(student.admission_date)} />
                <KeyValueRow
                  label="Class & homeroom"
                  value={homeroomShort ? `${className} (${homeroomShort})` : className}
                />
                <KeyValueRow
                  label="Department"
                  value={
                    isSeniorStudentClass
                      ? deptLabel || "Unassigned (Needs Review)"
                      : deptLabel || "Not applicable"
                  }
                />
                <KeyValueRow label="Gender" value={capitalizeWord(student.gender)} />
                <KeyValueRow label="Date of birth" value={formatDateSafe(student.date_of_birth)} />
                <KeyValueRow label="Religion" value={capitalizeWord(student.religion)} />
                <KeyValueRow label="Blood group" value={student.blood_group} mono />
                <KeyValueRow label="Previous school" value={student.previous_school} />
              </ul>

              {/* Medical & Special Needs Strip */}
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-3 flex items-center gap-3">
                <div
                  className={`w-7 h-7 flex items-center justify-center rounded-none shrink-0 ${
                    medicalNoteInfo.tone === "warning"
                      ? "bg-[#FEF3C7] text-[#78350F]"
                      : "bg-[#DBE1FF] text-[#1B2E5F]"
                  }`}
                >
                  <Icon name="medical_information" style={{ fontSize: "18px" }} />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    {medicalNoteInfo.title}
                  </span>
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] break-words">
                    {medicalNoteInfo.subtitle}
                  </span>
                </div>
              </div>
            </section>

            {/* Section 4: Emergency & Family (Guardian 1 & Guardian 2) */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-3">
                <div className="flex items-end justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      EMERGENCY &amp; FAMILY
                    </span>
                    <h2
                      style={FONT_HEADLINE}
                      className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      Guardian contact
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setArchiveModalOpen(true)}
                      className="text-[12px] leading-[16px] tracking-[0.2px] font-semibold px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4] hover:text-[#0A52D4] transition-colors duration-100 rounded-none"
                    >
                      Archive
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteModalOpen(true)}
                      className="text-[12px] leading-[16px] tracking-[0.2px] font-semibold px-2.5 py-1 border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#D9E2FF]/40 transition-colors duration-100 rounded-none"
                    >
                      Parent invite
                    </button>
                    {primaryPhone ? (
                      <a
                        href={`tel:${primaryPhone}`}
                        className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] transition-colors duration-100 shrink-0"
                      >
                        Call
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditing(true)}
                        className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] transition-colors duration-100 shrink-0"
                      >
                        Add contact
                      </button>
                    )}
                  </div>
                </div>

                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  <KeyValueRow label="Primary guardian" value={primaryGuardianLabel} />
                  <KeyValueRow
                    label="Phone"
                    value={guardian1Phone}
                    mono
                    accent
                    href={guardian1Phone ? `tel:${guardian1Phone}` : undefined}
                  />
                  <KeyValueRow
                    label="Email"
                    value={guardian1Email}
                    href={guardian1Email ? `mailto:${guardian1Email}` : undefined}
                  />
                  <KeyValueRow label="Home address" value={student.address} />
                </ul>

                {/* Guardian 2 Sub-Block */}
                <div className="flex flex-col gap-2 pt-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    SECONDARY GUARDIAN
                  </span>
                  {hasGuardian2 ? (
                    <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                      <KeyValueRow label="Guardian 2" value={guardian2Name} />
                      <KeyValueRow
                        label="Phone"
                        value={guardian2Phone}
                        mono
                        accent
                        href={guardian2Phone ? `tel:${guardian2Phone}` : undefined}
                      />
                      <KeyValueRow
                        label="Email"
                        value={guardian2Email}
                        href={guardian2Email ? `mailto:${guardian2Email}` : undefined}
                      />
                    </ul>
                  ) : (
                    <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                      No secondary guardian recorded.
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Row 3: Subjects, Grades & Recent Attendance (Segmented Sharp Hairline Switcher) */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  ACADEMIC RECORDS
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Subjects, grades &amp; attendance
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEnrollmentModalOpen(true)}
                  className="px-2.5 py-1 border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#E7E7F2]"
                >
                  Edit enrolled subjects
                </button>
              </div>
            </div>

            {/* Sharp 2-Tab Segmented Toggle */}
            <div
              role="tablist"
              aria-label="Academic and attendance records"
              className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={academicTab === "subjects"}
                onClick={() => setAcademicTab("subjects")}
                className={`py-2 px-2 text-center rounded-none transition-colors duration-100 ${
                  academicTab === "subjects"
                    ? "bg-[#0A52D4] text-white"
                    : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                }`}
              >
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase">
                  Subjects &amp; grades ({subjectGradeRows.length})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={academicTab === "attendance"}
                onClick={() => setAcademicTab("attendance")}
                className={`py-2 px-2 text-center rounded-none transition-colors duration-100 ${
                  academicTab === "attendance"
                    ? "bg-[#0A52D4] text-white"
                    : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                }`}
              >
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase">
                  Recent attendance ({attendance.length})
                </span>
              </button>
            </div>

            {academicTab === "subjects" ? (
              subjectGradeRows.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No subjects or grade entries recorded for this student yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {subjectGradeRows.map((row) => (
                    <li key={row.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-4 min-w-0 flex-1">
                        <span
                          style={FONT_MONO}
                          className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 w-12"
                        >
                          {row.code}
                        </span>
                        <div className="pl-4 border-l border-[#C3C6D7] dark:border-[#434654] flex flex-col gap-1 min-w-0">
                          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] truncate">
                            {row.eyebrow}
                          </span>
                          <span
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {row.title}
                          </span>
                        </div>
                      </div>

                      <span className={`px-2 py-1 rounded-none shrink-0 ${row.badge.className}`}>
                        <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                          {row.badge.label}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )
            ) : attendance.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                No attendance marks recorded for this student yet.
              </div>
            ) : (
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654] max-h-72 overflow-y-auto scrollbar-thin">
                {attendance.slice(0, 20).map((att) => {
                  const badge = getAttendanceBadge(att.status);
                  return (
                    <li key={att.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-4 min-w-0 flex-1">
                        <span
                          style={FONT_MONO}
                          className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 w-24"
                        >
                          {formatDateSafe(att.date)}
                        </span>
                        <span className="pl-4 border-l border-[#C3C6D7] dark:border-[#434654] text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                          {att.term ? formatPrettyTerm(att.term) : className}
                        </span>
                      </div>
                      <span className={`px-2 py-1 rounded-none shrink-0 ${badge.className}`}>
                        <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                          {badge.label}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Record Management Actions (Edit, Transfer, Graduate, Deactivate, Delete) */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out"
              >
                <Icon name="edit" style={{ fontSize: "18px" }} />
                <span>Edit record</span>
              </button>

              <StudentActionsMenu
                student={student}
                classes={classes}
                onTransfer={(newClassId) =>
                  updateMutation.mutate({ id: student.id, data: { class_id: newClassId } })
                }
                onPromote={() =>
                  updateMutation.mutate({ id: student.id, data: { status: "graduated" } })
                }
                onDeactivate={() =>
                  updateMutation.mutate({
                    id: student.id,
                    data: { status: student.status === "active" ? "inactive" : "active" },
                  })
                }
                onDelete={() => deleteMutation.mutate()}
                trigger={
                  <button
                    type="button"
                    className="inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out"
                  >
                    <Icon name="more_horiz" style={{ fontSize: "18px" }} />
                    <span>Manage record</span>
                  </button>
                }
              />
            </div>
          </section>
        </div>

        {/* Student Photo Upload Dialog */}
        <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
          <DialogContent className="w-full max-w-[95vw] sm:max-w-sm rounded-none">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-[#0A52D4]" />
                {studentPhotoUrl ? "Update Student Photo" : "Add Student Photo"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <p className="text-sm text-muted-foreground">
                Upload a clear passport-style photo for <strong>{student.full_name}</strong>.
              </p>
              {studentPhotoUrl && (
                <div className="flex items-center justify-between gap-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-2.5">
                  <div className="flex items-center gap-3">
                    <img
                      src={studentPhotoUrl}
                      alt={student.full_name}
                      className="h-16 w-16 rounded-none object-cover border border-[#C3C6D7]"
                    />
                    <span className="text-xs text-muted-foreground">Current photo</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={photoUploading}
                    onClick={handleRemovePhoto}
                    className="rounded-none border-[#BA1A1A]/50 text-[#BA1A1A] hover:bg-[#FFDAD6]/30"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1" />
                    Remove
                  </Button>
                </div>
              )}
              <label
                className={`flex flex-col items-center justify-center gap-2 rounded-none border-2 border-dashed border-[#C3C6D7] dark:border-[#434654] p-6 cursor-pointer hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] transition-colors ${
                  photoUploading ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                {photoUploading ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin text-[#0A52D4]" />
                    <span className="text-sm font-medium">Uploading photo…</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-[#0A52D4]" />
                    <span className="text-sm font-medium">Choose or take a photo</span>
                    <span className="text-xs text-muted-foreground">JPG, PNG, or WebP · max 2 MB</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  disabled={photoUploading}
                  className="hidden"
                />
              </label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={photoUploading}
                onClick={() => setPhotoOpen(false)}
                className="rounded-none"
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Student Dialog */}
        <Dialog open={editing} onOpenChange={setEditing}>
          <DialogContent className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="h-5 w-5" />
                Edit Student
              </DialogTitle>
            </DialogHeader>
            <StudentForm
              classes={classes}
              initial={student}
              submitLabel="Save changes"
              isPending={updateMutation.isPending}
              onCancel={() => setEditing(false)}
              onSubmit={(data) => updateMutation.mutate({ id: student.id, data })}
            />
          </DialogContent>
        </Dialog>

        <StudentSubjectEnrollmentModal
          open={enrollmentModalOpen}
          onClose={() => setEnrollmentModalOpen(false)}
          student={student}
          schoolId={studentSchoolId}
          classes={classes}
          defaultAcademicYearId={currentAcademicYear?.id || ""}
          defaultTerm={effectiveReportTerm}
        />

        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          featureKey="reportCardPdfExport"
          currentPlan={subscription?.current_plan}
          userRole={userRole || "admin"}
        />

        <ParentInviteModal
          open={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          student={student}
          schoolId={studentSchoolId}
        />

        <ArchiveRecordDialog
          open={archiveModalOpen}
          onClose={() => setArchiveModalOpen(false)}
          schoolId={studentSchoolId}
          recordType="student"
          recordIds={student ? [student.id] : []}
          recordLabel={student?.full_name}
          onArchived={() => {
            qc.invalidateQueries({ queryKey: ["students"] });
            qc.invalidateQueries({ queryKey: ["school-archive"] });
            navigate("/admin/students");
          }}
        />
      </div>
    </PullToRefresh>
  );
}