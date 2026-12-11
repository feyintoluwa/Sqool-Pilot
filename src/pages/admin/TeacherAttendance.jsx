import { useState, useMemo, useEffect } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, endOfMonth } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useNotifications } from "@/hooks/useNotifications";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { usePendingPhotoApprovals } from "@/hooks/usePendingPhotoApprovals";
import { usePendingClockInApprovals } from "@/hooks/usePendingClockInApprovals";
import { getExpectedSchoolDays } from "@/lib/schoolCalendar";
import AdminAttendanceSetupWizard from "@/components/attendance-setup/AdminAttendanceSetupWizard";
import PendingPhotoApprovals from "@/components/admin/PendingPhotoApprovals";
import PendingClockInApprovals from "@/components/admin/PendingClockInApprovals";
import AttendanceArchiveStats from "@/components/admin/AttendanceArchiveStats";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import AppLoader from "@/components/shared/AppLoader";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);
const PAGE_STEP = 30;

function getSchoolInitials(name) {
  const words = (name || "School").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getInitials(name) {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "ST";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function getAllTerms(academicYears) {
  return (academicYears || []).flatMap((year) =>
    (year.terms || []).map((term, i) => ({
      key: `${year.id}-${i}`,
      label: `${term.name} — ${year.name}`,
      start_date: term.start_date,
      end_date: term.end_date,
      yearName: year.name,
      termName: term.name,
    }))
  );
}

const ROW_STYLE = {
  in: {
    tile: "bg-[#DBE1FF] text-[#1B2E5F]",
    badge: "bg-[#DCFCE7] text-[#14532D]",
    label: "In",
  },
  late: {
    tile: "bg-[#DBE1FF] text-[#1B2E5F]",
    badge: "bg-[#FEF3C7] text-[#78350F]",
    label: "Late",
  },
  absent: {
    tile: "bg-[#FFDAD6] text-[#93000A]",
    badge: "bg-[#FFDAD6] text-[#93000A]",
    label: "Absent",
  },
  leave: {
    tile: "bg-[#FEF3C7] text-[#78350F]",
    badge: "bg-[#FEF3C7] text-[#78350F]",
    label: "Leave",
  },
};

function SummaryCell({ bar, value, label, sub, big = true, valueClass = "text-[#191B23] dark:text-[#E1E2ED]" }) {
  return (
    <div className="p-3 flex flex-col gap-2 min-w-0">
      <div className={`w-6 h-1 ${bar}`} />
      <span
        style={FONT_HEADLINE}
        className={`${
          big
            ? "text-[24px] leading-[30px] tracking-[-0.25px]"
            : "text-[20px] leading-[26px] tracking-[-0.2px]"
        } font-bold tabular-nums ${valueClass}`}
      >
        {value}
      </span>
      <div className="flex flex-col">
        <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
          {label}
        </span>
        <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
          {sub}
        </span>
      </div>
    </div>
  );
}

export default function AdminTeacherAttendance() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { calendarData } = useSchoolCalendar();
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();
  useStatusBarTint("#0A52D4");

  const [mode, setMode] = useState("daily"); // "daily" | "month" | "term"
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [monthYear, setMonthYear] = useState(format(new Date(), "yyyy-MM"));
  const [termKey, setTermKey] = useState(null);
  const [statusTab, setStatusTab] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      school ? base44.entities.AcademicYear.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const allTerms = useMemo(() => getAllTerms(academicYears), [academicYears]);

  useEffect(() => {
    if (mode === "term" && !termKey && allTerms.length > 0) {
      const today = format(new Date(), "yyyy-MM-dd");
      const current = allTerms.find((t) => t.start_date <= today && t.end_date >= today);
      setTermKey(current?.key || allTerms[0].key);
    }
  }, [mode, termKey, allTerms]);

  useEffect(() => {
    setVisibleCount(PAGE_STEP);
  }, [statusTab, mode, date, monthYear, termKey]);

  const dateRange = useMemo(() => {
    if (mode === "daily") return { start: date, end: date };
    if (mode === "month") {
      const d = new Date(monthYear + "-01T00:00:00");
      return { start: format(d, "yyyy-MM-dd"), end: format(endOfMonth(d), "yyyy-MM-dd") };
    }
    if (mode === "term" && termKey) {
      const term = allTerms.find((t) => t.key === termKey);
      if (term) return { start: term.start_date, end: term.end_date };
    }
    return null;
  }, [mode, date, monthYear, termKey, allTerms]);

  const { data: records = [], isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["teacher-attendance-archive", school?.id, dateRange?.start, dateRange?.end],
    queryFn: async () => {
      const res = await base44.entities.TeacherAttendance.filter(
        { school_id: school.id, date: { $gte: dateRange.start, $lte: dateRange.end } },
        { sort: "date", limit: 2000 }
      );
      return toArray(res);
    },
    enabled: !!school && !!dateRange,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () =>
      school ? base44.entities.Teacher.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const { data: configs = [], isLoading: configLoading } = useQuery({
    queryKey: ["attendance-config", school?.id],
    queryFn: () =>
      school ? base44.entities.AttendanceConfig.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const config = configs[0];
  const { pendingTeachers } = usePendingPhotoApprovals(!!school);
  const { pendingApprovals } = usePendingClockInApprovals(!!school);

  const sortedRecords = useMemo(
    () =>
      [...records].sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (a.clock_in_time || "").localeCompare(b.clock_in_time || "");
      }),
    [records]
  );

  const periodLabel = useMemo(() => {
    if (mode === "daily") return format(new Date(date + "T00:00:00"), "MMMM d, yyyy");
    if (mode === "month") return format(new Date(monthYear + "-01T00:00:00"), "MMMM yyyy");
    if (mode === "term" && termKey) {
      const term = allTerms.find((t) => t.key === termKey);
      return term ? `${term.termName} — ${term.yearName}` : "";
    }
    return "";
  }, [mode, date, monthYear, termKey, allTerms]);

  // Daily register rows: every staff member classified in / late / absent / leave
  const dailyRows = useMemo(() => {
    const clockByTeacher = new Map();
    records.forEach((r) => {
      if (r.teacher_id && !clockByTeacher.has(r.teacher_id)) clockByTeacher.set(r.teacher_id, r);
    });
    const order = { in: 0, late: 1, absent: 2, leave: 3 };
    return teachers
      .map((t) => {
        const rec = clockByTeacher.get(t.id) || null;
        const onLeave = t.status === "inactive";
        const key = onLeave ? "leave" : rec ? (rec.status === "late" ? "late" : "in") : "absent";
        const tab = key === "late" ? "in" : key;
        const role = t.subject || t.department || (t.level ? `${t.level} staff` : "Staff");
        let note;
        if (key === "leave") note = t.leave_notes || "Approved leave";
        else if (rec) {
          const t5 = rec.clock_in_time ? rec.clock_in_time.slice(0, 5) : "";
          note = `Clocked in${t5 ? ` ${t5}` : ""}${rec.status === "late" ? " · Late" : ""}`;
        } else note = "Not clocked in";
        return { teacher: t, rec, key, tab, role, note };
      })
      .sort(
        (a, b) =>
          order[a.key] - order[b.key] ||
          (a.teacher.full_name || "").localeCompare(b.teacher.full_name || "")
      );
  }, [teachers, records]);

  const dailyCounts = useMemo(() => {
    const c = { all: dailyRows.length, in: 0, absent: 0, leave: 0, late: 0 };
    dailyRows.forEach((r) => {
      c[r.tab] += 1;
      if (r.key === "late") c.late += 1;
    });
    return c;
  }, [dailyRows]);

  const shownDaily = useMemo(
    () => dailyRows.filter((r) => statusTab === "all" || r.tab === statusTab),
    [dailyRows, statusTab]
  );

  // Department / subject unit coverage for the selected day
  const unitCoverage = useMemo(() => {
    const map = new Map();
    dailyRows.forEach((r) => {
      const unit = (r.teacher.department || r.teacher.subject || "General").trim() || "General";
      if (!map.has(unit)) map.set(unit, { unit, present: 0, total: 0 });
      const e = map.get(unit);
      e.total += 1;
      if (r.key === "in" || r.key === "late") e.present += 1;
    });
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [dailyRows]);

  // Month / term aggregates
  const periodStats = useMemo(() => {
    const expectedDays = dateRange
      ? getExpectedSchoolDays(dateRange.start, dateRange.end, calendarData).length
      : 0;
    const staffCount = teachers.filter((t) => t.status !== "inactive").length;
    const total = records.length;
    const late = records.filter((r) => r.status === "late").length;
    const expectedStaffDays = expectedDays * staffCount;
    const rate = expectedStaffDays > 0 ? Math.min(100, (total / expectedStaffDays) * 100) : null;
    const absences = expectedStaffDays > 0 ? Math.max(0, expectedStaffDays - total) : null;
    const onLeaveStaff = teachers.filter((t) => t.status === "inactive").length;
    return { expectedDays, staffCount, total, late, rate, absences, onLeaveStaff };
  }, [records, teachers, dateRange, calendarData]);

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["teacher-attendance-archive"] }),
      qc.invalidateQueries({ queryKey: ["teachers", school?.id] }),
      qc.invalidateQueries({ queryKey: ["attendance-config", school?.id] }),
    ]);

  if (schoolLoading || configLoading) return <AppLoader />;

  if (!school) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-muted-foreground">
        School not found. Please complete your school registration first.
      </div>
    );
  }

  // First-time setup wizard — gates the attendance page until complete
  if (!config?.setup_completed) {
    return (
      <AdminAttendanceSetupWizard
        school={school}
        config={config}
        onComplete={() => qc.invalidateQueries({ queryKey: ["attendance-config"] })}
      />
    );
  }

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const updatedLabel = dataUpdatedAt ? format(new Date(dataUpdatedAt), "HH:mm") : "—";
  const headerDate =
    mode === "daily" ? format(new Date(date + "T00:00:00"), "EEEE, d MMM") : periodLabel || "Period";

  const periodTabs = [
    { key: "daily", label: "Day" },
    { key: "month", label: "Month" },
    { key: "term", label: "Term" },
  ];

  const statusTabs = [
    { key: "all", label: `All (${dailyCounts.all})` },
    { key: "in", label: `In (${dailyCounts.in})` },
    { key: "absent", label: `Absent (${dailyCounts.absent})` },
    { key: "leave", label: `Leave (${dailyCounts.leave})` },
  ];

  const inputClass =
    "border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] px-3 py-2 text-[14px] leading-[20px] rounded-none focus:outline-none focus:border-[#0A52D4]";

  const shiftMonth = (delta) => {
    const [y, m] = monthYear.split("-").map(Number);
    const d = new Date(y, m - 1, 1);
    d.setMonth(d.getMonth() + delta);
    setMonthYear(format(d, "yyyy-MM"));
  };

  const hairlineBtn =
    "inline-flex items-center justify-center w-10 h-10 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100";

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Administrative Header (Shell Parity) */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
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
                    aria-label="Search staff and students"
                    className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
                  >
                    <Icon name="search" style={{ fontSize: "20px" }} />
                  </button>
                )}
              />
              <button
                type="button"
                onClick={() => outletCtx.toggleSidebar?.()}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
              >
                <Icon name="menu" style={{ fontSize: "20px" }} />
              </button>
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[12px] leading-[16px] tabular-nums text-white truncate">
                {headerDate} · {teachers.length.toLocaleString()} staff tracked
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Staff attendance
              </h1>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={totalUnread > 0 ? "Notifications, unread alerts" : "Notifications"}
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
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
          {/* Pending approvals (preserved workflows) */}
          {(pendingApprovals?.length > 0 || pendingTeachers?.length > 0) && (
            <div className="px-4 lg:px-0 flex flex-col gap-3 pt-3 lg:pt-0">
              <PendingClockInApprovals approvals={pendingApprovals} />
              <PendingPhotoApprovals teachers={pendingTeachers} />
            </div>
          )}

          {/* Period Switcher & Live Summary */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                ATTENDANCE VIEW
              </span>
              <div className="flex items-center gap-2">
                <Link
                  to="/admin/teacher-attendance-config"
                  className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] text-[#0A52D4] dark:text-[#B4C5FF] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                >
                  <Icon name="tune" style={{ fontSize: "14px" }} />
                  <span>Set up</span>
                </Link>
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded-none shrink-0">
                  <span className="w-2 h-2 bg-[#15803D] inline-block" aria-hidden="true" />
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                    Updated {updatedLabel}
                  </span>
                </span>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Attendance timeframe"
              className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
            >
              {periodTabs.map((tab) => {
                const selected = mode === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setMode(tab.key)}
                    className={`py-2 text-center rounded-none transition-colors duration-100 ${
                      selected
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    }`}
                  >
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Period selector */}
            <div className="flex items-center gap-2 flex-wrap">
              {mode === "daily" && (
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${inputClass} w-full sm:w-52`}
                />
              )}
              {mode === "month" && (
                <>
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    aria-label="Previous month"
                    className={hairlineBtn}
                  >
                    <Icon name="chevron_left" style={{ fontSize: "20px" }} />
                  </button>
                  <input
                    type="month"
                    value={monthYear}
                    onChange={(e) => setMonthYear(e.target.value)}
                    className={`${inputClass} flex-1 sm:flex-none sm:w-48`}
                  />
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    aria-label="Next month"
                    className={hairlineBtn}
                  >
                    <Icon name="chevron_right" style={{ fontSize: "20px" }} />
                  </button>
                </>
              )}
              {mode === "term" &&
                (allTerms.length === 0 ? (
                  <span className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                    No academic terms set up yet.{" "}
                    <Link
                      to="/admin/academic-years"
                      className="text-[#0A52D4] dark:text-[#B4C5FF] font-semibold hover:underline"
                    >
                      Set up academic years
                    </Link>
                  </span>
                ) : (
                  <select
                    value={termKey || ""}
                    onChange={(e) => setTermKey(e.target.value)}
                    className={`${inputClass} w-full sm:w-72`}
                  >
                    <option value="" disabled>
                      Select a term…
                    </option>
                    {allTerms.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                ))}
            </div>

            {/* Summary panels */}
            {mode === "daily" ? (
              <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#1D1F27]">
                <SummaryCell
                  bar="bg-[#0A52D4]"
                  value={dailyCounts.in}
                  label="Clocked in"
                  sub={`${
                    dailyCounts.all - dailyCounts.leave > 0
                      ? ((dailyCounts.in / (dailyCounts.all - dailyCounts.leave)) * 100).toFixed(1)
                      : "0.0"
                  }% today${dailyCounts.late > 0 ? ` · ${dailyCounts.late} late` : ""}`}
                />
                <SummaryCell
                  bar="bg-[#BA1A1A]"
                  value={String(dailyCounts.absent).padStart(2, "0")}
                  label="Absent"
                  sub="Not clocked in"
                />
                <SummaryCell
                  bar="bg-[#D97706]"
                  value={String(dailyCounts.leave).padStart(2, "0")}
                  label="On leave"
                  sub="Approved"
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#1D1F27]">
                <SummaryCell
                  bar="bg-[#0A52D4]"
                  big={false}
                  value={periodStats.rate !== null ? `${periodStats.rate.toFixed(1)}%` : "—"}
                  label={mode === "month" ? "Month rate" : "Term rate"}
                  sub={`${periodStats.expectedDays} school days`}
                />
                <SummaryCell
                  bar="bg-[#BA1A1A]"
                  big={false}
                  value={periodStats.absences !== null ? periodStats.absences : "—"}
                  label="Absences"
                  sub="Staff-days"
                />
                <SummaryCell
                  bar="bg-[#D97706]"
                  big={false}
                  value={String(periodStats.late).padStart(2, "0")}
                  label="Late in"
                  sub={`${periodStats.onLeaveStaff} on leave`}
                />
              </div>
            )}
          </section>

          {mode === "daily" ? (
            <>
              {/* Department Coverage */}
              {unitCoverage.length > 0 && (
                <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
                  <div className="flex items-end justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                        DEPARTMENT BREAKDOWN
                      </span>
                      <h2
                        style={FONT_HEADLINE}
                        className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                      >
                        Coverage by unit
                      </h2>
                    </div>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                      {date === format(new Date(), "yyyy-MM-dd") ? "Today" : periodLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                    {unitCoverage.map((u) => {
                      const full = u.present === u.total;
                      return (
                        <div
                          key={u.unit}
                          className="p-3 flex items-center justify-between gap-2 min-w-0"
                        >
                          <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                            {u.unit}
                          </span>
                          <span
                            style={FONT_MONO}
                            className={`text-[13px] leading-[18px] font-semibold tabular-nums shrink-0 ${
                              full
                                ? "text-[#15803D]"
                                : "text-[#0A52D4] dark:text-[#B4C5FF]"
                            }`}
                          >
                            {u.present}/{u.total}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Daily Register */}
              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
                <div className="flex items-end justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      DAILY REGISTER
                    </span>
                    <h2
                      style={FONT_HEADLINE}
                      className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      Clocked in &amp; absent
                    </h2>
                  </div>
                  <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                    {dailyCounts.all} total
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Filter register by status"
                  className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                >
                  {statusTabs.map((tab) => {
                    const selected = statusTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setStatusTab(tab.key)}
                        className={`py-2 px-1 text-center rounded-none transition-colors duration-100 ${
                          selected
                            ? "bg-[#0A52D4] text-white"
                            : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                        }`}
                      >
                        <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                          {tab.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {isLoading ? (
                  <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className="py-3 flex items-center gap-3 animate-pulse">
                        <div className="w-10 h-10 bg-[#DBE1FF]/60 shrink-0" />
                        <div className="flex flex-col gap-1.5 flex-1 max-w-[220px]">
                          <div className="h-4 bg-[#E7E7F2] w-3/4" />
                          <div className="h-3 bg-[#EDEDF8] w-full" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : shownDaily.length === 0 ? (
                  <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 text-center text-[14px] text-[#434654] dark:text-[#C3C6D7]">
                    {dailyCounts.all === 0
                      ? "No staff members added yet."
                      : "No staff match this attendance filter for the selected day."}
                  </div>
                ) : (
                  <>
                    <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                      {shownDaily.slice(0, visibleCount).map(({ teacher, key, role, note }) => {
                        const st = ROW_STYLE[key];
                        return (
                          <li key={teacher.id}>
                            <Link
                              to={`/admin/teachers/${teacher.id}`}
                              className="py-3 flex items-center justify-between gap-3 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div
                                  className={`w-10 h-10 flex items-center justify-center rounded-none shrink-0 ${st.tile}`}
                                >
                                  <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold">
                                    {getInitials(teacher.full_name)}
                                  </span>
                                </div>
                                <div className="flex flex-col gap-1 min-w-0 flex-1">
                                  <span
                                    style={FONT_HEADLINE}
                                    className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                                  >
                                    {teacher.full_name}
                                  </span>
                                  <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                                    {role} · {note}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className={`px-2 py-1 rounded-none ${st.badge}`}>
                                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                                    {st.label}
                                  </span>
                                </span>
                                <Icon
                                  name="chevron_right"
                                  style={{ fontSize: "18px" }}
                                  className="text-[#0A52D4] dark:text-[#B4C5FF]"
                                />
                              </div>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    {shownDaily.length > visibleCount && (
                      <button
                        type="button"
                        onClick={() => setVisibleCount((p) => p + PAGE_STEP)}
                        className="w-full py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                      >
                        Show more ({(shownDaily.length - visibleCount).toLocaleString()} remaining)
                      </button>
                    )}
                  </>
                )}
              </section>
            </>
          ) : (
            <>
              {/* Month / Term analytics */}
              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    PERIOD ANALYTICS
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {periodLabel || "Select a period"}
                  </h2>
                </div>
                <AttendanceArchiveStats
                  records={sortedRecords}
                  periodLabel={periodLabel}
                  dateRange={dateRange}
                  calendarData={calendarData}
                />
              </section>

              {/* Chronological records */}
              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
                <div className="flex items-end justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      CLOCK-IN RECORDS
                    </span>
                    <h2
                      style={FONT_HEADLINE}
                      className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      Records (earliest first)
                    </h2>
                  </div>
                  <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                    {sortedRecords.length} total
                  </span>
                </div>

                {isLoading ? (
                  <div className="py-8 text-center text-[14px] text-[#434654]">Loading records…</div>
                ) : sortedRecords.length === 0 ? (
                  <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 text-center text-[14px] text-[#434654] dark:text-[#C3C6D7]">
                    No records for this period.
                  </div>
                ) : (
                  <>
                    <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                      {sortedRecords.slice(0, visibleCount).map((r) => {
                        const late = r.status === "late";
                        const st = late ? ROW_STYLE.late : ROW_STYLE.in;
                        const content = (
                          <>
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="w-10 h-10 bg-[#DBE1FF] text-[#1B2E5F] flex items-center justify-center rounded-none shrink-0">
                                <span className="text-[14px] leading-[18px] font-semibold">
                                  {getInitials(r.teacher_name)}
                                </span>
                              </div>
                              <div className="flex flex-col gap-1 min-w-0 flex-1">
                                <span
                                  style={FONT_HEADLINE}
                                  className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                                >
                                  {r.teacher_name}
                                </span>
                                <span
                                  style={FONT_MONO}
                                  className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate"
                                >
                                  {r.date} · In {r.clock_in_time ? r.clock_in_time.slice(0, 5) : "—"}
                                  {r.clock_out_time ? ` · Out ${r.clock_out_time.slice(0, 5)}` : ""}
                                  {r.verification_method === "admin_approved"
                                    ? " · Admin approved"
                                    : ""}
                                </span>
                              </div>
                            </div>
                            <span className={`px-2 py-1 rounded-none shrink-0 ${st.badge}`}>
                              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                                {late ? "Late" : "On time"}
                              </span>
                            </span>
                          </>
                        );
                        return (
                          <li key={r.id}>
                            {r.teacher_id ? (
                              <Link
                                to={`/admin/teachers/${r.teacher_id}`}
                                className="py-3 flex items-center justify-between gap-3 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
                              >
                                {content}
                              </Link>
                            ) : (
                              <div className="py-3 flex items-center justify-between gap-3">
                                {content}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {sortedRecords.length > visibleCount && (
                      <button
                        type="button"
                        onClick={() => setVisibleCount((p) => p + PAGE_STEP)}
                        className="w-full py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                      >
                        Show more ({(sortedRecords.length - visibleCount).toLocaleString()} remaining)
                      </button>
                    )}
                  </>
                )}
              </section>
            </>
          )}
        </div>

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} allowDesktop />
      </div>
    </PullToRefresh>
  );
}
