import { useState, useMemo } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isToday } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useParentContext } from "@/hooks/useParentContext";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import FeedbackForm from "@/components/parent/FeedbackForm";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PushNotificationCard from "@/components/shared/PushNotificationCard";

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

function getItemVisual(category, isUnread) {
  if (category === "billing") {
    return {
      icon: "receipt_long",
      tile: isUnread
        ? "bg-[#FEF3C7] text-[#78350F]"
        : "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]",
      dot: "bg-[#D97706]",
      label: "Billing",
    };
  }
  if (category === "attendance") {
    return {
      icon: "fact_check",
      tile: isUnread
        ? "bg-[#DCFCE7] text-[#14532D]"
        : "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]",
      dot: "bg-[#0A52D4]",
      label: "Attendance",
    };
  }
  if (category === "grade") {
    return {
      icon: "grading",
      tile: "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]",
      dot: "bg-[#0A52D4]",
      label: "Academic",
    };
  }
  return {
    icon: "campaign",
    tile: "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]",
    dot: "bg-[#0A52D4]",
    label: "School notice",
  };
}

function mapNotifCategory(type) {
  if (type === "fee") return "billing";
  if (type === "attendance") return "attendance";
  if (type === "grade") return "grade";
  return "notice";
}

function formatTimeMono(dateStr) {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "";
    return format(d, "HH:mm");
  } catch {
    return "";
  }
}

function formatDateLabel(dateStr) {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "";
    return format(d, "dd MMM");
  } catch {
    return "";
  }
}

export default function ParentNotices() {
  const {
    schoolId,
    schools: parentSchools = [],
    isMultiSchool,
    setSelectedSchoolId,
    user,
    linkedStudents,
    loading,
  } = useParentContext();
  const { context } = useAuthorization();
  const { notifications, totalUnread, markOneRead, markAllRead } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const navigate = useNavigate();
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const [filterTab, setFilterTab] = useState("all"); // all | unread | academic | billing
  const [expandedId, setExpandedId] = useState(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const now = new Date();

  const { data: schools = [] } = useQuery({
    queryKey: ["school-parent-header", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.School.filter({ id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: schoolClasses = [] } = useQuery({
    queryKey: ["classes-parent-notices", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.Class.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const parentChildLevels = useMemo(() => {
    const classLevelById = new Map(schoolClasses.map((c) => [c.id, c.level]));
    const levels = new Set();
    (linkedStudents || []).forEach((st) => {
      const lv = classLevelById.get(st.class_id);
      if (lv === "primary" || lv === "secondary") levels.add(lv);
    });
    return levels;
  }, [schoolClasses, linkedStudents]);

  const { data: rawVisibleNotices = [], isLoading: noticesLoading } = useQuery({
    queryKey: ["notices", schoolId, "parents"],
    queryFn: () =>
      base44.entities.Notice.filter(
        {
          school_id: schoolId,
          target_audience: { $in: ["all", "parents"] },
        },
        "-created_date",
        50
      ).then(toArray),
    enabled: !!schoolId,
  });

  const visibleNotices = useMemo(
    () =>
      rawVisibleNotices.filter((n) => {
        if (!n.target_level || n.target_level === "all") return true;
        if (parentChildLevels.size === 0) return true;
        return parentChildLevels.has(n.target_level);
      }),
    [rawVisibleNotices, parentChildLevels]
  );

  // Merge Notification alerts + school Notices into one unified timeline
  const unifiedItems = useMemo(() => {
    const notifItems = (notifications || []).map((n) => {
      const cat = mapNotifCategory(n.type);
      const created = n.created_date || "";
      let isTodayItem = false;
      try {
        isTodayItem = created ? isToday(new Date(created)) : false;
      } catch {
        isTodayItem = false;
      }
      return {
        id: `notif-${n.id}`,
        rawId: n.id,
        kind: "notification",
        category: cat,
        title: n.title || "School alert",
        subtitle: n.message || "",
        body: n.message || "",
        createdDate: created,
        isUnread: !n.is_read,
        isToday: isTodayItem,
        link: n.link || null,
        priority: n.type === "fee" ? "high" : "normal",
      };
    });

    const noticeItems = (visibleNotices || []).map((n) => {
      const created = n.created_date || "";
      let isTodayItem = false;
      try {
        isTodayItem = created ? isToday(new Date(created)) : false;
      } catch {
        isTodayItem = false;
      }
      return {
        id: `notice-${n.id}`,
        rawId: n.id,
        kind: "notice",
        category: "notice",
        title: n.title || "School announcement",
        subtitle: n.content || "",
        body: n.content || "",
        createdDate: created,
        isUnread: false,
        isToday: isTodayItem,
        link: null,
        priority: n.priority || "medium",
      };
    });

    return [...notifItems, ...noticeItems].sort((a, b) =>
      (b.createdDate || "").localeCompare(a.createdDate || "")
    );
  }, [notifications, visibleNotices]);

  const filteredItems = useMemo(() => {
    return unifiedItems.filter((item) => {
      if (filterTab === "unread") return item.isUnread;
      if (filterTab === "academic")
        return item.category === "grade" || item.category === "attendance" || item.category === "notice";
      if (filterTab === "billing") return item.category === "billing";
      return true;
    });
  }, [unifiedItems, filterTab]);

  const priorityItems = useMemo(
    () => filteredItems.filter((item) => item.isUnread || item.isToday),
    [filteredItems]
  );

  const archiveItems = useMemo(
    () => filteredItems.filter((item) => !item.isUnread && !item.isToday),
    [filteredItems]
  );

  const handleItemClick = (item) => {
    if (item.kind === "notification" && item.isUnread) {
      markOneRead(item.rawId);
    }
    if (item.link) {
      navigate(item.link);
    } else {
      setExpandedId((prev) => (prev === item.id ? null : item.id));
    }
  };

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["notices", schoolId, "parents"] }),
      qc.invalidateQueries({ queryKey: ["notifications"] }),
    ]);

  if (loading) return <PageSkeleton variant="band" rows={5} label="Loading notices" />;

  const schoolName = schools[0]?.name || context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const headerDate = format(now, "EEEE, d MMM");
  const todayShort = format(now, "dd MMM");
  const monthYearLabel = format(now, "MMMM yyyy");

  const filterTabs = [
    { key: "all", label: "All" },
    { key: "unread", label: "Unread" },
    { key: "academic", label: "Academic" },
    { key: "billing", label: "Billing" },
  ];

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
                Alerts &amp; notices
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
          {/* Section 1: Alert Filters & Mark Read */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                INBOX
              </span>
              <span
                className={`px-2 py-1 rounded-none shrink-0 ${
                  totalUnread > 0
                    ? "bg-[#FEF3C7] text-[#78350F]"
                    : "bg-[#DCFCE7] text-[#14532D]"
                }`}
              >
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                  {totalUnread > 0 ? `${totalUnread} unread` : "All caught up"}
                </span>
              </span>
            </div>

            {isMultiSchool && (
              <div className="flex flex-wrap gap-1.5">
                {parentSchools.map((sch) => {
                  const selected = sch.id === schoolId;
                  return (
                    <button
                      key={sch.id}
                      type="button"
                      onClick={() => setSelectedSchoolId(sch.id)}
                      className={`px-2.5 py-1.5 text-[11px] font-semibold border rounded-none transition-colors ${
                        selected
                          ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                          : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] border-[#C3C6D7] dark:border-[#434654] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                      }`}
                    >
                      {sch.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div
              className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
              role="tablist"
              aria-label="Filter alerts"
            >
              {filterTabs.map((tab) => {
                const selected = filterTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setFilterTab(tab.key)}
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

            <button
              type="button"
              disabled={totalUnread === 0}
              onClick={() => markAllRead()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] disabled:opacity-50 disabled:pointer-events-none transition-colors duration-100"
            >
              <Icon name="done_all" style={{ fontSize: "18px" }} />
              <span>Mark all as read</span>
            </button>
          </section>

          <div className="px-4 lg:px-0">
            <PushNotificationCard schoolId={schoolId} />
          </div>

          {/* Section 2: Unread & Today's Alerts */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  PRIORITY
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Today
                </h2>
              </div>
              <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                {todayShort}
              </span>
            </div>

            {noticesLoading ? (
              <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {[0, 1].map((i) => (
                  <div key={i} className="py-3 flex items-center gap-3 animate-pulse">
                    <div className="w-8 h-8 bg-[#DBE1FF]/60 shrink-0" />
                    <div className="flex-1 h-8 bg-[#EDEDF8]" />
                  </div>
                ))}
              </div>
            ) : priorityItems.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                No unread or today&apos;s alerts in this filter.
              </div>
            ) : (
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {priorityItems.map((item) => {
                  const vis = getItemVisual(item.category, item.isUnread);
                  const expanded = expandedId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className="w-full text-left py-3 px-2 flex items-start justify-between gap-3 bg-[#F3F3FE] dark:bg-[#191B23] hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] transition-colors duration-100 rounded-none"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div
                            className={`w-8 h-8 flex items-center justify-center rounded-none shrink-0 ${vis.tile}`}
                          >
                            <Icon name={vis.icon} style={{ fontSize: "18px" }} />
                          </div>
                          <div className="flex flex-col gap-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              {item.isUnread && (
                                <span
                                  className={`w-2 h-2 inline-block shrink-0 ${vis.dot}`}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                                {item.title}
                              </span>
                            </div>
                            <span
                              className={`text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] ${
                                expanded ? "whitespace-pre-line" : "line-clamp-2"
                              }`}
                            >
                              {vis.label}
                              {item.subtitle ? ` · ${item.subtitle}` : ""}
                            </span>
                          </div>
                        </div>
                        <span
                          style={FONT_MONO}
                          className="text-[12px] leading-[18px] font-semibold tabular-nums text-[#434654] dark:text-[#C3C6D7] shrink-0"
                        >
                          {formatTimeMono(item.createdDate) || formatDateLabel(item.createdDate)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Section 3: Archive / Earlier Notices & Alerts */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  ARCHIVE
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Earlier notices
                </h2>
              </div>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                {monthYearLabel}
              </span>
            </div>

            {archiveItems.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                No earlier alerts or announcements.
              </div>
            ) : (
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {archiveItems.map((item) => {
                  const vis = getItemVisual(item.category, false);
                  const expanded = expandedId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className="w-full text-left py-3 flex items-start justify-between gap-3 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 rounded-none"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div
                            className={`w-8 h-8 flex items-center justify-center rounded-none shrink-0 ${vis.tile}`}
                          >
                            <Icon name={vis.icon} style={{ fontSize: "18px" }} />
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                            <span
                              style={FONT_HEADLINE}
                              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                            >
                              {item.title}
                            </span>
                            <span
                              className={`text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] ${
                                expanded ? "whitespace-pre-line" : "line-clamp-2"
                              }`}
                            >
                              {formatDateLabel(item.createdDate)}
                              {item.subtitle ? ` · ${item.subtitle}` : ` · ${vis.label}`}
                            </span>
                          </div>
                        </div>
                        <span
                          style={FONT_MONO}
                          className="text-[12px] leading-[18px] font-semibold tabular-nums text-[#737686] dark:text-[#8D90A0] shrink-0"
                        >
                          {formatTimeMono(item.createdDate) || formatDateLabel(item.createdDate)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Collapsible Message / Feedback Form (Preserves FeedbackForm) */}
          {schoolId && user && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setShowFeedback((v) => !v)}
                className="flex items-center justify-between gap-3 w-full text-left"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    CONTACT SCHOOL
                  </span>
                  <span
                    style={FONT_HEADLINE}
                    className="text-[18px] leading-[24px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Send feedback or inquiry
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] shrink-0">
                  <span>{showFeedback ? "Hide" : "Open"}</span>
                  <Icon
                    name={showFeedback ? "expand_less" : "expand_more"}
                    style={{ fontSize: "20px" }}
                  />
                </span>
              </button>

              {showFeedback && (
                <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] max-w-xl">
                  <FeedbackForm
                    schoolId={schoolId}
                    parentEmail={user.email}
                    parentName={user.full_name}
                    studentNames={linkedStudents.map((s) => s.full_name)}
                  />
                </div>
              )}
            </section>
          )}
        </div>

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}