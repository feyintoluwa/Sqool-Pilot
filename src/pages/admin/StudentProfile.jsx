import { useState, useMemo, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { Pencil } from "@/lib/icons";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/lib/AuthContext";
import { canUseFeature } from "@/lib/subscriptionConfig";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { downloadReportCardPdf } from "@/lib/reportCardPdf";
import AppLoader from "@/components/shared/AppLoader";
import PullToRefresh from "@/components/shared/PullToRefresh";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import StudentForm from "@/components/students/StudentForm";
import StudentActionsMenu from "@/components/students/StudentActionsMenu";
import { departmentLabel } from "@/lib/departments";
import { archiveAndDelete } from "@/lib/recycleBin";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const PERIOD_SLOTS = ["08:30", "09:30", "10:15", "11:15", "12:30", "13:30"];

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

export default function StudentProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [reportTerm, setReportTerm] = useState("");
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);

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
  const { subscription, userRole } = useSubscription(studentSchoolId);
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
        ? base44.entities.Teacher.filter(
            { school_id: studentSchoolId },
            { limit: 500, fields: ["full_name", "email", "subject"] }
          ).then((r) => (Array.isArray(r) ? r : r?.items || []))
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

  const { data: feeRecords = [] } = useQuery({
    queryKey: ["student-fees", id],
    queryFn: () =>
      base44.entities.FeeRecord.filter({ student_id: id }, { limit: 50 }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!id,
  });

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
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["student-profile", id] });
      qc.invalidateQueries({ queryKey: ["student-attendance", id] });
      qc.invalidateQueries({ queryKey: ["student-parent-links", id] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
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

  // Scope attendance to active term date window when available (fallback to all loaded attendance)
  const termAttendance = useMemo(() => {
    if (activeTermInfo?.start_date && activeTermInfo?.end_date) {
      const inRange = attendance.filter(
        (a) => a.date >= activeTermInfo.start_date && a.date <= activeTermInfo.end_date
      );
      if (inRange.length > 0) return inRange;
    }
    return attendance;
  }, [attendance, activeTermInfo]);

  const todayRecord = useMemo(
    () => attendance.find((a) => a.date === today) || null,
    [attendance, today]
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
        downloadReportCardPdf(res.data.report_card);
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

  // Schedule / Classes rows
  const scheduleRows = useMemo(() => {
    const gradeBySubject = new Map();
    grades.forEach((g) => {
      if (g.subject && !gradeBySubject.has(g.subject.toLowerCase())) {
        gradeBySubject.set(g.subject.toLowerCase(), g);
      }
    });

    const rows = [];
    if (classSubjects.length > 0) {
      classSubjects.slice(0, 5).forEach((subj, idx) => {
        const subjTeacher = subj.teacher_id ? teacherMap.get(subj.teacher_id) : null;
        const teacherShort = subjTeacher ? formatHomeroomName(subjTeacher.full_name) : "";
        const matchedGrade = gradeBySubject.get((subj.name || "").toLowerCase());

        let badge = {
          label: idx === 1 ? "Next" : "Enrolled",
          className: "bg-[#EDEDF8] dark:bg-[#282A32] text-[#434654] dark:text-[#C3C6D7]",
        };
        if (idx === 0 && (todayRecord?.status === "present" || todayRecord?.status === "late")) {
          badge = { label: "Checked in", className: "bg-[#DCFCE7] text-[#14532D]" };
        } else if (idx === 0 && todayRecord?.status === "absent") {
          badge = { label: "Absent", className: "bg-[#FFDAD6] text-[#93000A]" };
        } else if (matchedGrade?.grade) {
          badge = {
            label: `Grade ${matchedGrade.grade}`,
            className: "bg-[#EDEDF8] dark:bg-[#282A32] text-[#434654] dark:text-[#C3C6D7]",
          };
        }

        rows.push({
          id: `subj-${subj.id}`,
          time: PERIOD_SLOTS[idx] || `P${idx + 1}`,
          eyebrow: `PERIOD ${idx + 1} · ${className.toUpperCase()}`,
          title: teacherShort ? `${subj.name} (${teacherShort})` : subj.name,
          badge,
        });
      });
      return rows;
    }

    if (grades.length > 0) {
      const seen = new Set();
      grades.forEach((g) => {
        const key = (g.subject || "").toLowerCase();
        if (!key || seen.has(key) || rows.length >= 4) return;
        seen.add(key);
        const idx = rows.length;
        const isFirstCheckedIn =
          idx === 0 && (todayRecord?.status === "present" || todayRecord?.status === "late");
        rows.push({
          id: `grade-${g.id}`,
          time: PERIOD_SLOTS[idx] || `P${idx + 1}`,
          eyebrow: `SUBJECT · ${className.toUpperCase()}`,
          title: g.subject,
          badge: isFirstCheckedIn
            ? { label: "Checked in", className: "bg-[#DCFCE7] text-[#14532D]" }
            : {
                label: g.grade ? `Grade ${g.grade}` : `${g.total ?? "—"}%`,
                className: "bg-[#EDEDF8] dark:bg-[#282A32] text-[#434654] dark:text-[#C3C6D7]",
              },
        });
      });
      return rows;
    }

    // Fallback when class subjects/grades haven't been added yet
    rows.push({
      id: "homeroom-row",
      time: "08:30",
      eyebrow: `HOMEROOM · ${className.toUpperCase()}`,
      title: homeroomShort ? `${className} (${homeroomShort})` : className,
      badge:
        todayRecord?.status === "present" || todayRecord?.status === "late"
          ? { label: "Checked in", className: "bg-[#DCFCE7] text-[#14532D]" }
          : todayRecord?.status === "absent"
            ? { label: "Absent", className: "bg-[#FFDAD6] text-[#93000A]" }
            : {
                label: "Assigned",
                className: "bg-[#EDEDF8] dark:bg-[#282A32] text-[#434654] dark:text-[#C3C6D7]",
              },
    });
    return rows;
  }, [classSubjects, grades, teacherMap, todayRecord, className, homeroomShort]);

  // Administrative / Medical note strip
  const adminNote = useMemo(() => {
    if (!student) return { tone: "info", title: "", subtitle: "" };

    const totalFees = feeRecords.reduce((sum, f) => sum + (f.amount_due || 0), 0);
    const totalPaid = feeRecords.reduce((sum, f) => sum + (f.amount_paid || 0), 0);
    const outstanding = Math.max(0, totalFees - totalPaid);

    const formatDateSafe = (d) => {
      try {
        return d ? format(parseISO(d), "MMM d, yyyy") : "";
      } catch {
        return "";
      }
    };

    if (student.special_needs || student.medical_notes || student.blood_group) {
      const parts = [
        student.blood_group ? `Blood group ${student.blood_group}` : null,
        student.medical_notes || null,
        student.special_needs && !student.medical_notes ? "Special accommodations active" : null,
        outstanding > 0 ? `₦${outstanding.toLocaleString()} fee balance` : null,
      ].filter(Boolean);

      return {
        tone: student.special_needs ? "warning" : "info",
        icon: "medical_information",
        title: student.special_needs
          ? "Special needs & medical record on file"
          : student.medical_notes
            ? "Medical note on file"
            : "Medical clearance on file",
        subtitle: parts.join(" · ") || "Health information recorded",
      };
    }

    if (student.description) {
      return {
        tone: "info",
        icon: "medical_information",
        title: "Administrative note on file",
        subtitle: student.description,
      };
    }

    const summaryParts = [
      student.gender ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1) : null,
      student.date_of_birth ? `DOB ${formatDateSafe(student.date_of_birth)}` : null,
      departmentLabel(student.department) || null,
      feeRecords.length > 0
        ? outstanding > 0
          ? `₦${outstanding.toLocaleString()} outstanding fees`
          : "Fees cleared"
        : "No medical alerts on file",
    ].filter(Boolean);

    return {
      tone: outstanding > 0 ? "warning" : "info",
      icon: "medical_information",
      title: outstanding > 0 ? "Account & record summary" : "Medical & record status",
      subtitle: summaryParts.join(" · ") || "Student record active",
    };
  }, [student, feeRecords]);

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["student-profile", id] }),
      qc.invalidateQueries({ queryKey: ["student-attendance", id] }),
      qc.invalidateQueries({ queryKey: ["student-grades", id] }),
      qc.invalidateQueries({ queryKey: ["student-fees", id] }),
      qc.invalidateQueries({ queryKey: ["class-subjects", studentSchoolId, student?.class_id] }),
    ]);

  if (isLoading) return <AppLoader />;

  if (!student) {
    return (
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] min-h-[60vh] flex flex-col"
        style={FONT_BODY}
      >
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex items-center gap-3"
          style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
        >
          <Link
            to="/admin/students"
            aria-label="Back to Student Directory"
            className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="arrow_back" style={{ fontSize: "20px" }} />
          </Link>
          <span className="text-[14px] leading-[20px] font-semibold">Student record</span>
        </header>
        <div className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] p-6 text-center text-[14px] text-[#434654] dark:text-[#C3C6D7]">
          Student record not found.
        </div>
      </div>
    );
  }

  const primaryPhone = (student.parent_phone || student.guardian2_phone || "").trim();
  const primaryEmail = (student.parent_email || student.guardian2_email || "").trim();
  const matchingLink = parentLinks.find(
    (l) =>
      primaryEmail &&
      l.parent_email &&
      l.parent_email.toLowerCase().trim() === primaryEmail.toLowerCase()
  );
  const relationshipTag = matchingLink?.relationship || (student.parent_name ? "Guardian" : "");
  const primaryGuardianLabel = student.parent_name
    ? relationshipTag
      ? `${student.parent_name} (${relationshipTag})`
      : student.parent_name
    : student.guardian2_name
      ? `${student.guardian2_name} (Guardian)`
      : "Not provided";

  const rawId = (student.admission_number || student.student_id || "").trim();
  const cleanId = rawId.replace(/^#/, "");
  const idDisplay = cleanId ? `ID #${cleanId}` : "No ID assigned";
  const deptLabel = departmentLabel(student.department);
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
          style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
        >
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/admin/students"
              aria-label="Back to Student Directory"
              className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
            >
              <Icon name="arrow_back" style={{ fontSize: "20px" }} />
            </Link>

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
            <div className="w-14 h-14 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
              <span
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
              >
                {getInitials(student.full_name)}
              </span>
            </div>

            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h1
                  style={FONT_HEADLINE}
                  className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white truncate"
                >
                  {student.full_name}
                </h1>
                <span className={`px-2 py-1 rounded-none shrink-0 ${statusBadge.className}`}>
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                    {statusBadge.label}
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-4">
            {/* Section 1: Term Metrics Strip */}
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

            {/* Section 2: Guardian & Contact Information */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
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

              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                <li className="py-3 flex items-center justify-between gap-3">
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                    Primary guardian
                  </span>
                  <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] text-right truncate">
                    {primaryGuardianLabel}
                  </span>
                </li>

                <li className="py-3 flex items-center justify-between gap-3">
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                    Phone
                  </span>
                  {primaryPhone ? (
                    <a
                      href={`tel:${primaryPhone}`}
                      style={FONT_MONO}
                      className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF] hover:underline text-right truncate"
                    >
                      {primaryPhone}
                    </a>
                  ) : (
                    <span
                      style={FONT_MONO}
                      className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#737686] dark:text-[#8D90A0]"
                    >
                      —
                    </span>
                  )}
                </li>

                <li className="py-3 flex items-center justify-between gap-3">
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                    Email
                  </span>
                  {primaryEmail ? (
                    <a
                      href={`mailto:${primaryEmail}`}
                      className="text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] hover:text-[#0A52D4] text-right truncate"
                    >
                      {primaryEmail}
                    </a>
                  ) : (
                    <span className="text-[14px] leading-[20px] text-[#737686] dark:text-[#8D90A0]">
                      —
                    </span>
                  )}
                </li>

                <li className="py-3 flex items-center justify-between gap-3">
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                    Address
                  </span>
                  <span className="text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] text-right truncate">
                    {student.address || "—"}
                  </span>
                </li>

                {student.guardian2_name && student.parent_name && (
                  <li className="py-3 flex items-center justify-between gap-3">
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                      Secondary guardian
                    </span>
                    <span className="text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] text-right truncate">
                      {student.guardian2_name}
                      {student.guardian2_phone ? ` · ${student.guardian2_phone}` : ""}
                    </span>
                  </li>
                )}
              </ul>
            </section>
          </div>

          {/* Section 3: Today's Schedule & Administrative Notes */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                TODAY&#39;S SCHEDULE
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Classes &amp; notes
              </h2>
            </div>

            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
              {scheduleRows.map((row) => (
                <li key={row.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <span
                      style={FONT_MONO}
                      className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 w-12"
                    >
                      {row.time}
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

            {/* Administrative Note Strip */}
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-3 flex items-center gap-3">
              <div
                className={`w-7 h-7 flex items-center justify-center rounded-none shrink-0 ${
                  adminNote.tone === "warning"
                    ? "bg-[#FEF3C7] text-[#78350F]"
                    : "bg-[#DBE1FF] text-[#1B2E5F]"
                }`}
              >
                <Icon name={adminNote.icon || "medical_information"} style={{ fontSize: "18px" }} />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                  {adminNote.title}
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] break-words">
                  {adminNote.subtitle}
                </span>
              </div>
            </div>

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

        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          featureKey="reportCardPdfExport"
          currentPlan={subscription?.current_plan}
          userRole={userRole || "admin"}
        />
      </div>
    </PullToRefresh>
  );
}
