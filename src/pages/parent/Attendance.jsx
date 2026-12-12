import { useState, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  isToday,
  parseISO,
  startOfWeek,
  addDays,
} from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useParentContext } from "@/hooks/useParentContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import {
  classifyDate,
  filterExpectedSchoolDayRecords,
  countNonSchoolDays,
  getClosedLabel,
} from "@/lib/schoolCalendar";
import { resolveActiveTerm } from "@/lib/academicTerm";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

function getSchoolInitials(name) {
  const words = (name || "School").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const LOG_BADGE = {
  present: { label: "Present", cls: "bg-[#DCFCE7] text-[#14532D]", monoCls: "text-[#0A52D4] dark:text-[#B4C5FF]" },
  late: { label: "Late", cls: "bg-[#FEF3C7] text-[#78350F]", monoCls: "text-[#78350F] dark:text-[#FCD34D]" },
  excused: { label: "Excused", cls: "bg-[#DBE1FF] text-[#1B2E5F]", monoCls: "text-[#737686] dark:text-[#8D90A0]" },
  absent: { label: "Absent", cls: "bg-[#FFDAD6] text-[#93000A]", monoCls: "text-[#BA1A1A] dark:text-[#FFB4AB]" },
};

const CALENDAR_STYLE = {
  present: "bg-[#DCFCE7] text-[#14532D]",
  absent: "bg-[#FFDAD6] text-[#93000A]",
  late: "bg-[#FEF3C7] text-[#78350F]",
  excused: "bg-[#DBE1FF] text-[#1B2E5F]",
};

const CALENDAR_DOT = {
  present: "bg-[#15803D]",
  absent: "bg-[#BA1A1A]",
  late: "bg-[#D97706]",
  excused: "bg-[#0A52D4]",
};

export default function ParentAttendance() {
  const { user, linkedStudents, schoolId, loading } = useParentContext();
  const { context } = useAuthorization();
  const { calendarData } = useSchoolCalendar(schoolId);
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const [selectedChildId, setSelectedChildId] = useState(null);
  const [period, setPeriod] = useState("week"); // week | month | term
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [notifOpen, setNotifOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    kind: "absence",
    date: format(new Date(), "yyyy-MM-dd"),
    note: "",
  });

  const now = new Date();
  const today = format(now, "yyyy-MM-dd");

  const activeChild = useMemo(() => {
    if (linkedStudents.length === 0) return null;
    if (selectedChildId) {
      const found = linkedStudents.find((s) => s.id === selectedChildId);
      if (found) return found;
    }
    return linkedStudents[0];
  }, [linkedStudents, selectedChildId]);

  const activeChildId = activeChild?.id || null;

  const { data: schools = [] } = useQuery({
    queryKey: ["school-parent-header", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.School.filter({ id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.Class.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.AcademicYear.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: attendance = [], isLoading: attLoading } = useQuery({
    queryKey: ["attendance-parent-detail", activeChildId, schoolId],
    queryFn: () =>
      activeChildId && schoolId
        ? base44.entities.Attendance.filter(
            { student_id: activeChildId, school_id: schoolId },
            undefined,
            500
          ).then(toArray)
        : [],
    enabled: !!activeChildId && !!schoolId,
  });

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );
  const activeTerm = useMemo(
    () => (currentYear ? resolveActiveTerm(currentYear) : null),
    [currentYear]
  );

  const reportMutation = useMutation({
    mutationFn: async () => {
      if (!schoolId || !activeChild) throw new Error("Missing school or student");
      const kindLabel =
        reportForm.kind === "late" ? "Late arrival notice" : "Absence notice";
      await base44.entities.ParentFeedback.create({
        school_id: schoolId,
        parent_email: (user?.email || context?.email || "").toLowerCase().trim(),
        parent_name: context?.display_name || user?.full_name || "Parent",
        student_names: [activeChild.full_name],
        subject: `${kindLabel} — ${activeChild.full_name} (${reportForm.date})`,
        message: reportForm.note.trim(),
        type: "feedback",
        status: "new",
      });
    },
    onSuccess: () => {
      setReportOpen(false);
      setReportForm({ kind: "absence", date: today, note: "" });
      toast.success("Notice sent to the school");
    },
    onError: () => toast.error("Could not send notice. Please try again."),
  });

  const todayInfo = useMemo(() => classifyDate(today, calendarData), [today, calendarData]);
  const isTodayClosed = !todayInfo.isExpectedSchoolDay;

  // Calendar-aware valid attendance (excludes closed events, holidays, overrides, weekends)
  const validAttendance = useMemo(
    () => filterExpectedSchoolDayRecords(attendance, calendarData),
    [attendance, calendarData]
  );

  const total = validAttendance.length;
  const presentCount = validAttendance.filter((a) =>
    ["present", "late", "excused"].includes(a.status)
  ).length;
  const absentCount = validAttendance.filter((a) => a.status === "absent").length;
  const excusedCount = validAttendance.filter((a) => a.status === "excused").length;
  const lateCount = validAttendance.filter((a) => a.status === "late").length;
  const pct = total > 0 ? ((presentCount / total) * 100).toFixed(1) : "0.0";

  // Today status badge for active child
  const todayBadge = useMemo(() => {
    if (isTodayClosed) {
      return { label: "School closed", dot: "bg-[#434654]", cls: "bg-[#E7E7F2] text-[#434654]" };
    }
    const recToday = attendance.find((a) => a.date === today);
    if (recToday?.status === "present") {
      const t = recToday.submitted_at ? format(new Date(recToday.submitted_at), "HH:mm") : null;
      return {
        label: t ? `In · ${t}` : "In today",
        dot: "bg-[#15803D]",
        cls: "bg-[#DCFCE7] text-[#14532D]",
      };
    }
    if (recToday?.status === "late") {
      return { label: "Late today", dot: "bg-[#D97706]", cls: "bg-[#FEF3C7] text-[#78350F]" };
    }
    if (recToday?.status === "excused") {
      return { label: "Excused", dot: "bg-[#0A52D4]", cls: "bg-[#DBE1FF] text-[#1B2E5F]" };
    }
    if (recToday?.status === "absent") {
      return { label: "Absent today", dot: "bg-[#BA1A1A]", cls: "bg-[#FFDAD6] text-[#93000A]" };
    }
    return { label: "Not marked", dot: "bg-[#737686]", cls: "bg-[#E7E7F2] text-[#434654]" };
  }, [isTodayClosed, attendance, today]);

  // Weekly 5-day status bars (Mon–Fri)
  const weekMonday = startOfWeek(now, { weekStartsOn: 1 });
  const weekFriday = addDays(weekMonday, 4);
  const weekRangeLabel = `${format(weekMonday, "dd")}–${format(weekFriday, "dd MMM")}`;

  const weekBars = useMemo(() => {
    const labels = ["M", "T", "W", "T", "F"];
    return labels.map((label, idx) => {
      const d = addDays(weekMonday, idx);
      const dateStr = format(d, "yyyy-MM-dd");
      const dayInfo = classifyDate(dateStr, calendarData);
      const isClosed = !dayInfo.isExpectedSchoolDay;
      const isCurrDay = dateStr === today;
      const rec = isClosed ? null : attendance.find((a) => a.date === dateStr);

      let barHeight = "h-2";
      let barBg = "bg-[#C3C6D7] dark:bg-[#434654]";
      let tip = `${dateStr}: Not marked`;

      if (isClosed) {
        barHeight = "h-2";
        barBg = "bg-[#94A3B8]";
        tip = `${dateStr}: ${getClosedLabel(dayInfo)}`;
      } else if (rec?.status === "present") {
        barHeight = "h-12";
        barBg = isCurrDay ? "bg-[#0A52D4]" : "bg-[#15803D]";
        tip = `${dateStr}: Present`;
      } else if (rec?.status === "late") {
        barHeight = "h-8";
        barBg = "bg-[#D97706]";
        tip = `${dateStr}: Late`;
      } else if (rec?.status === "excused") {
        barHeight = "h-10";
        barBg = "bg-[#4B5C91]";
        tip = `${dateStr}: Excused`;
      } else if (rec?.status === "absent") {
        barHeight = "h-6";
        barBg = "bg-[#BA1A1A]";
        tip = `${dateStr}: Absent`;
      }

      return { dateStr, label, barHeight, barBg, tip, isCurrDay, isFuture: dateStr > today };
    });
  }, [weekMonday, calendarData, today, attendance]);

  // Month grid data
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const monthDays = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startOffset = getDay(monthStart);

  // Term non-school counts (if active term has dates)
  const termNonSchoolCounts = useMemo(() => {
    if (!activeTerm?.start_date || !activeTerm?.end_date) return null;
    return countNonSchoolDays(activeTerm.start_date, activeTerm.end_date, calendarData);
  }, [activeTerm, calendarData]);

  // Filtered daily log list (most recent first, excluding closed days/holidays)
  const logRecords = useMemo(() => {
    const sorted = [...validAttendance].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    if (period === "week") {
      const startStr = format(weekMonday, "yyyy-MM-dd");
      const endStr = format(weekFriday, "yyyy-MM-dd");
      const inWeek = sorted.filter((r) => r.date >= startStr && r.date <= endStr);
      return inWeek.length > 0 ? inWeek : sorted.slice(0, 10);
    }
    if (period === "month") {
      const monthPrefix = format(currentMonth, "yyyy-MM");
      return sorted.filter((r) => (r.date || "").startsWith(monthPrefix));
    }
    if (activeTerm?.start_date && activeTerm?.end_date) {
      const inTerm = sorted.filter(
        (r) => r.date >= activeTerm.start_date && r.date <= activeTerm.end_date
      );
      return inTerm.length > 0 ? inTerm : sorted;
    }
    return sorted;
  }, [validAttendance, period, weekMonday, weekFriday, currentMonth, activeTerm]);

  const handleRefresh = () =>
    qc.invalidateQueries({ queryKey: ["attendance-parent-detail", activeChildId] });

  if (loading) return <PageSkeleton variant="band" rows={5} label="Loading attendance" />;

  const schoolName = schools[0]?.name || context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const headerDate = format(now, "EEEE, d MMM");
  const getClassName = (classId) => classes.find((c) => c.id === classId)?.name || "—";
  const activeChildClassName = activeChild ? getClassName(activeChild.class_id) : "—";

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Guardian Header */}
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
                  Guardian Portal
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
                    aria-label="Search school updates"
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
                {headerDate} · {linkedStudents.length}{" "}
                {linkedStudents.length === 1 ? "child" : "children"} enrolled
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Child attendance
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

        {linkedStudents.length === 0 ? (
          <div className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 py-10 text-center">
            <p className="text-[15px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
              No children linked
            </p>
            <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              Ask the school admin to link your account to your child&apos;s record.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
            {/* Section 1: Child Switcher & Attendance Summary */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  MY CHILDREN ({linkedStudents.length})
                </span>
                <span
                  role="status"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-none shrink-0 ${todayBadge.cls}`}
                >
                  <span className={`w-2 h-2 inline-block ${todayBadge.dot}`} aria-hidden="true" />
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                    {todayBadge.label}
                  </span>
                </span>
              </div>

              {/* Child Switcher */}
              <div
                role="tablist"
                aria-label="Select child"
                className={`grid border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] ${
                  linkedStudents.length === 1 ? "grid-cols-1" : "grid-cols-2"
                }`}
              >
                {linkedStudents.map((child) => {
                  const selected = activeChild?.id === child.id;
                  const clsName = getClassName(child.class_id);
                  return (
                    <button
                      key={child.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedChildId(child.id)}
                      className={`py-2 px-3 text-left rounded-none transition-colors duration-100 truncate ${
                        selected
                          ? "bg-[#0A52D4] text-white"
                          : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                      }`}
                    >
                      <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold block truncate">
                        {child.full_name} · {clsName}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 3-Column Sharp Hairline Metrics Strip */}
              <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#0A52D4]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF]"
                  >
                    {total > 0 ? `${pct}%` : "—"}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Present
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {presentCount} of {total} days
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {String(absentCount).padStart(2, "0")}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Absent
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      {excusedCount > 0 ? `${excusedCount} excused` : "Recorded"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className={`w-6 h-1 ${lateCount > 0 ? "bg-[#D97706]" : "bg-[#15803D]"}`} />
                  <span
                    style={FONT_HEADLINE}
                    className={`text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums ${
                      lateCount > 0 ? "text-[#D97706]" : "text-[#15803D]"
                    }`}
                  >
                    {String(lateCount).padStart(2, "0")}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Late
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      {lateCount === 0 ? "On time" : "Late arrivals"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Primary CTA Button */}
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
              >
                <Icon name="event_busy" style={{ fontSize: "18px" }} />
                <span>Report absence or late arrival</span>
              </button>
            </section>

            {/* Section 2: Period Filter & Attendance Trend */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    ATTENDANCE TREND
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {period === "week"
                      ? "This week"
                      : period === "month"
                        ? format(currentMonth, "MMMM yyyy")
                        : activeTerm?.label || "Current term"}
                  </h2>
                </div>
                <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                  {period === "week"
                    ? weekRangeLabel
                    : period === "month"
                      ? `${logRecords.length} marked`
                      : currentYear?.name || ""}
                </span>
              </div>

              {/* 3-Tab Period Switcher */}
              <div
                className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                role="tablist"
                aria-label="Attendance period"
              >
                {[
                  { key: "week", label: "Week" },
                  { key: "month", label: "Month" },
                  { key: "term", label: "Term" },
                ].map((tab) => {
                  const selected = period === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setPeriod(tab.key)}
                      className={`py-2 text-center rounded-none transition-colors duration-100 ${
                        selected
                          ? "bg-[#0A52D4] text-white"
                          : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                      }`}
                    >
                      <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {period === "week" && (
                <div
                  className="grid grid-cols-5 gap-3 items-end pt-2"
                  aria-label="Weekly attendance Monday through Friday"
                >
                  {weekBars.map((bar) => (
                    <div
                      key={bar.dateStr}
                      title={bar.tip}
                      className="flex flex-col items-center gap-1"
                    >
                      <div className="w-full h-14 flex items-end justify-center">
                        <div className={`w-6 ${bar.barHeight} ${bar.barBg} rounded-none`} />
                      </div>
                      <span
                        className={cn(
                          bar.isCurrDay
                            ? "text-[11px] leading-[14px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]"
                            : bar.isFuture
                              ? "text-[12px] leading-[16px] text-[#737686]"
                              : "text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]"
                        )}
                      >
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {period === "month" && (
                <div className="flex flex-col gap-3 pt-1">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1))
                      }
                      aria-label="Previous month"
                      className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] inline-flex items-center justify-center rounded-none hover:bg-[#F3F3FE]"
                    >
                      <Icon name="chevron_left" style={{ fontSize: "18px" }} />
                    </button>
                    <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      {format(currentMonth, "MMMM yyyy")}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1))
                      }
                      aria-label="Next month"
                      className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] inline-flex items-center justify-center rounded-none hover:bg-[#F3F3FE]"
                    >
                      <Icon name="chevron_right" style={{ fontSize: "18px" }} />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                      <div
                        key={i}
                        className="text-center text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7] py-1"
                      >
                        {d}
                      </div>
                    ))}
                    {Array(startOffset)
                      .fill(null)
                      .map((_, i) => (
                        <div key={`e-${i}`} />
                      ))}
                    {monthDays.map((day) => {
                      const dateStr = format(day, "yyyy-MM-dd");
                      const dayInfo = classifyDate(dateStr, calendarData);
                      const isClosed = !dayInfo.isExpectedSchoolDay;
                      const rec = isClosed ? null : attendance.find((a) => a.date === dateStr);
                      const st = rec?.status;
                      return (
                        <div
                          key={dateStr}
                          title={
                            isClosed
                              ? getClosedLabel(dayInfo)
                              : st
                                ? `${dateStr}: ${st}`
                                : dateStr
                          }
                          className={cn(
                            "aspect-square flex flex-col items-center justify-center rounded-none border border-transparent",
                            isToday(day) && "border-[#0A52D4] dark:border-[#B4C5FF]",
                            isClosed
                              ? "bg-[#E7E7F2]/70 dark:bg-[#282A32] text-[#737686]"
                              : st
                                ? CALENDAR_STYLE[st]
                                : "bg-[#F3F3FE]/50 dark:bg-[#191B23]"
                          )}
                        >
                          <span className="text-[11px] font-semibold tabular-nums">
                            {format(day, "d")}
                          </span>
                          {isClosed && dayInfo.status !== "weekend" ? (
                            <span className="w-1.5 h-1.5 bg-[#737686] mt-0.5" />
                          ) : st ? (
                            <span className={`w-1.5 h-1.5 mt-0.5 ${CALENDAR_DOT[st]}`} />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                    {Object.entries(CALENDAR_DOT).map(([k, dot]) => (
                      <div key={k} className="flex items-center gap-1">
                        <span className={`w-2 h-2 inline-block ${dot}`} />
                        <span className="capitalize">{k}</span>
                      </div>
                    ))}
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 inline-block bg-[#737686]" />
                      <span>Closed / Holiday</span>
                    </div>
                  </div>
                </div>
              )}

              {period === "term" && (
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#434654] dark:text-[#C3C6D7]">Recorded school days</span>
                    <span style={FONT_MONO} className="font-semibold tabular-nums">
                      {logRecords.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#434654] dark:text-[#C3C6D7]">Present / Late / Excused</span>
                    <span style={FONT_MONO} className="font-semibold tabular-nums text-[#15803D]">
                      {
                        logRecords.filter((r) =>
                          ["present", "late", "excused"].includes(r.status)
                        ).length
                      }
                    </span>
                  </div>
                  {termNonSchoolCounts && termNonSchoolCounts.totalNonSchoolDays > 0 && (
                    <div className="flex items-center justify-between text-[12px] pt-1 border-t border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7]">
                      <span>Closed &amp; holiday days excluded</span>
                      <span style={FONT_MONO} className="font-semibold tabular-nums">
                        {termNonSchoolCounts.publicHolidays +
                          termNonSchoolCounts.schoolHolidays +
                          termNonSchoolCounts.schoolBreaks +
                          termNonSchoolCounts.schoolClosures}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Section 3: Daily Check-In Log */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    DAILY LOG
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {period === "month"
                      ? `${format(currentMonth, "MMMM")} check-in history`
                      : "Check-in history"}
                  </h2>
                </div>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  {activeTerm?.label || currentYear?.name || ""}
                </span>
              </div>

              {attLoading ? (
                <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="py-3 flex items-center gap-4 animate-pulse">
                      <div className="w-12 h-4 bg-[#E7E7F2]" />
                      <div className="flex-1 h-8 bg-[#EDEDF8]" />
                    </div>
                  ))}
                </div>
              ) : logRecords.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No attendance records for this period yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {logRecords.slice(0, 20).map((rec) => {
                    const badge = LOG_BADGE[rec.status] || LOG_BADGE.absent;
                    const timeStr = rec.submitted_at
                      ? format(new Date(rec.submitted_at), "HH:mm")
                      : "--:--";
                    let dateTitle = rec.date || "—";
                    try {
                      dateTitle = format(parseISO(rec.date), "EEE, dd MMM");
                    } catch {
                      // keep raw
                    }
                    return (
                      <li
                        key={rec.id || `${rec.date}-${rec.status}`}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <span
                            style={FONT_MONO}
                            className={`text-[13px] leading-[18px] font-semibold tabular-nums shrink-0 w-12 ${badge.monoCls}`}
                          >
                            {timeStr}
                          </span>
                          <div className="pl-4 border-l border-[#C3C6D7] dark:border-[#434654] flex flex-col gap-0.5 min-w-0">
                            <span
                              style={FONT_HEADLINE}
                              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                            >
                              {dateTitle}
                            </span>
                            <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                              Homeroom {activeChildClassName}
                              {rec.marked_by ? ` · ${rec.marked_by}` : ""}
                            </span>
                          </div>
                        </div>
                        <span className={`px-2 py-1 rounded-none shrink-0 ${badge.cls}`}>
                          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                            {badge.label}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* Report Absence / Late Arrival Modal */}
        <Dialog open={reportOpen} onOpenChange={setReportOpen}>
          <DialogContent className="sm:max-w-md rounded-none">
            <DialogHeader>
              <DialogTitle>Report absence or late arrival</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]">
                {[
                  { key: "absence", label: "Absence" },
                  { key: "late", label: "Late arrival" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setReportForm((f) => ({ ...f, kind: opt.key }))}
                    className={`py-2 text-[13px] font-semibold rounded-none transition-colors ${
                      reportForm.kind === opt.key
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <Label>Date</Label>
                <Input
                  type="date"
                  value={reportForm.date}
                  onChange={(e) => setReportForm((f) => ({ ...f, date: e.target.value }))}
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>

              <div>
                <Label>Reason / Note for {activeChild?.full_name || "child"}</Label>
                <Textarea
                  value={reportForm.note}
                  onChange={(e) => setReportForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="e.g. Medical appointment, family travel, or traffic delay..."
                  rows={3}
                  className="mt-1.5 rounded-none resize-none"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReportOpen(false)} className="rounded-none">
                Cancel
              </Button>
              <Button
                onClick={() => reportMutation.mutate()}
                loading={reportMutation.isPending}
                disabled={!reportForm.note.trim() || !reportForm.date}
                className="rounded-none"
              >
                {reportMutation.isPending ? "Sending..." : "Send notice"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}