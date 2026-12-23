import { useState, useMemo, useRef, useEffect } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format, parseISO, startOfWeek, subDays } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate, filterExpectedSchoolDayRecords, getClosedLabel } from "@/lib/schoolCalendar";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { hasPermission, SCHOOL_ROLE_LABELS } from "@/lib/authorization/model";
import { useNotifications } from "@/hooks/useNotifications";
import { filterValidFeeRecords, toArray } from "@/lib/feeUtils";
import PageSkeleton from "@/components/shared/PageSkeleton";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import SchoolLogoMark from "@/components/shared/SchoolLogoMark";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const EVENT_CATEGORY_LABELS = {
  pta_meeting: "MEETING",
  exam: "EXAM",
  school_event: "EVENT",
  holiday: "HOLIDAY",
  school_holiday: "HOLIDAY",
  mid_term_break: "BREAK",
  emergency_closure: "ALERT",
  other: "SCHEDULE",
};

function getSchoolInitials(name) {
  const words = (name || "School")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function padTwo(n) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function hasAssignedTeacher(cls) {
  return Boolean(cls?.teacher_id || (Array.isArray(cls?.teacher_ids) && cls.teacher_ids.length > 0));
}

export default function AdminDashboard() {
  const { school, currentYear, currentTermValue, loading: schoolLoading } = useSchoolContext();
  const { subscription } = useSubscription(school?.id);
  const { context } = useAuthorization();
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const quickAddRef = useRef(null);

  useEffect(() => {
    if (!quickAddOpen) return;
    const onPointerDown = (e) => {
      if (quickAddRef.current && !quickAddRef.current.contains(e.target)) {
        setQuickAddOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setQuickAddOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [quickAddOpen]);

  const quickActions = useMemo(() => {
    const items = [
      {
        label: "Enroll Student",
        sub: "Add a new student record",
        icon: "person_add",
        to: "/admin/students/enroll",
        perm: "can_manage_students",
      },
      {
        label: "Record Fee Payment",
        sub: "Log payment or verify proofs",
        icon: "payments",
        to: "/admin/fee-records",
        perm: "can_manage_fees",
      },
      {
        label: "Post a Notice",
        sub: "Broadcast to staff & parents",
        icon: "campaign",
        to: "/admin/notices",
      },
      {
        label: "Teacher Invite",
        sub: "Generate invite link or code",
        icon: "vpn_key",
        to: "/admin/invite-codes",
        perm: "can_manage_teachers",
      },
    ];
    return items.filter((item) => !item.perm || hasPermission(context, item.perm));
  }, [context]);
  // The royal blue band runs behind the phone's status bar.
  useStatusBarTint("#0A52D4");

  const now = new Date();
  const today = format(now, "yyyy-MM-dd");
  const fourteenDaysAgo = format(subDays(now, 14), "yyyy-MM-dd");

  // Active student count
  const { data: activeStudentCount = 0 } = useQuery({
    queryKey: ["students-active-count", school?.id],
    queryFn: () =>
      base44.entities.Student.count({
        school_id: school.id,
        status: { $nin: ["inactive", "transferred", "graduated"] },
        is_archived: { $ne: true },
      }),
    enabled: !!school,
  });

  // Staff list
  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    // Full records so this shared cache entry is complete for every page that
    // reads ["teachers", schoolId] — one request serves the whole admin area.
    queryFn: () =>
      base44.entities.Teacher.filter({ school_id: school.id }).then((r) =>
        (Array.isArray(r) ? r : r?.items || []).filter((t) => !t.is_archived)
      ),
    enabled: !!school,
  });

  // Classes
  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      base44.entities.Class.filter({ school_id: school.id }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!school,
  });

  // Student attendance (last 14 days for current + previous week comparison & M-F bars)
  const { data: attendance = [] } = useQuery({
    queryKey: ["attendance-14d", school?.id, fourteenDaysAgo],
    queryFn: () =>
      base44.entities.Attendance.filter(
        { school_id: school.id, date: { $gte: fourteenDaysAgo } },
        { limit: 5000, fields: ["date", "status", "student_id", "class_id"] }
      ).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!school,
  });

  // Staff live attendance today
  const { data: teacherAttendance = [], dataUpdatedAt: staffUpdatedAt } = useQuery({
    queryKey: ["teacher-attendance-today", school?.id, today],
    queryFn: () =>
      base44.entities.TeacherAttendance.filter(
        { school_id: school.id, date: today },
        { limit: 500, fields: ["date", "teacher_id", "teacher_name", "status", "clock_in_time"] }
      ).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!school,
  });

  // Pending manual clock-in approvals
  const { data: pendingClockIns = [] } = useQuery({
    queryKey: ["clock-in-approvals-pending", school?.id],
    queryFn: () =>
      base44.entities.ClockInApproval.filter(
        { school_id: school.id, status: "pending" },
        { limit: 50, sort: "-created_date" }
      ).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!school,
  });

  // Fee records for deadline / overdue priority alerts (scoped to active session & term)
  const { data: schoolFees = [], isFetched: schoolFeesFetched } = useQuery({
    queryKey: ["fees", school?.id],
    queryFn: () =>
      base44.entities.Fee.filter({ school_id: school.id }, undefined, 1000).then(toArray),
    enabled: !!school,
  });

  const { data: rawFeeRecords = [] } = useQuery({
    queryKey: ["fee-records-dashboard", school?.id, currentYear?.id, currentTermValue],
    queryFn: () =>
      base44.entities.FeeRecord.filter(
        {
          school_id: school.id,
          ...(currentYear?.id ? { academic_year_id: currentYear.id } : {}),
          ...(currentTermValue ? { term: currentTermValue } : {}),
        },
        { limit: 2000, fields: ["fee_id", "amount_due", "amount_paid", "status", "flagged", "fee_name", "due_date", "academic_year_id", "term"] }
      ).then(toArray),
    enabled: !!school,
  });

  const feeRecords = useMemo(
    () => (schoolFeesFetched ? filterValidFeeRecords(rawFeeRecords, schoolFees) : rawFeeRecords),
    [rawFeeRecords, schoolFees, schoolFeesFetched]
  );

  // Upcoming / today's school calendar events
  const { data: calendarEvents = [] } = useQuery({
    queryKey: ["calendar-events-upcoming", school?.id, today],
    queryFn: () =>
      base44.entities.CalendarEvent.filter({
        school_id: school.id,
        date: { $gte: today },
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!school,
  });

  // School notices
  const { data: notices = [] } = useQuery({
    queryKey: ["notices-dashboard", school?.id],
    queryFn: () =>
      base44.entities.Notice.filter({ school_id: school.id }, "-created_date").then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!school,
  });

  // ── Header identity & greeting ─────────────────────────────────────────────
  const schoolName = school?.name || context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const hour = now.getHours();
  const greeting =
    hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const adminName = (context?.display_name || "").trim() || SCHOOL_ROLE_LABELS[context?.role] || "Administrator";
  const headerDateStr = format(now, "EEEE, d MMMM");

  // ── Section 1: Staff on campus metrics ─────────────────────────────────────
  const activeTeachers = useMemo(() => teachers.filter((t) => t.status !== "inactive"), [teachers]);
  const onLeaveCount = useMemo(() => teachers.filter((t) => t.status === "inactive").length, [teachers]);
  const totalStaff = teachers.length;

  const { calendarData } = useSchoolCalendar();
  const todayClassification = useMemo(
    () => classifyDate(today, calendarData),
    [today, calendarData]
  );
  const isTodayClosed = !todayClassification.isExpectedSchoolDay;

  const clockedInTeacherIds = useMemo(() => {
    const ids = new Set();
    teacherAttendance.forEach((a) => {
      if (a.date === today && a.teacher_id) ids.add(a.teacher_id);
    });
    return ids;
  }, [teacherAttendance, today]);

  const presentStaffCount = useMemo(
    () => activeTeachers.filter((t) => clockedInTeacherIds.has(t.id)).length,
    [activeTeachers, clockedInTeacherIds]
  );
  const absentStaffCount = isTodayClosed
    ? 0
    : Math.max(0, activeTeachers.length - presentStaffCount);
  const absentStaffPct =
    !isTodayClosed && activeTeachers.length > 0
      ? ((absentStaffCount / activeTeachers.length) * 100).toFixed(1)
      : "0.0";

  const latestClockIn = useMemo(() => {
    const todays = teacherAttendance.filter((a) => a.date === today && a.clock_in_time);
    if (todays.length === 0) return null;
    return [...todays].sort((a, b) => (b.clock_in_time || "").localeCompare(a.clock_in_time || ""))[0];
  }, [teacherAttendance, today]);

  const updatedTimeStr = useMemo(() => {
    if (latestClockIn?.clock_in_time) return latestClockIn.clock_in_time.slice(0, 5);
    return format(staffUpdatedAt ? new Date(staffUpdatedAt) : now, "HH:mm");
  }, [latestClockIn, staffUpdatedAt]);

  // ── Section 2: Student attendance & class coverage ─────────────────────────
  const validAttendance = useMemo(
    () => filterExpectedSchoolDayRecords(attendance, calendarData),
    [attendance, calendarData]
  );
  const todayAttendance = useMemo(
    () => (isTodayClosed ? [] : validAttendance.filter((a) => a.date === today)),
    [validAttendance, today, isTodayClosed]
  );
  const presentStudentsToday = useMemo(
    () => todayAttendance.filter((a) => a.status === "present" || a.status === "late").length,
    [todayAttendance]
  );

  // Monday-Friday of the current week
  const weekMonday = startOfWeek(now, { weekStartsOn: 1 });
  const prevWeekMonday = subDays(weekMonday, 7);
  const weekMondayStr = format(weekMonday, "yyyy-MM-dd");
  const weekFridayStr = format(addDays(weekMonday, 4), "yyyy-MM-dd");
  const prevWeekMondayStr = format(prevWeekMonday, "yyyy-MM-dd");
  const prevWeekFridayStr = format(addDays(prevWeekMonday, 4), "yyyy-MM-dd");

  const weekdayBars = useMemo(() => {
    const labels = ["M", "T", "W", "T", "F"];
    const todayDow = now.getDay(); // 0=Sun, 1=Mon..5=Fri, 6=Sat
    const highlightIndex = todayDow >= 1 && todayDow <= 5 ? todayDow - 1 : 4;

    return labels.map((label, idx) => {
      const dayDate = addDays(weekMonday, idx);
      const dateKey = format(dayDate, "yyyy-MM-dd");
      const dayInfo = classifyDate(dateKey, calendarData);
      const isClosed = !dayInfo.isExpectedSchoolDay;
      const rows = isClosed ? [] : validAttendance.filter((a) => a.date === dateKey);
      const present = rows.filter((a) => a.status === "present" || a.status === "late").length;
      const rate = rows.length > 0 ? (present / rows.length) * 100 : null;
      const heightPx = rate !== null ? Math.max(10, Math.round((rate / 100) * 56)) : 4;
      return {
        key: dateKey,
        label,
        rate,
        heightPx,
        isClosed,
        closedLabel: isClosed ? getClosedLabel(dayInfo) : "",
        isHighlighted: idx === highlightIndex,
      };
    });
  }, [validAttendance, weekMonday, calendarData]);

  const { headlineRateStr, weeklyDeltaStr } = useMemo(() => {
    const thisWeekRows = validAttendance.filter((a) => a.date >= weekMondayStr && a.date <= weekFridayStr);
    const prevWeekRows = validAttendance.filter((a) => a.date >= prevWeekMondayStr && a.date <= prevWeekFridayStr);

    const calcRate = (rows) => {
      if (!rows.length) return null;
      const p = rows.filter((a) => a.status === "present" || a.status === "late").length;
      return (p / rows.length) * 100;
    };

    const todayRate = calcRate(todayAttendance);
    const thisWeekRate = calcRate(thisWeekRows);
    const prevWeekRate = calcRate(prevWeekRows);
    const displayRate = todayRate ?? thisWeekRate;

    let deltaText = "This week";
    if (isTodayClosed) {
      deltaText = getClosedLabel(todayClassification);
    } else if (thisWeekRate !== null && prevWeekRate !== null) {
      const diff = thisWeekRate - prevWeekRate;
      deltaText = `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}% this week`;
    } else if (todayAttendance.length > 0) {
      deltaText = `${todayAttendance.length.toLocaleString()} marked today`;
    } else {
      deltaText = "No marks today";
    }

    return {
      headlineRateStr: displayRate !== null ? `${displayRate.toFixed(1)}%` : isTodayClosed ? "Closed" : "0.0%",
      weeklyDeltaStr: deltaText,
    };
  }, [validAttendance, todayAttendance, weekMondayStr, weekFridayStr, prevWeekMondayStr, prevWeekFridayStr, isTodayClosed, todayClassification]);

  const coveredClassesCount = useMemo(() => classes.filter(hasAssignedTeacher).length, [classes]);
  const unassignedClassesCount = Math.max(0, classes.length - coveredClassesCount);
  const submittedClassIdsToday = useMemo(
    () => new Set(todayAttendance.map((a) => a.class_id).filter(Boolean)),
    [todayAttendance]
  );
  const pendingAttendanceClasses = useMemo(
    () =>
      isTodayClosed
        ? 0
        : classes.filter((c) => hasAssignedTeacher(c) && !submittedClassIdsToday.has(c.id)).length,
    [classes, submittedClassIdsToday, isTodayClosed]
  );

  // ── Section 3: Today's priorities & urgent daily notices ───────────────────
  const pendingPhotosCount = useMemo(
    () => teachers.filter((t) => t.photo_status === "pending_approval" || Boolean(t.pending_photo_url)).length,
    [teachers]
  );
  const overdueFeesCount = useMemo(
    () => feeRecords.filter((r) => r.status === "overdue" || r.flagged).length,
    [feeRecords]
  );

  const priorities = useMemo(() => {
    const list = [];

    // 1. Today's & upcoming calendar events
    const sortedEvents = [...calendarEvents].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    sortedEvents.slice(0, 2).forEach((ev) => {
      let timeTag = "TODAY";
      if (ev.date && ev.date !== today) {
        try {
          timeTag = format(parseISO(ev.date), "dd MMM");
        } catch {
          timeTag = ev.date.slice(5);
        }
      }
      list.push({
        id: `ev-${ev.id}`,
        time: timeTag,
        category: EVENT_CATEGORY_LABELS[ev.type] || "SCHEDULE",
        title: ev.title,
        subtitle:
          ev.description ||
          (ev.date === today ? "School calendar — today" : "Upcoming school calendar item"),
        to: "/admin/calendar",
      });
    });

    // 2. Operational priorities requiring admin attention
    if (pendingClockIns.length > 0) {
      const latestReq = pendingClockIns[0];
      list.push({
        id: "op-clockin",
        time: (latestReq?.requested_time || "").slice(0, 5) || "NOW",
        category: "APPROVAL",
        title:
          pendingClockIns.length === 1
            ? "Clock-in verification"
            : `${pendingClockIns.length} clock-in verifications`,
        subtitle: latestReq?.teacher_name
          ? `${latestReq.teacher_name} awaiting review`
          : "Staff attendance review",
        to: "/admin/teacher-attendance",
      });
    }

    if (overdueFeesCount > 0) {
      list.push({
        id: "op-fees",
        time: "DUE",
        category: "DEADLINE",
        title: "Fee report & overdue follow-up",
        subtitle: `${overdueFeesCount} overdue or flagged record${overdueFeesCount === 1 ? "" : "s"}`,
        to: "/admin/fee-records",
      });
    }

    if (pendingAttendanceClasses > 0) {
      list.push({
        id: "op-att",
        time: "TODAY",
        category: "REGISTER",
        title: "Class registers pending",
        subtitle: `${pendingAttendanceClasses} assigned class${pendingAttendanceClasses === 1 ? "" : "es"} unmarked today`,
        to: "/admin/attendance",
      });
    }

    if (pendingPhotosCount > 0) {
      list.push({
        id: "op-photos",
        time: "REVIEW",
        category: "STAFF",
        title: "Staff reference photos",
        subtitle: `${pendingPhotosCount} photo submission${pendingPhotosCount === 1 ? "" : "s"} awaiting approval`,
        to: "/admin/teachers",
      });
    }

    if (unassignedClassesCount > 0) {
      list.push({
        id: "op-classes",
        time: "SETUP",
        category: "COVERAGE",
        title: "Assign class teachers",
        subtitle: `${unassignedClassesCount} class${unassignedClassesCount === 1 ? "" : "es"} without an assigned teacher`,
        to: "/admin/classes",
      });
    }

    if (list.length === 0) {
      list.push({
        id: "all-clear",
        time: format(now, "HH:mm"),
        category: "STATUS",
        title: "All daily priorities clear",
        subtitle: "No pending approvals, registers, or calendar deadlines",
        to: "/admin/calendar",
      });
    }

    return list.slice(0, 3);
  }, [
    calendarEvents,
    today,
    pendingClockIns,
    overdueFeesCount,
    pendingAttendanceClasses,
    pendingPhotosCount,
    unassignedClassesCount,
  ]);

  const dailyNotices = useMemo(() => {
    const items = [];

    notices.slice(0, 2).forEach((n, idx) => {
      const isWarning = n.priority === "high" || (idx === 0 && n.priority !== "low");
      items.push({
        id: `notice-${n.id}`,
        tone: isWarning ? "warning" : "secondary",
        icon: isWarning ? "schedule" : "assignment_ind",
        title: n.title,
        subtitle: n.content || "School announcement",
        to: "/admin/notices",
      });
    });

    if (items.length < 2 && latestClockIn) {
      const matchedTeacher = teachers.find((t) => t.id === latestClockIn.teacher_id);
      const tName = latestClockIn.teacher_name || matchedTeacher?.full_name || "Staff member";
      items.push({
        id: "live-checkin",
        tone: "secondary",
        icon: "assignment_ind",
        title: `${tName} checked in`,
        subtitle: `Recorded at ${latestClockIn.clock_in_time.slice(0, 5)} · ${
          latestClockIn.status === "late" ? "Late arrival" : "On time"
        }`,
        to: "/admin/teacher-attendance",
      });
    }

    if (items.length < 2) {
      items.push({
        id: "staff-summary",
        tone: items.length === 0 ? "warning" : "secondary",
        icon: items.length === 0 ? "schedule" : "assignment_ind",
        title:
          items.length === 0
            ? `${presentStaffCount} of ${activeTeachers.length} active staff checked in`
            : "School notices & announcements",
        subtitle:
          items.length === 0
            ? "Review live staff clock-in times and attendance register"
            : "Publish updates to teachers and parents",
        to: items.length === 0 ? "/admin/teacher-attendance" : "/admin/notices",
      });
    }

    return items.slice(0, 2);
  }, [notices, latestClockIn, teachers, presentStaffCount, activeTeachers.length]);

  const hasAlertDot =
    totalUnread > 0 || pendingClockIns.length > 0 || pendingPhotosCount > 0 || overdueFeesCount > 0;

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["students-active-count", school?.id] }),
      qc.invalidateQueries({ queryKey: ["teachers", school?.id] }),
      qc.invalidateQueries({ queryKey: ["classes", school?.id] }),
      qc.invalidateQueries({ queryKey: ["attendance-14d", school?.id] }),
      qc.invalidateQueries({ queryKey: ["teacher-attendance-today", school?.id] }),
      qc.invalidateQueries({ queryKey: ["clock-in-approvals-pending", school?.id] }),
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard", school?.id] }),
      qc.invalidateQueries({ queryKey: ["calendar-events-upcoming", school?.id] }),
      qc.invalidateQueries({ queryKey: ["notices-dashboard", school?.id] }),
    ]);

  if (schoolLoading) return <PageSkeleton variant="band" rows={5} label="Loading dashboard" />;

  const studentsTotalDenominator =
    todayAttendance.length > 0 ? todayAttendance.length : activeStudentCount;
  const classCoverageNote =
    unassignedClassesCount > 0
      ? `${unassignedClassesCount} unassigned`
      : classes.length > 0
        ? `${submittedClassIdsToday.size} marked today`
        : "No classes yet";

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
              <SchoolLogoMark
                schoolId={school?.id || context?.school_id}
                logoUrl={school?.logo_url}
                schoolName={schoolName}
                sizeClass="w-9 h-9"
                fallbackClassName="bg-white text-[#0A52D4]"
                textClassName="text-[14px] leading-[18px] tracking-tight font-semibold"
              />
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                  {schoolName}
                </span>
                <span className="text-[14px] leading-[20px] font-semibold text-white truncate">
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
              <span className="text-[12px] leading-[16px] text-white">{headerDateStr}</span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                {greeting}, {adminName}
              </h1>
            </div>

            <div ref={quickAddRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setQuickAddOpen((v) => !v)}
                aria-label="Quick add"
                aria-expanded={quickAddOpen}
                aria-haspopup="menu"
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                <Icon name={quickAddOpen ? "close" : "add"} style={{ fontSize: "22px" }} />
              </button>

              {quickAddOpen && (
                <div
                  role="menu"
                  aria-label="Quick actions"
                  className="absolute right-0 mt-2 w-64 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#ECEEF6] shadow-lg z-50 rounded-none"
                >
                  <div className="px-3.5 py-2 border-b border-[#E3E6F0] dark:border-[#2E313E] bg-[#F4F7FC] dark:bg-[#191B23]">
                    <span
                      style={FONT_MONO}
                      className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5B5F70] dark:text-[#A3A8BD]"
                    >
                      Quick Add
                    </span>
                  </div>
                  <div className="divide-y divide-[#E3E6F0] dark:divide-[#2E313E]">
                    {quickActions.map((act) => (
                      <Link
                        key={act.to}
                        to={act.to}
                        role="menuitem"
                        onClick={() => setQuickAddOpen(false)}
                        className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#EEF3FF] dark:hover:bg-[#0A52D4]/20 transition-colors"
                      >
                        <div className="w-8 h-8 bg-[#EEF3FF] dark:bg-[#0A52D4]/20 text-[#0A52D4] dark:text-[#7AA7FF] flex items-center justify-center shrink-0">
                          <Icon name={act.icon} style={{ fontSize: "18px" }} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold leading-tight text-[#191B23] dark:text-white">
                            {act.label}
                          </p>
                          <p className="text-[11px] text-[#5B5F70] dark:text-[#A3A8BD] truncate mt-0.5">
                            {act.sub}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main dashboard sections */}
        <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-4">
            {/* Section 1: Staff On Campus */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-3">
                <div className="flex items-end justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      LIVE ATTENDANCE
                    </span>
                    <h2
                      style={FONT_HEADLINE}
                      className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      Staff on campus
                    </h2>
                  </div>

                  <span
                    role="status"
                    className="inline-flex items-center gap-1 px-2 py-1 bg-[#DCFCE7] text-[#14532D] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none shrink-0"
                  >
                    <span className="w-2 h-2 bg-[#15803D] inline-block" aria-hidden="true" />
                    <span className="tabular-nums">Updated {updatedTimeStr}</span>
                  </span>
                </div>

                {/* 3-Column Sharp Hairline Metric Strip */}
                <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
                  <div className="p-3 flex flex-col gap-2">
                    <div className="w-6 h-1 bg-[#0A52D4]" />
                    <span
                      style={FONT_HEADLINE}
                      className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      {presentStaffCount > 0 && presentStaffCount < 10
                        ? padTwo(presentStaffCount)
                        : presentStaffCount}
                    </span>
                    <div className="flex flex-col">
                      <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                        Present
                      </span>
                      <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                        of {totalStaff} staff
                      </span>
                    </div>
                  </div>

                  <div className="p-3 flex flex-col gap-2">
                    <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                    <span
                      style={FONT_HEADLINE}
                      className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      {isTodayClosed ? "—" : padTwo(absentStaffCount)}
                    </span>
                    <div className="flex flex-col">
                      <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                        {isTodayClosed ? "Closed" : "Absent"}
                      </span>
                      <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                        {isTodayClosed ? (todayClassification.label || "School closed") : `${absentStaffPct}% today`}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 flex flex-col gap-2">
                    <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                    <span
                      style={FONT_HEADLINE}
                      className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      {padTwo(onLeaveCount)}
                    </span>
                    <div className="flex flex-col">
                      <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                        On leave
                      </span>
                      <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                        Approved
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <Link
                to="/admin/teacher-attendance"
                className="flex items-center justify-between pt-1 text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] transition-colors duration-100 ease-out"
              >
                <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold">
                  View attendance register
                </span>
                <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
              </Link>
            </section>

            {/* Section 2: Student Attendance & Class Coverage */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    STUDENTS &amp; COVERAGE
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Attendance &amp; classes
                  </h2>
                </div>
                <div className="flex flex-col items-end">
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF]"
                  >
                    {headlineRateStr}
                  </span>
                  <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                    {weeklyDeltaStr}
                  </span>
                </div>
              </div>

              {/* 2-Column Sharp Hairline Summary */}
              <div className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]">
                <div className="p-3 flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    STUDENTS IN
                  </span>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span
                      style={FONT_HEADLINE}
                      className="text-[16px] leading-[22px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED] shrink-0"
                    >
                      {presentStudentsToday.toLocaleString()}
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                      of {studentsTotalDenominator.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    CLASS COVERAGE
                  </span>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span
                      style={FONT_HEADLINE}
                      className="text-[16px] leading-[22px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED] shrink-0"
                    >
                      {coveredClassesCount}/{classes.length}
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                      {classCoverageNote}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sharp-Edged 5-Day Attendance Trend Bars */}
              <div
                className="grid grid-cols-5 gap-3 items-end pt-2"
                aria-label="Weekly student attendance Monday through Friday"
              >
                {weekdayBars.map((bar) => (
                  <div key={bar.key} className="flex flex-col items-center gap-1">
                    <div className="w-full h-16 flex items-end justify-center">
                      <div
                        title={
                          bar.rate !== null
                            ? `${bar.key}: ${bar.rate.toFixed(1)}%`
                            : `${bar.key}: No attendance marked`
                        }
                        className={`w-6 rounded-none transition-all duration-150 ${
                          bar.isHighlighted
                            ? "bg-[#0A52D4]"
                            : "bg-[#DBE1FF] dark:bg-[#334477]"
                        } ${bar.rate === null ? "opacity-45" : ""}`}
                        style={{ height: `${bar.heightPx}px` }}
                      />
                    </div>
                    <span
                      className={
                        bar.isHighlighted
                          ? "text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]"
                          : "text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]"
                      }
                    >
                      {bar.label}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Section 3: Important Information & Daily Alerts */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  IMPORTANT INFORMATION
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Today&#39;s priorities
                </h2>
              </div>
              <Link
                to="/admin/calendar"
                className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] transition-colors duration-100 shrink-0"
              >
                View all
              </Link>
            </div>

            {/* Two-line schedule & priority list */}
            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
              {priorities.map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.to}
                    className="py-3 flex items-center justify-between gap-3 hover:bg-[#F3F3FE]/70 dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <span
                        style={FONT_MONO}
                        className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 w-14 uppercase"
                      >
                        {item.time}
                      </span>
                      <div className="pl-4 border-l border-[#C3C6D7] dark:border-[#434654] flex flex-col gap-1 min-w-0">
                        <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                          {item.category}
                        </span>
                        <span
                          style={FONT_HEADLINE}
                          className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                        >
                          {item.title}
                        </span>
                        <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                          {item.subtitle}
                        </span>
                      </div>
                    </div>
                    <Icon
                      name="chevron_right"
                      style={{ fontSize: "18px" }}
                      className="text-[#0A52D4] dark:text-[#B4C5FF] shrink-0"
                    />
                  </Link>
                </li>
              ))}
            </ul>

            {/* Urgent Daily Notices Strip (Sharp-Edged) */}
            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
              {dailyNotices.map((notice) => (
                <li key={notice.id}>
                  <Link
                    to={notice.to}
                    className="px-3 py-3 flex items-center gap-3 hover:bg-[#E7E7F2]/60 dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    <div
                      className={`w-7 h-7 flex items-center justify-center rounded-none shrink-0 ${
                        notice.tone === "warning"
                          ? "bg-[#FEF3C7] text-[#78350F]"
                          : "bg-[#DBE1FF] text-[#1B2E5F]"
                      }`}
                    >
                      <Icon name={notice.icon} style={{ fontSize: "18px" }} />
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                        {notice.title}
                      </span>
                      <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                        {notice.subtitle}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} allowDesktop />
      </div>
    </PullToRefresh>
  );
}