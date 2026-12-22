import { useState, useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useParentContext } from "@/hooks/useParentContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { classifyDate, filterExpectedSchoolDayRecords, getClosedLabel } from "@/lib/schoolCalendar";
import { resolveActiveTerm } from "@/lib/academicTerm";
import ClaimChildCard from "@/components/parent/ClaimChildCard";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import SchoolLogoMark from "@/components/shared/SchoolLogoMark";
import PageSkeleton from "@/components/shared/PageSkeleton";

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

function getGreeting(date) {
  const hour = date.getHours();
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatShortDate(dateStr) {
  if (!dateStr) return "—";
  try {
    return format(parseISO(String(dateStr).slice(0, 10)), "dd MMM");
  } catch {
    return String(dateStr).slice(0, 10);
  }
}

function formatNaira(amount) {
  return `₦${Number(amount || 0).toLocaleString("en-NG")}`;
}

function getScoreBadge(total) {
  const n = Number(total) || 0;
  if (n >= 70) return "bg-[#DCFCE7] text-[#14532D]";
  if (n >= 50) return "bg-[#DBE1FF] text-[#1B2E5F]";
  if (n >= 40) return "bg-[#FEF3C7] text-[#78350F]";
  return "bg-[#FFDAD6] text-[#93000A]";
}

export default function ParentDashboard() {
  const { user, linkedStudents, pendingLinks = [], schoolId, loading, reload } = useParentContext();
  const { context } = useAuthorization();
  const { calendarData } = useSchoolCalendar(schoolId);
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  const [selectedChildId, setSelectedChildId] = useState(null);
  const [showAddChild, setShowAddChild] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useStatusBarTint("#0A52D4");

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

  const linkedStudentIds = useMemo(
    () => linkedStudents.map((s) => s.id).filter(Boolean),
    [linkedStudents]
  );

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

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );
  const activeTerm = useMemo(
    () => (currentYear ? resolveActiveTerm(currentYear) : null),
    [currentYear]
  );
  const termKey = activeTerm?.value || "term_1";

  const { data: childAttendance = [] } = useQuery({
    queryKey: ["attendance-parent-child", activeChild?.id, schoolId],
    queryFn: () =>
      activeChild?.id && schoolId
        ? base44.entities.Attendance.filter(
            { student_id: activeChild.id, school_id: schoolId },
            undefined,
            500
          ).then(toArray)
        : [],
    enabled: !!activeChild?.id && !!schoolId,
  });

  const { data: childGrades = [] } = useQuery({
    queryKey: ["grade-entries-parent", activeChild?.id, termKey, currentYear?.id],
    queryFn: () =>
      activeChild?.id && schoolId
        ? base44.entities.GradeEntry.filter(
            {
              student_id: activeChild.id,
              school_id: schoolId,
              term: termKey,
              ...(currentYear?.id ? { academic_year_id: currentYear.id } : {}),
            },
            undefined,
            200
          ).then(toArray)
        : [],
    enabled: !!activeChild?.id && !!schoolId,
  });

  const { data: schoolFees = [], isFetched: schoolFeesFetched } = useQuery({
    queryKey: ["parent-school-fees", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.Fee.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: rawAllChildrenFees = [] } = useQuery({
    queryKey: ["fee-records-parent-all", linkedStudentIds.join(","), schoolId, termKey, currentYear?.id],
    queryFn: () =>
      linkedStudentIds.length > 0 && schoolId
        ? base44.entities.FeeRecord.filter(
            {
              student_id: { $in: linkedStudentIds },
              school_id: schoolId,
              term: termKey,
              ...(currentYear?.id ? { academic_year_id: currentYear.id } : {}),
            },
            undefined,
            200
          ).then(toArray)
        : [],
    enabled: linkedStudentIds.length > 0 && !!schoolId,
  });

  const allChildrenFees = useMemo(() => {
    if (!schoolFeesFetched) return rawAllChildrenFees;
    const feeById = new Map(schoolFees.map((f) => [f.id, f]));
    return rawAllChildrenFees.filter((r) => {
      if (Number(r.amount_paid || 0) > 0) return true;
      if (!r.fee_id) return true;
      const parentFee = feeById.get(r.fee_id);
      return Boolean(parentFee && parentFee.is_published);
    });
  }, [rawAllChildrenFees, schoolFees, schoolFeesFetched]);

  const { data: notices = [] } = useQuery({
    queryKey: ["notices-parent-dashboard", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.Notice.filter({ school_id: schoolId }, "-created_date", 10).then((r) =>
            toArray(r).filter((n) => !n.target_audience || n.target_audience === "all" || n.target_audience === "parents")
          )
        : [],
    enabled: !!schoolId,
  });

  const todayInfo = useMemo(() => classifyDate(today, calendarData), [today, calendarData]);
  const isTodayClosed = !todayInfo.isExpectedSchoolDay;

  // Attendance metrics for selected child (excluding closed days & holidays)
  const { todayStatusBadge, attendanceRate, presentAttDays, totalAttDays, sortedValidAttendance } =
    useMemo(() => {
      const valid = filterExpectedSchoolDayRecords(childAttendance, calendarData);
      const scoped =
        activeTerm?.start_date && activeTerm?.end_date
          ? valid.filter(
              (a) => a.date >= activeTerm.start_date && a.date <= activeTerm.end_date
            )
          : valid;
      const effective = scoped.length > 0 ? scoped : valid;
      const sorted = [...effective].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      const total = effective.length;
      const present = effective.filter((a) =>
        ["present", "late", "excused"].includes(a.status)
      ).length;
      const rate = total > 0 ? (present / total) * 100 : null;

      let badge = {
        label: "Not marked",
        dot: "bg-[#737686]",
        cls: "bg-[#E7E7F2] text-[#434654]",
      };
      if (isTodayClosed) {
        badge = {
          label: "School closed",
          dot: "bg-[#434654]",
          cls: "bg-[#E7E7F2] text-[#434654]",
        };
      } else {
        const recToday = childAttendance.find((a) => a.date === today);
        if (recToday?.status === "present") {
          badge = {
            label: "In today",
            dot: "bg-[#15803D]",
            cls: "bg-[#DCFCE7] text-[#14532D]",
          };
        } else if (recToday?.status === "late") {
          badge = {
            label: "Late today",
            dot: "bg-[#D97706]",
            cls: "bg-[#FEF3C7] text-[#78350F]",
          };
        } else if (recToday?.status === "excused") {
          badge = {
            label: "Excused",
            dot: "bg-[#0A52D4]",
            cls: "bg-[#DBE1FF] text-[#1B2E5F]",
          };
        } else if (recToday?.status === "absent") {
          badge = {
            label: "Absent today",
            dot: "bg-[#BA1A1A]",
            cls: "bg-[#FFDAD6] text-[#93000A]",
          };
        }
      }

      return {
        todayStatusBadge: badge,
        attendanceRate: rate,
        presentAttDays: present,
        totalAttDays: total,
        sortedValidAttendance: sorted,
      };
    }, [childAttendance, calendarData, activeTerm, isTodayClosed, today]);

  // Published grades for selected child
  const publishedGrades = useMemo(
    () =>
      childGrades
        .filter((g) => g.report_published)
        .sort((a, b) =>
          (b.updated_date || b.created_date || "").localeCompare(
            a.updated_date || a.created_date || ""
          )
        ),
    [childGrades]
  );

  const avgScore = useMemo(() => {
    if (publishedGrades.length === 0) return null;
    const sum = publishedGrades.reduce((acc, g) => acc + (Number(g.total) || 0), 0);
    return sum / publishedGrades.length;
  }, [publishedGrades]);

  // Combined fee summary across linked children
  const feeSummary = useMemo(() => {
    const totalDue = allChildrenFees.reduce((s, f) => s + (Number(f.amount_due) || 0), 0);
    const totalPaid = allChildrenFees.reduce((s, f) => s + (Number(f.amount_paid) || 0), 0);
    const balance = Math.max(0, totalDue - totalPaid);
    const unpaidRecords = allChildrenFees.filter(
      (f) => (Number(f.amount_due) || 0) > (Number(f.amount_paid) || 0)
    );
    const earliestDue = unpaidRecords
      .map((f) => f.due_date)
      .filter(Boolean)
      .sort()[0];
    return { totalDue, totalPaid, balance, earliestDue };
  }, [allChildrenFees]);

  // Campus timeline: combine latest attendance, grades, and notices
  const recentActivity = useMemo(() => {
    const items = [];
    sortedValidAttendance.slice(0, 2).forEach((a) => {
      const statusText =
        a.status === "present"
          ? "Marked present"
          : a.status === "late"
            ? "Arrived late"
            : a.status === "excused"
              ? "Excused absence"
              : "Marked absent";
      items.push({
        id: `att-${a.id || a.date}`,
        sortKey: a.date || "",
        mono: formatShortDate(a.date),
        category: "ATTENDANCE",
        title: statusText,
        subtitle: `${activeChild?.full_name || "Student"}${a.marked_by ? ` · ${a.marked_by}` : ""}`,
        to: "/parent/attendance",
      });
    });

    publishedGrades.slice(0, 1).forEach((g) => {
      const d = g.updated_date || g.created_date || today;
      items.push({
        id: `grade-${g.id}`,
        sortKey: String(d).slice(0, 10),
        mono: formatShortDate(d),
        category: "ASSESSMENT",
        title: `${g.subject} · ${g.total ?? 0}%`,
        subtitle: `Grade ${g.grade || "—"} · ${activeChild?.full_name || "Student"}`,
        to: "/parent/grades",
      });
    });

    notices.slice(0, 1).forEach((n) => {
      const d = n.created_date || today;
      items.push({
        id: `notice-${n.id}`,
        sortKey: String(d).slice(0, 10),
        mono: formatShortDate(d),
        category: "NOTICE",
        title: n.title,
        subtitle: n.content || "School announcement",
        to: "/parent/notices",
      });
    });

    return items.sort((a, b) => (b.sortKey || "").localeCompare(a.sortKey || "")).slice(0, 4);
  }, [sortedValidAttendance, publishedGrades, notices, activeChild?.full_name, today]);

  const handleRefresh = () =>
    Promise.all([
      reload(),
      qc.invalidateQueries({ queryKey: ["attendance-parent-child", activeChild?.id] }),
      qc.invalidateQueries({ queryKey: ["grade-entries-parent", activeChild?.id] }),
      qc.invalidateQueries({ queryKey: ["fee-records-parent-all"] }),
      qc.invalidateQueries({ queryKey: ["notices-parent-dashboard", schoolId] }),
    ]);

  if (loading) return <PageSkeleton variant="band" rows={4} label="Loading dashboard" />;

  const schoolName = schools[0]?.name || context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const parentName = context?.display_name || user?.full_name || user?.name || "Parent";
  const greeting = getGreeting(now);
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
              <SchoolLogoMark
                schoolId={schoolId}
                schoolName={schoolName}
                sizeClass="w-9 h-9"
                fallbackClassName="bg-white text-[#0A52D4]"
                textClassName="text-[14px] leading-[18px] tracking-tight font-semibold"
              />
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
                {headerDate} ·{" "}
                {linkedStudents.length > 0
                  ? `${linkedStudents.length} ${linkedStudents.length === 1 ? "child" : "children"} enrolled`
                  : pendingLinks.length > 0
                    ? `${pendingLinks.length} link request${pendingLinks.length === 1 ? "" : "s"} awaiting approval`
                    : "0 children enrolled"}
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                {greeting}, {parentName}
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
          <div className="px-4 lg:px-6 py-6 max-w-xl mx-auto w-full flex flex-col gap-4">
            {pendingLinks.length > 0 ? (
              <section className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] rounded-none overflow-hidden">
                <div className="h-1 w-full bg-[#D97706]" />
                <div className="p-5 flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 bg-[#FEF3C7] text-[#78350F] border border-[#D97706]/30 flex items-center justify-center rounded-none shrink-0">
                      <Icon name="hourglass_top" style={{ fontSize: "22px" }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#78350F] dark:text-amber-200">
                        AWAITING SCHOOL APPROVAL
                      </span>
                      <h2
                        style={FONT_HEADLINE}
                        className="text-[20px] leading-[26px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-0.5"
                      >
                        Student details will appear when the school approves
                      </h2>
                      <p className="text-[13px] leading-[19px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                        Your child link request has been received. Once the school administrator verifies and approves it, attendance, grades, report cards, and fee records will appear here automatically.
                      </p>
                    </div>
                  </div>

                  <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                    {pendingLinks.map((lnk) => (
                      <div
                        key={lnk.id}
                        className="p-3 bg-[#F3F3FE] dark:bg-[#191B23] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p
                            style={FONT_HEADLINE}
                            className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {lnk.student_name || "Linked student"}
                          </p>
                          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                            {lnk.relationship || "Guardian"} · Pending verification
                          </p>
                        </div>
                        <span className="px-2 py-1 bg-[#FEF3C7] text-[#78350F] text-[10px] uppercase tracking-[0.5px] font-semibold rounded-none shrink-0">
                          Pending
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => reload()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    >
                      <Icon name="refresh" style={{ fontSize: "17px" }} />
                      <span>Check status</span>
                    </button>
                    <Link
                      to="/parent-connect"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4]"
                    >
                      <Icon name="person_add" style={{ fontSize: "17px" }} />
                      <span>Link another child</span>
                    </Link>
                  </div>
                </div>
              </section>
            ) : (
              <ClaimChildCard onLinked={reload} />
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
            {pendingLinks.length > 0 && (
              <section className="bg-[#FEF3C7] dark:bg-amber-950/40 border-b lg:border border-[#D97706] px-4 lg:px-6 py-3 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Icon name="hourglass_top" className="text-[#78350F] dark:text-amber-200 shrink-0 mt-0.5" style={{ fontSize: "18px" }} />
                  <p className="text-[12px] leading-[17px] text-[#78350F] dark:text-amber-100">
                    <strong>{pendingLinks.map((l) => l.student_name || "A student").join(", ")}</strong>{" "}
                    — awaiting school approval. Student details will appear once the school approves.
                  </p>
                </div>
              </section>
            )}
            {/* Section 1: Children Switcher & Academic Standing */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  MY CHILDREN ({linkedStudents.length})
                </span>
                <span
                  role="status"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-none shrink-0 ${todayStatusBadge.cls}`}
                >
                  <span className={`w-2 h-2 inline-block ${todayStatusBadge.dot}`} aria-hidden="true" />
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                    {todayStatusBadge.label}
                  </span>
                </span>
              </div>

              {/* Sharp Hairline Child Switcher */}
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
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED] truncate"
                  >
                    {activeChildClassName}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Class
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {currentYear?.name || "Current session"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#15803D]" />
                  <span
                    style={FONT_HEADLINE}
                    className={`text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums ${
                      avgScore !== null ? "text-[#15803D]" : "text-[#191B23] dark:text-[#E1E2ED]"
                    }`}
                  >
                    {avgScore !== null ? `${avgScore.toFixed(1)}%` : "—"}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Average
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {publishedGrades.length > 0
                        ? `${publishedGrades.length} ${publishedGrades.length === 1 ? "subject" : "subjects"}`
                        : activeTerm?.label || "No grades yet"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {attendanceRate !== null ? `${attendanceRate.toFixed(1)}%` : "—"}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Attendance
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {totalAttDays > 0
                        ? `${presentAttDays} of ${totalAttDays} days`
                        : isTodayClosed
                          ? getClosedLabel(todayInfo)
                          : "No marks yet"}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Recent Test Marks */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    ASSESSMENTS
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Recent test marks
                  </h2>
                </div>
                <Link
                  to="/parent/grades"
                  className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] shrink-0"
                >
                  All grades
                </Link>
              </div>

              {publishedGrades.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No published results for {activeChild?.full_name || "this student"} yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {publishedGrades.slice(0, 4).map((g) => (
                    <li
                      key={g.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                        <span
                          style={FONT_HEADLINE}
                          className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                        >
                          {g.subject}
                        </span>
                        <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                          {formatShortDate(g.updated_date || g.created_date)} · CA {g.ca_score ?? 0} · Exam{" "}
                          {g.exam_score ?? 0}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          style={FONT_MONO}
                          className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                        >
                          {g.total ?? 0}/100
                        </span>
                        <span className={`px-2 py-1 rounded-none ${getScoreBadge(g.total)}`}>
                          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                            {g.grade || `${g.total ?? 0}%`}
                          </span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Section 3: Recent Child Activity & Fee Notice */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    CAMPUS TIMELINE
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Recent activity
                  </h2>
                </div>
                <Link
                  to="/parent/notices"
                  className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] shrink-0"
                >
                  View all
                </Link>
              </div>

              {recentActivity.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No recent campus activity recorded yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {recentActivity.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={item.to}
                        className="py-3 flex items-center gap-4 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
                      >
                        <span
                          style={FONT_MONO}
                          className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 w-14"
                        >
                          {item.mono}
                        </span>
                        <div className="pl-4 border-l border-[#C3C6D7] dark:border-[#434654] flex flex-col gap-0.5 min-w-0 flex-1">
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
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {/* Fee Due Notice */}
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`w-7 h-7 flex items-center justify-center rounded-none shrink-0 ${
                      feeSummary.balance > 0
                        ? "bg-[#FEF3C7] text-[#78350F]"
                        : "bg-[#DCFCE7] text-[#14532D]"
                    }`}
                  >
                    <Icon
                      name={feeSummary.balance > 0 ? "receipt_long" : "check_circle"}
                      style={{ fontSize: "18px" }}
                    />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED] truncate">
                      {feeSummary.balance > 0
                        ? `${activeTerm?.label || "Term"} fees: ${formatNaira(feeSummary.balance)} due`
                        : feeSummary.totalDue > 0
                          ? "All term fees paid"
                          : "No fees due"}
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {feeSummary.balance > 0
                        ? `${feeSummary.earliestDue ? `Due ${formatShortDate(feeSummary.earliestDue)} · ` : ""}${linkedStudents.length} ${
                            linkedStudents.length === 1 ? "child" : "children"
                          }`
                        : `${linkedStudents.length} ${linkedStudents.length === 1 ? "child" : "children"} · ${currentYear?.name || "Active session"}`}
                    </span>
                  </div>
                </div>
                <Link
                  to="/parent/fees"
                  className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] shrink-0"
                >
                  {feeSummary.balance > 0 ? "Pay" : "View"}
                </Link>
              </div>
            </section>

            {/* Add Another Child Action (Preserves ClaimChildCard) */}
            <section className="px-4 lg:px-0 pb-2">
              {showAddChild ? (
                <div className="max-w-md bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4">
                  <ClaimChildCard
                    compact
                    onLinked={() => {
                      setShowAddChild(false);
                      reload();
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddChild(false)}
                    className="mt-3 text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7] hover:underline"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAddChild(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
                >
                  <Icon name="person_add" style={{ fontSize: "18px" }} />
                  <span>Add another child</span>
                </button>
              )}
            </section>
          </div>
        )}

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}