import { useState, useEffect, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { hasPermission } from "@/lib/authorization/model";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import {
  classifyDate,
  getExpectedSchoolDays,
  getClosedLabel,
} from "@/lib/schoolCalendar";
import { resolveActiveTerm } from "@/lib/academicTerm";
import {
  normalizeStudentStatus,
  parseClassAndArm,
  isStudentAdmittedOnDate,
  buildAttendanceLookup,
  computeStudentAttendanceMetrics,
  resolveAnalyticsRange,
  computePeriodAnalytics,
  exportToExcel,
  exportToPdf,
} from "@/lib/studentAttendanceAnalytics";
import StudentAttendanceHistoryModal from "@/components/admin/StudentAttendanceHistoryModal";
import AttendanceCorrectionModal from "@/components/admin/AttendanceCorrectionModal";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import AppLoader from "@/components/shared/AppLoader";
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
import { toast } from "sonner";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);
const PAGE_SIZE = 25;

function getSchoolInitials(name) {
  const words = (name || "School").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const STATUS_BADGE = {
  present: { label: "Present", cls: "bg-[#DCFCE7] text-[#14532D]" },
  absent: { label: "Absent", cls: "bg-[#FFDAD6] text-[#93000A]" },
  excused: { label: "Excused", cls: "bg-[#DBE1FF] text-[#1B2E5F]" },
  unmarked: { label: "Unmarked", cls: "bg-[#E7E7F2] text-[#434654]" },
  closed: { label: "Closed", cls: "bg-[#E7E7F2] text-[#434654]" },
};

/**
 * Paginated fetch of all student attendance records for a school so large schools
 * never hit /v2/list page caps.
 */
async function fetchAllSchoolAttendance(schoolId) {
  try {
    const all = [];
    let cursor = null;
    for (let pageIdx = 0; pageIdx < 30; pageIdx++) {
      const opts = { sort: "-date", limit: 500 };
      if (cursor) opts.cursor = cursor;
      const page = await base44.entities.Attendance.filter({ school_id: schoolId }, opts);
      const items = Array.isArray(page) ? page : page?.items || [];
      all.push(...items);
      if (Array.isArray(page) || !page?.next_cursor || items.length < 500) break;
      cursor = page.next_cursor;
    }
    return all;
  } catch {
    const res = await base44.entities.Attendance.filter({ school_id: schoolId }, "-date", 5000);
    return toArray(res);
  }
}

export default function AdminAttendance() {
  const { school, adminLevel, loading: schoolLoading } = useSchoolContext();
  const isScopedAdmin = adminLevel === "primary" || adminLevel === "secondary";
  const { subscription, canUse } = useSubscription(school?.id);
  const canExportAttendance = canUse("attendanceAnalyticsExport");
  const [showExportUpgrade, setShowExportUpgrade] = useState(false);
  const { calendarData } = useSchoolCalendar();
  const { totalUnread } = useNotifications();
  const { context } = useAuthorization();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const [activeTab, setActiveTab] = useState("register"); // register | analytics | monitoring | audit | settings
  const [date, setDate] = useState(todayStr);

  // Register filters & pagination
  const [search, setSearch] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [selectedArm, setSelectedArm] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [page, setPage] = useState(1);

  // Analytics period
  const [analyticsPeriod, setAnalyticsPeriod] = useState("weekly"); // daily | weekly | monthly | termly

  // Modals
  const [historyStudent, setHistoryStudent] = useState(null);
  const [correctionTarget, setCorrectionTarget] = useState(null); // { student, date, record }
  const [notifOpen, setNotifOpen] = useState(false);

  // Threshold & Settings state (preserved Unlocks + Window)
  const [thresholdInput, setThresholdInput] = useState(75);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [unlockForm, setUnlockForm] = useState({ date: "", class_id: "all", note: "" });
  const [windowEnd, setWindowEnd] = useState("10:00");
  const [savingWindow, setSavingWindow] = useState(false);

  const canManageAttendance =
    context?.role === "owner" ||
    context?.account_type === "platform_admin" ||
    hasPermission(context, "can_manage_students");

  // Data queries (existing entities only — zero duplicate entities)
  const { data: attendance = [], isLoading: attLoading } = useQuery({
    queryKey: ["attendance-all", school?.id],
    queryFn: () => (school ? fetchAllSchoolAttendance(school.id) : []),
    enabled: !!school,
  });

  const { data: rawStudents = [], isLoading: studentsLoading } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Student.filter({ school_id: school.id }, undefined, 2000)
            .then(toArray)
            .then((rows) => rows.filter((s) => !s.is_archived))
        : [],
    enabled: !!school,
  });

  const { data: rawClasses = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Class.filter({ school_id: school.id }, undefined, 200).then(toArray)
        : [],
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

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AcademicYear.filter({ school_id: school.id }).then(toArray)
        : [],
    enabled: !!school,
  });

  const { data: configs = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () =>
      school
        ? base44.entities.GradingConfig.filter({ school_id: school.id }).then(toArray)
        : [],
    enabled: !!school,
  });

  const { data: unlocks = [] } = useQuery({
    queryKey: ["attendance-unlocks", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AttendanceUnlock.filter({ school_id: school.id }).then(toArray)
        : [],
    enabled: !!school,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["attendance-audit-log", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AuditLog.filter(
            { school_id: school.id, action: "ATTENDANCE_CORRECTION" },
            "-created_date",
            100
          ).then(toArray)
        : [],
    enabled: !!school,
  });

  const config = configs[0] || null;
  const threshold = Number(config?.attendance_threshold) || 75;

  useEffect(() => {
    if (config) {
      setThresholdInput(Number(config.attendance_threshold) || 75);
      setWindowEnd(config.attendance_window_end || "10:00");
    }
  }, [config]);

  // Reset pagination when register filters change
  useEffect(() => {
    setPage(1);
  }, [date, search, selectedClassId, selectedArm, selectedStatus]);

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );
  const activeTerm = useMemo(
    () => (currentYear ? resolveActiveTerm(currentYear) : null),
    [currentYear]
  );

  // Deduplicated lookup of all student attendance records
  const attendanceLookup = useMemo(() => buildAttendanceLookup(attendance), [attendance]);

  const classMap = useMemo(() => {
    const m = new Map();
    classes.forEach((c) => m.set(c.id, c));
    return m;
  }, [classes]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status !== "inactive"),
    [students]
  );

  // Available arms derived from school classes
  const availableArms = useMemo(() => {
    const set = new Set();
    classes.forEach((c) => {
      const { arm } = parseClassAndArm(c.name);
      if (arm && arm !== "—") set.add(arm);
    });
    return Array.from(set).sort();
  }, [classes]);

  // Selected date classification (weekends, public holidays, approved school closures)
  const selectedDayInfo = useMemo(
    () => classifyDate(date, calendarData),
    [date, calendarData]
  );
  const isSelectedDateClosed = !selectedDayInfo.isExpectedSchoolDay;

  // ── 1 & 2. Selected Date Overview & Register Rows ────────────────────────
  const dailyStudentRows = useMemo(() => {
    return activeStudents
      .filter((s) => isStudentAdmittedOnDate(s, date))
      .map((s) => {
        const cls = classMap.get(s.class_id);
        const className = cls?.name || "Unassigned";
        const { baseClass, arm } = parseClassAndArm(className);
        const rec = isSelectedDateClosed ? null : attendanceLookup.get(`${s.id}::${date}`) || null;
        const status = isSelectedDateClosed ? "closed" : normalizeStudentStatus(rec?.status);
        return {
          student: s,
          classId: s.class_id || "",
          className,
          baseClass,
          arm,
          record: rec,
          status,
          note: rec?.description || "",
        };
      })
      .sort((a, b) => (a.student.full_name || "").localeCompare(b.student.full_name || ""));
  }, [activeStudents, date, classMap, isSelectedDateClosed, attendanceLookup]);

  const overviewStats = useMemo(() => {
    const total = dailyStudentRows.length;
    if (isSelectedDateClosed) {
      return { total, present: 0, absent: 0, excused: 0, unmarked: 0, pct: null };
    }
    let present = 0;
    let absent = 0;
    let excused = 0;
    let unmarked = 0;
    for (const r of dailyStudentRows) {
      if (r.status === "present") present += 1;
      else if (r.status === "absent") absent += 1;
      else if (r.status === "excused") excused += 1;
      else unmarked += 1;
    }
    const pct = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;
    return { total, present, absent, excused, unmarked, pct };
  }, [dailyStudentRows, isSelectedDateClosed]);

  // Filtered register rows
  const filteredRegisterRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dailyStudentRows.filter((row) => {
      if (selectedClassId !== "all" && row.classId !== selectedClassId) return false;
      if (selectedArm !== "all" && row.arm !== selectedArm) return false;
      if (selectedStatus !== "all" && row.status !== selectedStatus) return false;
      if (q) {
        const nameMatch = (row.student.full_name || "").toLowerCase().includes(q);
        const admMatch = (row.student.admission_number || "").toLowerCase().includes(q);
        if (!nameMatch && !admMatch) return false;
      }
      return true;
    });
  }, [dailyStudentRows, selectedClassId, selectedArm, selectedStatus, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRegisterRows.length / PAGE_SIZE));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRegisterRows.slice(start, start + PAGE_SIZE);
  }, [filteredRegisterRows, page]);

  // ── 3. Class Attendance Breakdown (for selected date) ────────────────────
  const classBreakdown = useMemo(() => {
    return classes
      .map((cls) => {
        const rows = dailyStudentRows.filter((r) => r.classId === cls.id);
        const total = rows.length;
        const present = rows.filter((r) => r.status === "present").length;
        const absent = rows.filter((r) => r.status === "absent").length;
        const excused = rows.filter((r) => r.status === "excused").length;
        const pct =
          !isSelectedDateClosed && total > 0 ? Math.round((present / total) * 1000) / 10 : null;
        return {
          classId: cls.id,
          className: cls.name,
          total,
          present,
          absent,
          excused,
          pct,
          isLow: pct !== null && pct < threshold,
        };
      })
      .filter((c) => c.total > 0)
      .sort((a, b) => (a.pct ?? 999) - (b.pct ?? 999));
  }, [classes, dailyStudentRows, isSelectedDateClosed, threshold]);

  // ── Term-wide expected school days (for Monitoring & Student History) ────
  const termExpectedDays = useMemo(() => {
    const range = resolveAnalyticsRange({
      period: "termly",
      referenceDate: todayStr,
      activeTerm,
      todayStr,
    });
    return getExpectedSchoolDays(range.start, range.end, calendarData);
  }, [activeTerm, todayStr, calendarData]);

  // ── 4. Period Analytics (Daily / Weekly / Monthly / Termly) ──────────────
  const analyticsRange = useMemo(
    () =>
      resolveAnalyticsRange({
        period: analyticsPeriod,
        referenceDate: date,
        activeTerm,
        todayStr,
      }),
    [analyticsPeriod, date, activeTerm, todayStr]
  );

  const periodAnalytics = useMemo(
    () =>
      computePeriodAnalytics({
        start: analyticsRange.start,
        end: analyticsRange.end,
        students: activeStudents,
        classes,
        attendanceLookup,
        calendarData,
      }),
    [analyticsRange, activeStudents, classes, attendanceLookup, calendarData]
  );

  // ── 5. Poor Attendance Monitoring ────────────────────────────────────────
  const monitoringList = useMemo(() => {
    return activeStudents
      .map((student) => {
        const metrics = computeStudentAttendanceMetrics(
          student,
          termExpectedDays,
          attendanceLookup
        );
        const cls = classMap.get(student.class_id);
        return {
          student,
          className: cls?.name || "Unassigned",
          ...metrics,
        };
      })
      .filter(
        (m) =>
          m.recordedDays > 0 &&
          ((m.attendancePct !== null && m.attendancePct < threshold) ||
            m.currentConsecutiveAbsent >= 2)
      )
      .sort((a, b) => (a.attendancePct ?? 100) - (b.attendancePct ?? 100));
  }, [activeStudents, termExpectedDays, attendanceLookup, classMap, threshold]);

  // ── Mutations (Threshold, Window, Unlocks) ───────────────────────────────
  const handleSaveThreshold = async () => {
    if (!school?.id) return;
    const clamped = Math.max(10, Math.min(100, Number(thresholdInput) || 75));
    setSavingThreshold(true);
    try {
      if (config?.id) {
        await base44.entities.GradingConfig.update(config.id, { attendance_threshold: clamped });
      } else {
        await base44.entities.GradingConfig.create({
          school_id: school.id,
          attendance_threshold: clamped,
        });
      }
      qc.invalidateQueries({ queryKey: ["grading-config", school.id] });
      toast.success(`Warning threshold saved (${clamped}%)`);
    } catch {
      toast.error("Could not save threshold");
    } finally {
      setSavingThreshold(false);
    }
  };

  const handleSaveWindow = async () => {
    if (!school?.id) return;
    setSavingWindow(true);
    try {
      if (config?.id) {
        await base44.entities.GradingConfig.update(config.id, {
          attendance_window_end: windowEnd,
        });
      } else {
        await base44.entities.GradingConfig.create({
          school_id: school.id,
          attendance_window_end: windowEnd,
        });
      }
      qc.invalidateQueries({ queryKey: ["grading-config", school.id] });
      toast.success("Attendance window updated");
    } catch {
      toast.error("Could not update window");
    } finally {
      setSavingWindow(false);
    }
  };

  const createUnlockMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      return base44.entities.AttendanceUnlock.create({
        school_id: school.id,
        date: data.date,
        class_id: data.class_id || "all",
        note: data.note || "",
        unlocked_by: user.email,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-unlocks"] });
      setUnlockForm({ date: "", class_id: "all", note: "" });
      toast.success("Date unlocked for teacher attendance");
    },
  });

  const [confirmRemoveUnlock, setConfirmRemoveUnlock] = useState(null);

  const deleteUnlockMutation = useMutation({
    mutationFn: (id) => base44.entities.AttendanceUnlock.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-unlocks"] });
      setConfirmRemoveUnlock(null);
      toast.success("Unlock removed");
    },
  });

  // ── Export Handlers (NO arrival/clock-in timestamps!) ────────────────────
  const handleExportRegisterExcel = () => {
    if (!canExportAttendance) { setShowExportUpgrade(true); return; }
    exportToExcel({
      filename: `student-attendance-${date}.xls`,
      sheetName: "Attendance Register",
      title: `${school?.name || "School"} — Student Attendance Register`,
      subtitle: `Date: ${date} · Present: ${overviewStats.present} · Absent: ${overviewStats.absent} · Excused: ${overviewStats.excused} · Rate: ${overviewStats.pct ?? 0}%`,
      headers: ["Student Name", "Admission Number", "Class", "Arm", "Attendance Status", "Administrative Note"],
      rows: filteredRegisterRows.map((r) => [
        r.student.full_name || "—",
        r.student.admission_number || "—",
        r.baseClass,
        r.arm,
        (STATUS_BADGE[r.status] || STATUS_BADGE.unmarked).label,
        r.note || "",
      ]),
    });
    toast.success("Exported attendance register to Excel");
  };

  const handleExportRegisterPdf = () => {
    if (!canExportAttendance) { setShowExportUpgrade(true); return; }
    exportToPdf({
      filename: `student-attendance-${date}.pdf`,
      schoolName: school?.name,
      title: "Student Attendance Register",
      subtitle: `Date: ${date}${isSelectedDateClosed ? ` (${getClosedLabel(selectedDayInfo)})` : ""}`,
      summaryItems: [
        { label: "Total Students", value: overviewStats.total },
        { label: "Present", value: overviewStats.present },
        { label: "Absent", value: overviewStats.absent },
        { label: "Excused", value: overviewStats.excused },
        { label: "Rate", value: overviewStats.pct !== null ? `${overviewStats.pct}%` : "Closed" },
      ],
      headers: ["Student Name", "Admission No.", "Class", "Arm", "Status"],
      rows: filteredRegisterRows.map((r) => [
        r.student.full_name || "—",
        r.student.admission_number || "—",
        r.baseClass,
        r.arm,
        (STATUS_BADGE[r.status] || STATUS_BADGE.unmarked).label,
      ]),
    });
    toast.success("Exported attendance register to PDF");
  };

  const handleExportAnalyticsExcel = () => {
    if (!canExportAttendance) { setShowExportUpgrade(true); return; }
    exportToExcel({
      filename: `attendance-analytics-${analyticsPeriod}-${analyticsRange.start}.xls`,
      sheetName: "Attendance Analytics",
      title: `${school?.name || "School"} — Student Attendance Analytics (${analyticsPeriod.toUpperCase()})`,
      subtitle: `Period: ${analyticsRange.label} (${analyticsRange.start} to ${analyticsRange.end}) · Overall Rate: ${periodAnalytics.overallRate}%`,
      headers: ["Class", "Students", "Scheduled Student-Days", "Present", "Absent", "Excused", "Attendance %"],
      rows: periodAnalytics.classComparison.map((c) => [
        c.className,
        c.studentCount,
        c.totalExpected,
        c.present,
        c.absent,
        c.excused,
        `${c.rate}%`,
      ]),
    });
    toast.success("Exported analytics report to Excel");
  };

  const handleExportAnalyticsPdf = () => {
    if (!canExportAttendance) { setShowExportUpgrade(true); return; }
    exportToPdf({
      filename: `attendance-analytics-${analyticsPeriod}-${analyticsRange.start}.pdf`,
      schoolName: school?.name,
      title: `Student Attendance Analytics (${analyticsPeriod.charAt(0).toUpperCase() + analyticsPeriod.slice(1)})`,
      subtitle: `Period: ${analyticsRange.label} (${analyticsRange.start} to ${analyticsRange.end})`,
      summaryItems: [
        { label: "Scheduled Days", value: periodAnalytics.expectedDays.length },
        { label: "Present", value: periodAnalytics.totalPresent },
        { label: "Absent", value: periodAnalytics.totalAbsent },
        { label: "Excused", value: periodAnalytics.totalExcused },
        { label: "Overall Rate", value: `${periodAnalytics.overallRate}%` },
      ],
      headers: ["Class", "Students", "Present", "Absent", "Excused", "Rate"],
      rows: periodAnalytics.classComparison.map((c) => [
        c.className,
        c.studentCount,
        c.present,
        c.absent,
        c.excused,
        `${c.rate}%`,
      ]),
    });
    toast.success("Exported analytics report to PDF");
  };

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["attendance-all", school?.id] }),
      qc.invalidateQueries({ queryKey: ["students", school?.id] }),
      qc.invalidateQueries({ queryKey: ["classes", school?.id] }),
      qc.invalidateQueries({ queryKey: ["attendance-audit-log", school?.id] }),
    ]);

  if (schoolLoading) return <AppLoader />;

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  let headerDateLabel = date;
  try {
    headerDateLabel = format(parseISO(date), "EEEE, d MMM yyyy");
  } catch {
    // keep raw
  }

  const tabs = [
    { key: "register", label: "Register" },
    { key: "analytics", label: "Analytics" },
    { key: "monitoring", label: `Alerts (${monitoringList.length})` },
    { key: "audit", label: "Audit Trail" },
    { key: "settings", label: "Unlocks" },
  ];

  const inputClass =
    "border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] px-3 py-2 text-[13px] rounded-none focus:outline-none focus:border-[#0A52D4]";

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Administrative Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <span className="text-[14px] leading-[18px] tracking-tight font-semibold">
                  {schoolInitials}
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                  {schoolName}
                </span>
                <span className="text-[14px] leading-[20px] font-normal text-white truncate">
                  Administration
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <GlobalSearch
                disableShortcut
                renderTrigger={({ openSearch }) => (
                  <button
                    type="button"
                    onClick={openSearch}
                    aria-label="Search students and classes"
                    className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
                  >
                    <Icon name="search" style={{ fontSize: "20px" }} />
                  </button>
                )}
              />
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
              <span className="text-[12px] leading-[16px] tabular-nums text-white truncate">
                {headerDateLabel} · {overviewStats.total.toLocaleString()} students enrolled
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Student attendance
              </h1>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={totalUnread > 0 ? "Notifications, unread alerts" : "Notifications"}
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100"
              >
                <Icon name="notifications" style={{ fontSize: "20px" }} />
              </button>
              {totalUnread > 0 && (
                <span
                  role="status"
                  aria-label="Unread alerts"
                  className="absolute top-1.5 right-1.5 inline-block w-2 h-2 bg-[#D97706] rounded-none pointer-events-none"
                />
              )}
            </div>
          </div>
        </header>

        <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
          {/* 1. ATTENDANCE OVERVIEW (Selected Date Summary Cards) */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  ATTENDANCE OVERVIEW
                </span>
                <span className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  {headerDateLabel}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="Select attendance date"
                  value={date}
                  max={todayStr}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${inputClass} h-9`}
                />
                {date !== todayStr && (
                  <button
                    type="button"
                    onClick={() => setDate(todayStr)}
                    className="h-9 px-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#0A52D4] hover:bg-[#F3F3FE] rounded-none"
                  >
                    Today
                  </button>
                )}
              </div>
            </div>

            {isSelectedDateClosed && (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  {getClosedLabel(selectedDayInfo)}
                </span>
                <span className="text-[11px] uppercase tracking-[0.4px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Excluded from attendance calculations
                </span>
              </div>
            )}

            {/* 5 Dynamic Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#C3C6D7] dark:border-[#434654] divide-y sm:divide-y-0 sm:divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
              <div className="p-3 flex flex-col gap-1.5">
                <div className="w-6 h-1 bg-[#191B23] dark:bg-[#E1E2ED]" />
                <span style={FONT_HEADLINE} className="text-[22px] font-bold tabular-nums">
                  {overviewStats.total}
                </span>
                <span className="text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Total Students
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1.5">
                <div className="w-6 h-1 bg-[#15803D]" />
                <span style={FONT_HEADLINE} className="text-[22px] font-bold tabular-nums text-[#15803D]">
                  {isSelectedDateClosed ? "—" : overviewStats.present}
                </span>
                <span className="text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Present
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1.5">
                <div className="w-6 h-1 bg-[#BA1A1A]" />
                <span style={FONT_HEADLINE} className="text-[22px] font-bold tabular-nums text-[#BA1A1A]">
                  {isSelectedDateClosed ? "0" : overviewStats.absent}
                </span>
                <span className="text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Absent
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1.5">
                <div className="w-6 h-1 bg-[#0A52D4]" />
                <span
                  style={FONT_HEADLINE}
                  className="text-[22px] font-bold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF]"
                >
                  {isSelectedDateClosed ? "—" : overviewStats.excused}
                </span>
                <span className="text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Excused
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1.5 col-span-2 sm:col-span-1">
                <div
                  className={`w-6 h-1 ${
                    isSelectedDateClosed
                      ? "bg-[#94A3B8]"
                      : (overviewStats.pct ?? 0) >= threshold
                        ? "bg-[#15803D]"
                        : "bg-[#D97706]"
                  }`}
                />
                <span
                  style={FONT_HEADLINE}
                  className={`text-[22px] font-bold tabular-nums ${
                    isSelectedDateClosed
                      ? "text-[#434654] dark:text-[#C3C6D7]"
                      : (overviewStats.pct ?? 0) >= threshold
                        ? "text-[#15803D]"
                        : "text-[#D97706]"
                  }`}
                >
                  {isSelectedDateClosed ? "Closed" : `${overviewStats.pct ?? 0}%`}
                </span>
                <span className="text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Overall Attendance
                </span>
              </div>
            </div>

            {/* Section Navigation Tabs */}
            <div
              role="tablist"
              aria-label="Student attendance views"
              className="grid grid-cols-5 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
            >
              {tabs.map((tab) => {
                const selected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.key)}
                    className={`py-2 px-1 text-center rounded-none transition-colors duration-100 ${
                      selected
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE]"
                    }`}
                  >
                    <span className="text-[11px] leading-[14px] tracking-[0.4px] font-semibold truncate block">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ── TAB 1: REGISTER + CLASS ATTENDANCE BREAKDOWN ─────────────────── */}
          {activeTab === "register" && (
            <>
              {/* 3. Class Attendance Breakdown */}
              {classBreakdown.length > 0 && (
                <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
                  <div className="flex items-end justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                        CLASS BREAKDOWN
                      </span>
                      <h2 style={FONT_HEADLINE} className="text-[18px] font-bold">
                        Attendance by class
                      </h2>
                    </div>
                    {selectedClassId !== "all" && (
                      <button
                        type="button"
                        onClick={() => setSelectedClassId("all")}
                        className="text-[12px] font-semibold text-[#0A52D4] hover:underline"
                      >
                        Show all classes
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {classBreakdown.map((cls) => {
                      const active = selectedClassId === cls.classId;
                      return (
                        <button
                          key={cls.classId}
                          type="button"
                          onClick={() =>
                            setSelectedClassId(active ? "all" : cls.classId)
                          }
                          className={`text-left p-3 border rounded-none transition-colors duration-100 ${
                            active
                              ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#282A32]"
                              : cls.isLow
                                ? "border-[#BA1A1A]/50 bg-[#FFDAD6]/20 hover:bg-[#FFDAD6]/35"
                                : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] hover:bg-[#F3F3FE]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-[14px] font-semibold truncate">
                              {cls.className}
                            </span>
                            <span
                              style={FONT_MONO}
                              className={`text-[13px] font-bold tabular-nums ${
                                isSelectedDateClosed
                                  ? "text-[#434654]"
                                  : cls.isLow
                                    ? "text-[#BA1A1A]"
                                    : "text-[#15803D]"
                              }`}
                            >
                              {isSelectedDateClosed ? "Closed" : `${cls.pct ?? 0}%`}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-[#E7E7F2] dark:bg-[#282A32] mb-1.5">
                            <div
                              className={`h-1.5 ${
                                isSelectedDateClosed
                                  ? "bg-[#94A3B8]"
                                  : cls.isLow
                                    ? "bg-[#BA1A1A]"
                                    : "bg-[#15803D]"
                              }`}
                              style={{ width: `${isSelectedDateClosed ? 0 : cls.pct ?? 0}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                            {isSelectedDateClosed
                              ? `${cls.total} students · School closed`
                              : `${cls.present} present · ${cls.absent} absent · ${cls.excused} excused`}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 2. Attendance Register Table */}
              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      ATTENDANCE REGISTER
                    </span>
                    <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                      Students ({filteredRegisterRows.length})
                    </h2>
                  </div>

                  {/* Export Excel & PDF */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportRegisterExcel}
                      disabled={filteredRegisterRows.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] disabled:opacity-50 rounded-none"
                    >
                      <Icon name="table_view" style={{ fontSize: "16px" }} />
                      <span>Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportRegisterPdf}
                      disabled={filteredRegisterRows.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold hover:bg-[#003CA4] disabled:opacity-50 rounded-none"
                    >
                      <Icon name="picture_as_pdf" style={{ fontSize: "16px" }} />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>

                {/* Search + Class + Arm + Status Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                    <Icon
                      name="search"
                      style={{ fontSize: "18px" }}
                      className="text-[#434654] pl-2.5 shrink-0"
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search name or admission no..."
                      className="w-full bg-transparent border-0 px-2 py-2 text-[13px] focus:outline-none focus:ring-0"
                    />
                  </div>

                  <select
                    aria-label="Filter by class"
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">All Classes</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by arm"
                    value={selectedArm}
                    onChange={(e) => setSelectedArm(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">All Arms</option>
                    {availableArms.map((arm) => (
                      <option key={arm} value={arm}>
                        Arm {arm}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by attendance status"
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">All Statuses</option>
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="excused">Excused</option>
                    <option value="unmarked">Unmarked</option>
                  </select>
                </div>

                {/* Register Table (NO arrival/clock-in times or timestamps!) */}
                <div className="border border-[#C3C6D7] dark:border-[#434654] overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse">
                    <thead className="bg-[#F3F3FE] dark:bg-[#191B23] border-b border-[#C3C6D7] dark:border-[#434654]">
                      <tr>
                        <th className="text-left text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] px-3.5 py-2.5">
                          Student Name
                        </th>
                        <th className="text-left text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] px-3 py-2.5">
                          Admission No.
                        </th>
                        <th className="text-left text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] px-3 py-2.5">
                          Class
                        </th>
                        <th className="text-left text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] px-3 py-2.5">
                          Arm
                        </th>
                        <th className="text-center text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] px-3 py-2.5">
                          Status
                        </th>
                        {canManageAttendance && !isSelectedDateClosed && (
                          <th className="text-right text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] px-3.5 py-2.5">
                            Manage
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                      {attLoading || studentsLoading ? (
                        <tr>
                          <td colSpan={6} className="text-center py-8 text-sm text-muted-foreground">
                            Loading attendance register...
                          </td>
                        </tr>
                      ) : paginatedRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-8 text-sm text-muted-foreground">
                            No students match the selected filters.
                          </td>
                        </tr>
                      ) : (
                        paginatedRows.map((row) => {
                          const badge = STATUS_BADGE[row.status] || STATUS_BADGE.unmarked;
                          return (
                            <tr
                              key={row.student.id}
                              className="hover:bg-[#F3F3FE]/70 dark:hover:bg-[#282A32] transition-colors"
                            >
                              <td className="px-3.5 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => setHistoryStudent(row.student)}
                                  className="text-left group"
                                >
                                  <span className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED] group-hover:text-[#0A52D4] group-hover:underline block">
                                    {row.student.full_name}
                                  </span>
                                  {row.note && (
                                    <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7] block truncate max-w-[240px]">
                                      Note: {row.note}
                                    </span>
                                  )}
                                </button>
                              </td>
                              <td
                                style={FONT_MONO}
                                className="px-3 py-2.5 text-[12px] text-[#434654] dark:text-[#C3C6D7] tabular-nums"
                              >
                                {row.student.admission_number || "—"}
                              </td>
                              <td className="px-3 py-2.5 text-[13px] font-medium">
                                {row.baseClass}
                              </td>
                              <td className="px-3 py-2.5 text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                                {row.arm}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <span
                                  className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-none ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              {canManageAttendance && !isSelectedDateClosed && (
                                <td className="px-3.5 py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCorrectionTarget({
                                        student: row.student,
                                        className: row.className,
                                        date,
                                        record: row.record,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[11px] font-semibold text-[#0A52D4] hover:bg-[#F3F3FE] rounded-none"
                                  >
                                    <Icon name="edit" style={{ fontSize: "14px" }} />
                                    <span>Edit</span>
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {filteredRegisterRows.length > PAGE_SIZE && (
                  <div className="flex items-center justify-between gap-2 pt-1 text-[12px]">
                    <span className="text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                      Showing {(page - 1) * PAGE_SIZE + 1}–
                      {Math.min(page * PAGE_SIZE, filteredRegisterRows.length)} of{" "}
                      {filteredRegisterRows.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] font-semibold disabled:opacity-40 hover:bg-[#F3F3FE] rounded-none"
                      >
                        Prev
                      </button>
                      <span style={FONT_MONO} className="px-2 font-semibold tabular-nums">
                        {page} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] font-semibold disabled:opacity-40 hover:bg-[#F3F3FE] rounded-none"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ── TAB 2: ATTENDANCE ANALYTICS (Daily / Weekly / Monthly / Termly) ─ */}
          {activeTab === "analytics" && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    ATTENDANCE ANALYTICS
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                    {analyticsRange.label}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportAnalyticsExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold hover:bg-[#F3F3FE] rounded-none"
                  >
                    <Icon name="table_view" style={{ fontSize: "16px" }} />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAnalyticsPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold hover:bg-[#003CA4] rounded-none"
                  >
                    <Icon name="picture_as_pdf" style={{ fontSize: "16px" }} />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {/* Period Switcher */}
              <div
                role="tablist"
                aria-label="Analytics period"
                className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
              >
                {[
                  { key: "daily", label: "Daily" },
                  { key: "weekly", label: "Weekly" },
                  { key: "monthly", label: "Monthly" },
                  { key: "termly", label: "Termly" },
                ].map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    role="tab"
                    aria-selected={analyticsPeriod === p.key}
                    onClick={() => setAnalyticsPeriod(p.key)}
                    className={`py-2 text-[12px] font-semibold rounded-none transition-colors ${
                      analyticsPeriod === p.key
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Period Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#C3C6D7] dark:border-[#434654] divide-y sm:divide-y-0 sm:divide-x divide-[#C3C6D7] dark:divide-[#434654]">
                <div className="p-3">
                  <p className="text-[11px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                    Scheduled Days
                  </p>
                  <p style={FONT_MONO} className="text-[20px] font-bold mt-0.5">
                    {periodAnalytics.expectedDays.length}
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                    Overall Rate
                  </p>
                  <p style={FONT_MONO} className="text-[20px] font-bold text-[#15803D] mt-0.5">
                    {periodAnalytics.overallRate}%
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                    Present
                  </p>
                  <p style={FONT_MONO} className="text-[20px] font-bold mt-0.5">
                    {periodAnalytics.totalPresent}
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                    Absent
                  </p>
                  <p style={FONT_MONO} className="text-[20px] font-bold text-[#BA1A1A] mt-0.5">
                    {periodAnalytics.totalAbsent}
                  </p>
                </div>
                <div className="p-3 col-span-2 sm:col-span-1">
                  <p className="text-[11px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                    Excluded Days
                  </p>
                  <p style={FONT_MONO} className="text-[20px] font-bold text-[#434654] mt-0.5">
                    {periodAnalytics.nonSchoolCounts.totalNonSchoolDays}
                  </p>
                </div>
              </div>

              {/* Trend Chart */}
              {periodAnalytics.dailyTrend.length > 0 && (
                <div className="border border-[#C3C6D7] dark:border-[#434654] p-4">
                  <h3 className="text-[13px] font-semibold mb-3">
                    Attendance Trend (% Present on Scheduled School Days)
                  </h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart
                      data={periodAnalytics.dailyTrend}
                      margin={{ top: 4, right: 8, bottom: 4, left: -16 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#C3C6D7" opacity={0.4} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                      <Tooltip
                        formatter={(val) => [`${val}%`, "Attendance Rate"]}
                        contentStyle={{
                          borderRadius: "0px",
                          border: "1px solid #C3C6D7",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="rate" fill="#0A52D4" radius={[0, 0, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Class Comparisons */}
              <div className="space-y-2">
                <h3 className="text-[13px] font-semibold">Class Comparison</h3>
                <div className="border border-[#C3C6D7] dark:border-[#434654] overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse">
                    <thead className="bg-[#F3F3FE] dark:bg-[#191B23] border-b border-[#C3C6D7] dark:border-[#434654]">
                      <tr>
                        <th className="text-left text-[11px] uppercase font-semibold px-3.5 py-2.5">
                          Class
                        </th>
                        <th className="text-center text-[11px] uppercase font-semibold px-3 py-2.5">
                          Students
                        </th>
                        <th className="text-center text-[11px] uppercase font-semibold px-3 py-2.5">
                          Present
                        </th>
                        <th className="text-center text-[11px] uppercase font-semibold px-3 py-2.5">
                          Absent
                        </th>
                        <th className="text-center text-[11px] uppercase font-semibold px-3 py-2.5">
                          Excused
                        </th>
                        <th className="text-right text-[11px] uppercase font-semibold px-3.5 py-2.5">
                          Rate
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                      {periodAnalytics.classComparison.map((c) => (
                        <tr key={c.classId} className="hover:bg-[#F3F3FE]/60">
                          <td className="px-3.5 py-2.5 text-[13px] font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClassId(c.classId);
                                setActiveTab("register");
                              }}
                              className="hover:text-[#0A52D4] hover:underline"
                            >
                              {c.className}
                            </button>
                          </td>
                          <td style={FONT_MONO} className="px-3 py-2.5 text-center text-[12px]">
                            {c.studentCount}
                          </td>
                          <td
                            style={FONT_MONO}
                            className="px-3 py-2.5 text-center text-[12px] text-[#15803D]"
                          >
                            {c.present}
                          </td>
                          <td
                            style={FONT_MONO}
                            className="px-3 py-2.5 text-center text-[12px] text-[#BA1A1A]"
                          >
                            {c.absent}
                          </td>
                          <td
                            style={FONT_MONO}
                            className="px-3 py-2.5 text-center text-[12px] text-[#0A52D4]"
                          >
                            {c.excused}
                          </td>
                          <td
                            style={FONT_MONO}
                            className={`px-3.5 py-2.5 text-right text-[13px] font-bold ${
                              c.rate >= threshold ? "text-[#15803D]" : "text-[#BA1A1A]"
                            }`}
                          >
                            {c.rate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* ── TAB 3: POOR ATTENDANCE MONITORING ────────────────────────────── */}
          {activeTab === "monitoring" && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    EARLY INTERVENTION
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                    Poor attendance monitoring ({monitoringList.length})
                  </h2>
                </div>

                {/* Configurable Warning Threshold */}
                <div className="flex items-center gap-2">
                  <Label className="text-xs font-semibold whitespace-nowrap">
                    Warning Threshold (%)
                  </Label>
                  <Input
                    type="number"
                    min="10"
                    max="100"
                    value={thresholdInput}
                    onChange={(e) => setThresholdInput(e.target.value)}
                    className="w-20 h-9 rounded-none"
                  />
                  <Button
                    size="sm"
                    onClick={handleSaveThreshold}
                    loading={savingThreshold}
                    className="h-9 rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
                  >
                    Save
                  </Button>
                </div>
              </div>

              {monitoringList.length === 0 ? (
                <div className="border border-[#C3C6D7] dark:border-[#434654] py-10 px-4 text-center">
                  <p className="text-[14px] font-semibold text-[#15803D]">
                    No students currently flagged
                  </p>
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                    All students with recorded attendance are at or above {threshold}% with no consecutive unexplained absences.
                  </p>
                </div>
              ) : (
                <div className="border border-[#C3C6D7] dark:border-[#434654] overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse">
                    <thead className="bg-[#F3F3FE] dark:bg-[#191B23] border-b border-[#C3C6D7] dark:border-[#434654]">
                      <tr>
                        <th className="text-left text-[11px] uppercase font-semibold px-3.5 py-2.5">
                          Student
                        </th>
                        <th className="text-left text-[11px] uppercase font-semibold px-3 py-2.5">
                          Admission No.
                        </th>
                        <th className="text-left text-[11px] uppercase font-semibold px-3 py-2.5">
                          Class
                        </th>
                        <th className="text-center text-[11px] uppercase font-semibold px-3 py-2.5">
                          Days Absent
                        </th>
                        <th className="text-center text-[11px] uppercase font-semibold px-3 py-2.5">
                          Consecutive Absent
                        </th>
                        <th className="text-right text-[11px] uppercase font-semibold px-3.5 py-2.5">
                          Attendance %
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                      {monitoringList.map((m) => (
                        <tr
                          key={m.student.id}
                          onClick={() => setHistoryStudent(m.student)}
                          className="cursor-pointer hover:bg-[#FFDAD6]/30 transition-colors"
                        >
                          <td className="px-3.5 py-2.5 text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                            {m.student.full_name}
                          </td>
                          <td
                            style={FONT_MONO}
                            className="px-3 py-2.5 text-[12px] text-[#434654] dark:text-[#C3C6D7]"
                          >
                            {m.student.admission_number || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-[13px]">{m.className}</td>
                          <td
                            style={FONT_MONO}
                            className="px-3 py-2.5 text-center text-[13px] font-bold text-[#BA1A1A]"
                          >
                            {m.absent}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {m.currentConsecutiveAbsent >= 2 ? (
                              <span className="px-2 py-0.5 bg-[#FFDAD6] text-[#93000A] text-[11px] font-semibold">
                                {m.currentConsecutiveAbsent} days streak
                              </span>
                            ) : (
                              <span className="text-[12px] text-muted-foreground">—</span>
                            )}
                          </td>
                          <td
                            style={FONT_MONO}
                            className={`px-3.5 py-2.5 text-right text-[13px] font-bold ${
                              (m.attendancePct ?? 100) < threshold
                                ? "text-[#BA1A1A]"
                                : "text-[#D97706]"
                            }`}
                          >
                            {m.attendancePct !== null ? `${m.attendancePct.toFixed(1)}%` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ── TAB 4: MANUAL CORRECTION AUDIT TRAIL ─────────────────────────── */}
          {activeTab === "audit" && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  COMPLIANCE &amp; ACCOUNTABILITY
                </span>
                <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                  Attendance correction audit trail ({auditLogs.length})
                </h2>
              </div>

              {auditLogs.length === 0 ? (
                <div className="border border-[#C3C6D7] dark:border-[#434654] py-8 px-4 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No manual attendance corrections have been recorded yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                  {auditLogs.map((log) => {
                    let parsed = null;
                    try {
                      parsed = log.details ? JSON.parse(log.details) : null;
                    } catch {
                      parsed = null;
                    }
                    return (
                      <li key={log.id} className="px-4 py-3 flex flex-col gap-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[14px] font-semibold">
                            {log.target_name || "Student"}{" "}
                            {parsed?.class_name ? `(${parsed.class_name})` : ""}
                          </span>
                          <span
                            style={FONT_MONO}
                            className="text-[11px] text-[#434654] dark:text-[#C3C6D7] tabular-nums"
                          >
                            {log.created_date
                              ? format(new Date(log.created_date), "dd MMM yyyy, HH:mm")
                              : ""}
                          </span>
                        </div>
                        <p className="text-[13px] text-[#191B23] dark:text-[#E1E2ED]">
                          Date <strong>{parsed?.date || "—"}</strong>:{" "}
                          <span className="uppercase text-[11px] font-semibold px-1.5 py-0.5 bg-[#E7E7F2] text-[#434654]">
                            {parsed?.previous_status || "unmarked"}
                          </span>{" "}
                          →{" "}
                          <span className="uppercase text-[11px] font-semibold px-1.5 py-0.5 bg-[#DBE1FF] text-[#1B2E5F]">
                            {parsed?.new_status || "updated"}
                          </span>
                        </p>
                        <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                          Corrected by <strong>{log.actor_name || log.actor_email || "Admin"}</strong>
                          {parsed?.reason ? ` · Reason: "${parsed.reason}"` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* ── TAB 5: UNLOCKS & ATTENDANCE WINDOW (Preserved Functionality) ── */}
          {activeTab === "settings" && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-5">
              {/* Attendance Window */}
              <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 max-w-xl space-y-3">
                <div>
                  <h3 className="text-[15px] font-bold">Daily Submission Window</h3>
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                    Teachers can submit or update class attendance for today until this cutoff time.
                  </p>
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label className="text-xs">Window Cutoff Time</Label>
                    <Input
                      type="time"
                      value={windowEnd}
                      onChange={(e) => setWindowEnd(e.target.value)}
                      className="mt-1 h-9 rounded-none"
                    />
                  </div>
                  <Button
                    onClick={handleSaveWindow}
                    loading={savingWindow}
                    className="h-9 rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
                  >
                    Save Window
                  </Button>
                </div>
              </div>

              {/* Unlock Past Date */}
              <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 max-w-2xl space-y-3">
                <div>
                  <h3 className="text-[15px] font-bold">Unlock a Past Date for Teachers</h3>
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                    Allow teachers to submit attendance for a past scheduled school date.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <Label className="text-xs">Date to Unlock</Label>
                    <Input
                      type="date"
                      max={format(new Date(Date.now() - 86400000), "yyyy-MM-dd")}
                      value={unlockForm.date}
                      onChange={(e) => setUnlockForm((f) => ({ ...f, date: e.target.value }))}
                      className="mt-1 h-9 rounded-none"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Class</Label>
                    <Select
                      value={unlockForm.class_id}
                      onValueChange={(v) => setUnlockForm((f) => ({ ...f, class_id: v }))}
                    >
                      <SelectTrigger className="mt-1 h-9 rounded-none">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-none">
                        <SelectItem value="all">All Classes</SelectItem>
                        {classes.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Note (optional)</Label>
                    <Input
                      value={unlockForm.note}
                      onChange={(e) => setUnlockForm((f) => ({ ...f, note: e.target.value }))}
                      placeholder="Reason..."
                      className="mt-1 h-9 rounded-none"
                    />
                  </div>
                </div>
                <Button
                  onClick={() => createUnlockMutation.mutate(unlockForm)}
                  disabled={createUnlockMutation.isPending || !unlockForm.date}
                  className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
                >
                  {createUnlockMutation.isPending ? "Unlocking..." : "Grant Unlock"}
                </Button>

                {unlocks.length > 0 && (
                  <div className="pt-3 border-t border-[#C3C6D7] dark:border-[#434654] space-y-2">
                    <p className="text-[11px] uppercase font-semibold text-[#434654]">
                      Active Unlocks ({unlocks.length})
                    </p>
                    {unlocks.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 p-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-xs"
                      >
                        <div>
                          <span className="font-semibold">{u.date}</span> ·{" "}
                          {u.class_id === "all"
                            ? "All Classes"
                            : classMap.get(u.class_id)?.name || "Class"}
                          {u.note ? ` · ${u.note}` : ""}
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveUnlock(u)}
                          className="text-[#BA1A1A] font-semibold hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Individual Student Attendance History Modal */}
        <StudentAttendanceHistoryModal
          open={!!historyStudent}
          onOpenChange={(o) => {
            if (!o) setHistoryStudent(null);
          }}
          student={historyStudent}
          className={
            historyStudent ? classMap.get(historyStudent.class_id)?.name || "Unassigned" : ""
          }
          expectedDays={termExpectedDays}
          attendanceLookup={attendanceLookup}
          auditLogs={auditLogs}
          threshold={threshold}
          canEdit={canManageAttendance}
          onEditRecord={(student, recDate, rec) => {
            setCorrectionTarget({
              student,
              className: classMap.get(student.class_id)?.name || "Unassigned",
              date: recDate,
              record: rec,
            });
          }}
        />

        {/* Manual Correction & Confirmation Modal */}
        <AttendanceCorrectionModal
          open={!!correctionTarget}
          onOpenChange={(o) => {
            if (!o) setCorrectionTarget(null);
          }}
          schoolId={school?.id}
          student={correctionTarget?.student}
          className={correctionTarget?.className}
          date={correctionTarget?.date}
          existingRecord={correctionTarget?.record}
          activeTerm={activeTerm?.value || "term_1"}
        />

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
      <UpgradeModal
        open={showExportUpgrade}
        onClose={() => setShowExportUpgrade(false)}
        featureKey="attendanceAnalyticsExport"
        currentPlan={subscription?.current_plan}
      />
      <ConfirmDeleteDialog
        open={!!confirmRemoveUnlock}
        onOpenChange={(o) => { if (!o && !deleteUnlockMutation.isPending) setConfirmRemoveUnlock(null); }}
        onConfirm={() => confirmRemoveUnlock && deleteUnlockMutation.mutate(confirmRemoveUnlock.id)}
        loading={deleteUnlockMutation.isPending}
        title="Remove attendance unlock?"
        description={`Re-lock ${confirmRemoveUnlock?.date || "this date"} so teachers can no longer submit backdated attendance for it?`}
        confirmLabel="Remove unlock"
      />
    </PullToRefresh>
  );
}
