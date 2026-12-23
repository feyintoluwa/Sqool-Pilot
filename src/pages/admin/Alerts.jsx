import { useState, useMemo } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isToday, isYesterday } from "date-fns";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useNotifications } from "@/hooks/useNotifications";
import { filterValidFeeRecords, toArray } from "@/lib/feeUtils";
import Icon from "@/components/ui/icon";
import GlobalSearch from "@/components/shared/GlobalSearch";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PushNotificationCard from "@/components/shared/PushNotificationCard";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const OPS_READ_STORAGE_KEY = "sqoolpilot_admin_ops_alerts_read";

function loadReadOpsIds() {
  try {
    const raw = sessionStorage.getItem(OPS_READ_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveReadOpsIds(set) {
  try {
    sessionStorage.setItem(OPS_READ_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (_) {}
}

function formatAlertTime(dateStr) {
  if (!dateStr) return "Today";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "Today";
    if (isToday(d)) return format(d, "HH:mm");
    if (isYesterday(d)) return "Yesterday";
    return format(d, "d MMM");
  } catch {
    return "Today";
  }
}

function mapNotificationToCategory(n) {
  const type = String(n?.type || "").toLowerCase();
  const text = `${n?.title || ""} ${n?.message || ""} ${n?.body || ""}`.toLowerCase();
  if (
    type === "photo" ||
    type === "teacher" ||
    type === "staff" ||
    type === "hr" ||
    /staff|teacher|clock|leave|cover|applicant|vacanc|onboard/.test(text)
  ) {
    return "staffing";
  }
  if (
    type === "fee" ||
    type === "payment" ||
    type === "record" ||
    type === "compliance" ||
    /fee|tuition|payment|invoice|credential|record|bursar|subscription/.test(text)
  ) {
    return "compliance";
  }
  return "students";
}

function categoryMeta(category) {
  if (category === "staffing") {
    return { label: "Staffing", tone: "warning", source: "Staff Operations" };
  }
  if (category === "compliance") {
    return { label: "Records", tone: "warning", source: "School Records" };
  }
  return { label: "Students", tone: "secondary", source: "Student Affairs" };
}

function defaultLinkForCategory(category, n) {
  if (n?.link) return { to: n.link, cta: "Open details" };
  if (category === "staffing") return { to: "/admin/teacher-attendance", cta: "Review staffing" };
  if (category === "compliance") return { to: "/admin/fee-records", cta: "Open records" };
  return { to: "/admin/attendance", cta: "View register" };
}

export default function AdminAlerts() {
  const { school } = useSchoolContext();
  const outletCtx = useOutletContext() || {};
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [activeFilter, setActiveFilter] = useState("all"); // "all" | "staffing" | "students" | "compliance"
  const [readOpsIds, setReadOpsIds] = useState(() => loadReadOpsIds());

  const { notifications, markOneRead, markAllRead } = useNotifications();

  const { data: students = [] } = useQuery({
    queryKey: ["students-alerts", school?.id],
    queryFn: () =>
      base44.entities.Student.filter({ school_id: school.id })
        .then((r) => (Array.isArray(r) ? r : r?.items || []).filter((s) => !s.is_archived))
        .catch(() => []),
    enabled: !!school?.id,
  });

  const { data: parentLinks = [] } = useQuery({
    queryKey: ["parent-links-alerts", school?.id],
    queryFn: () => base44.entities.ParentStudentLink.filter({ school_id: school.id }).catch(() => []),
    enabled: !!school?.id,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers-alerts", school?.id],
    queryFn: () =>
      base44.entities.Teacher.filter({ school_id: school.id })
        .then((r) => (Array.isArray(r) ? r : r?.items || []).filter((t) => !t.is_archived))
        .catch(() => []),
    enabled: !!school?.id,
  });

  const { data: schoolFees = [], isFetched: schoolFeesFetched } = useQuery({
    queryKey: ["fees", school?.id],
    queryFn: () =>
      base44.entities.Fee.filter({ school_id: school.id }, undefined, 1000)
        .then(toArray)
        .catch(() => []),
    enabled: !!school?.id,
  });

  const { data: rawFeeRecords = [] } = useQuery({
    queryKey: ["fees-alerts", school?.id],
    queryFn: () =>
      base44.entities.FeeRecord.filter({ school_id: school.id }, undefined, 5000)
        .then(toArray)
        .catch(() => []),
    enabled: !!school?.id,
  });

  const feeRecords = useMemo(
    () => (schoolFeesFetched ? filterValidFeeRecords(rawFeeRecords, schoolFees) : rawFeeRecords),
    [rawFeeRecords, schoolFees, schoolFeesFetched]
  );

  const handleRefresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["notifications"] }),
      qc.invalidateQueries({ queryKey: ["students-alerts", school?.id] }),
      qc.invalidateQueries({ queryKey: ["parent-links-alerts", school?.id] }),
      qc.invalidateQueries({ queryKey: ["teachers-alerts", school?.id] }),
      qc.invalidateQueries({ queryKey: ["fees-alerts", school?.id] }),
      qc.invalidateQueries({ queryKey: ["fees", school?.id] }),
    ]);
  };

  // Build unified feed: real Notification rows + live operational campus notices
  const allAlerts = useMemo(() => {
    const items = [];

    // 1. Live operational campus alerts derived from real school state
    const pendingPhotoTeachers = teachers.filter((t) => t?.photo_status === "pending");
    if (pendingPhotoTeachers.length > 0) {
      const id = `ops-photo-${pendingPhotoTeachers.length}`;
      items.push({
        id,
        kind: "ops",
        category: "staffing",
        badgeLabel: "Staffing",
        tone: "warning",
        unread: !readOpsIds.has(id),
        timeLabel: "Today",
        sortKey: Date.now() + 4000,
        title: `${pendingPhotoTeachers.length} staff attendance photo${pendingPhotoTeachers.length !== 1 ? "s" : ""} awaiting review`,
        body: "Approve staff face reference photos so teachers can complete geofenced campus clock-ins.",
        source: "Staff Attendance",
        to: "/admin/teacher-attendance",
        cta: "Review photos",
      });
    }

    const pendingParentLinks = parentLinks.filter((l) => l?.status === "pending");
    if (pendingParentLinks.length > 0) {
      const id = `ops-pending-links-${pendingParentLinks.length}`;
      items.push({
        id,
        kind: "ops",
        category: "students",
        badgeLabel: "Students",
        tone: "warning",
        unread: !readOpsIds.has(id),
        timeLabel: "Today",
        sortKey: Date.now() + 3000,
        title: `${pendingParentLinks.length} parent link request${pendingParentLinks.length !== 1 ? "s" : ""} awaiting approval`,
        body: "Verify guardian details before granting access to student attendance, grades, and tuition.",
        source: "Guardian Onboarding",
        to: "/admin/parent-links",
        cta: "Review requests",
      });
    }

    const activeStudents = students.filter((s) => s && s.status !== "deleted");
    if (activeStudents.length > 0) {
      const linkedStudentIds = new Set(
        parentLinks.filter((l) => l?.status !== "rejected").map((l) => l.student_id)
      );
      const unlinkedCount = activeStudents.filter((s) => !linkedStudentIds.has(s.id)).length;
      if (unlinkedCount > 0) {
        const id = `ops-unlinked-students-${unlinkedCount}`;
        items.push({
          id,
          kind: "ops",
          category: "students",
          badgeLabel: "Students",
          tone: "secondary",
          unread: !readOpsIds.has(id),
          timeLabel: "Today",
          sortKey: Date.now() + 2000,
          title: `${unlinkedCount} student${unlinkedCount !== 1 ? "s" : ""} without linked parent accounts`,
          body: "Send single-use invite codes or assign guardian emails so families receive live updates.",
          source: "Guardian Onboarding",
          to: "/admin/parent-links",
          cta: "Link guardians",
        });
      }
    }

    const unpaidFees = feeRecords.filter(
      (f) => f && f.status && !["paid", "settled", "waived"].includes(String(f.status).toLowerCase())
    );
    if (unpaidFees.length > 0) {
      const id = `ops-unpaid-fees-${unpaidFees.length}`;
      items.push({
        id,
        kind: "ops",
        category: "compliance",
        badgeLabel: "Records",
        tone: "secondary",
        unread: !readOpsIds.has(id),
        timeLabel: "Today",
        sortKey: Date.now() + 1000,
        title: `${unpaidFees.length} student fee record${unpaidFees.length !== 1 ? "s" : ""} with outstanding balance`,
        body: "Review pending tuition declarations and reconcile termly student fee accounts.",
        source: "Bursar Summary",
        to: "/admin/fee-records",
        cta: "Open fee records",
      });
    }

    // 2. Database Notification records
    for (const n of notifications || []) {
      const category = mapNotificationToCategory(n);
      const meta = categoryMeta(category);
      const action = defaultLinkForCategory(category, n);
      const ts = n?.created_date ? new Date(n.created_date).getTime() : 0;
      items.push({
        id: n.id,
        kind: "notification",
        raw: n,
        category,
        badgeLabel: meta.label,
        tone: !n.is_read && category !== "students" ? "warning" : "secondary",
        unread: !n.is_read,
        timeLabel: formatAlertTime(n.created_date),
        sortKey: Number.isNaN(ts) ? 0 : ts,
        title: n.title || "School notification",
        body: n.message || n.body || n.description || "",
        source: meta.source,
        to: action.to,
        cta: action.cta,
      });
    }

    return items.sort((a, b) => b.sortKey - a.sortKey);
  }, [notifications, students, parentLinks, teachers, feeRecords, readOpsIds]);

  const unreadCount = useMemo(() => allAlerts.filter((a) => a.unread).length, [allAlerts]);

  const filteredAlerts = useMemo(() => {
    if (activeFilter === "all") return allAlerts;
    return allAlerts.filter((a) => a.category === activeFilter);
  }, [allAlerts, activeFilter]);

  const handleMarkAllRead = () => {
    markAllRead();
    const nextOps = new Set(readOpsIds);
    for (const a of allAlerts) {
      if (a.kind === "ops") nextOps.add(a.id);
    }
    setReadOpsIds(nextOps);
    saveReadOpsIds(nextOps);
  };

  const handleOpenAlert = (alert) => {
    if (alert.kind === "notification" && alert.unread) {
      markOneRead(alert.id);
    } else if (alert.kind === "ops" && alert.unread) {
      const next = new Set(readOpsIds);
      next.add(alert.id);
      setReadOpsIds(next);
      saveReadOpsIds(next);
    }
    if (alert.to) navigate(alert.to);
  };

  const todayHeader = format(new Date(), "EEEE, d MMMM");

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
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
              <GlobalSearch
                disableShortcut
                renderTrigger={({ openSearch }) => (
                  <button
                    type="button"
                    onClick={openSearch}
                    aria-label="Search alerts"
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

          <div className="flex flex-col gap-1">
            <span className="text-[12px] leading-[16px] text-white/90">
              {todayHeader} · Campus Operations
            </span>
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Admin alerts
            </h1>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3 lg:px-6 lg:pt-4">
          <div className="px-4 lg:px-0 pt-3 lg:pt-0">
            <PushNotificationCard schoolId={school?.id} />
          </div>

          {/* Section 1: Inbox Filter & Mark Read */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                CAMPUS INBOX
              </span>
              <span
                className={`px-2 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none tabular-nums shrink-0 ${
                  unreadCount > 0
                    ? "bg-[#FEF3C7] dark:bg-amber-900/40 text-[#78350F] dark:text-amber-200"
                    : "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]"
                }`}
              >
                {unreadCount} unread
              </span>
            </div>

            <div
              className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
              role="tablist"
              aria-label="Filter admin alerts"
            >
              {[
                { key: "all", label: "All" },
                { key: "staffing", label: "Staffing" },
                { key: "students", label: "Students" },
                { key: "compliance", label: "Records" },
              ].map((tab) => {
                const selected = activeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveFilter(tab.key)}
                    className={`py-2 text-center text-[11px] leading-[14px] tracking-[0.6px] font-semibold transition-colors duration-100 rounded-none ${
                      selected
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 disabled:opacity-50"
            >
              <Icon name="done_all" style={{ fontSize: "18px" }} />
              <span>Mark all as read</span>
            </button>
          </section>

          {/* Section 2: Alerts Feed */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Operational notices
              </h2>
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                {filteredAlerts.length} {filteredAlerts.length === 1 ? "item" : "items"}
              </span>
            </div>

            {filteredAlerts.length === 0 ? (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-4 py-8 text-center flex flex-col items-center gap-1.5">
                <Icon name="notifications_none" className="text-[#434654] dark:text-[#C3C6D7]" style={{ fontSize: "28px" }} />
                <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  You're all caught up
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  No operational alerts in this category right now.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {filteredAlerts.map((alert) => (
                  <li
                    key={alert.id}
                    className={`p-3 flex flex-col gap-2 rounded-none border transition-colors ${
                      alert.unread
                        ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23]"
                        : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none ${
                            alert.tone === "warning"
                              ? "bg-[#FEF3C7] dark:bg-amber-900/40 text-[#78350F] dark:text-amber-200"
                              : "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]"
                          }`}
                        >
                          {alert.badgeLabel}
                        </span>
                        {alert.unread && (
                          <span
                            className="inline-block w-2 h-2 bg-[#0A52D4] rounded-none"
                            aria-label="Unread"
                          />
                        )}
                      </div>
                      <span
                        style={FONT_MONO}
                        className="text-[13px] leading-[18px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums"
                      >
                        {alert.timeLabel}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span
                        style={FONT_HEADLINE}
                        className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                      >
                        {alert.title}
                      </span>
                      {alert.body && (
                        <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] text-pretty">
                          {alert.body}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-2">
                      <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                        {alert.source}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenAlert(alert)}
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] shrink-0"
                      >
                        {alert.cta}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>
    </PullToRefresh>
  );
}
