import { useState, useMemo, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, differenceInCalendarDays, parseISO } from "date-fns";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { useSubscription } from "@/hooks/useSubscription";
import { checkStudentLimit, checkStaffLimit } from "@/components/subscription/LimitGuard";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  restoreFromBin,
  permanentlyDeleteFromBin,
  purgeExpiredFromBin,
} from "@/lib/recycleBin";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const RETENTION_DAYS = 30;
const EXPIRING_SOON_DAYS = 5;

const ENTITY_LABELS = {
  Class: "Class",
  Subject: "Subject",
  Student: "Student",
  Teacher: "Teacher",
  ParentStudentLink: "Parent link",
  SchoolAdmin: "Admin",
  Notice: "Notice",
  Fee: "Fee item",
  AcademicYear: "Academic year",
  CalendarEvent: "Calendar event",
  CalendarOverride: "Calendar override",
  InvitationCode: "Invite code",
  Department: "Department",
  Vacancy: "Vacancy",
  TimetableVersion: "Timetable",
};

const FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "Class", label: "Classes" },
  { key: "Subject", label: "Subjects" },
  { key: "Other", label: "Other" },
];

function getDaysLeft(archivedAt) {
  if (!archivedAt) return RETENTION_DAYS;
  try {
    const dt = archivedAt.length <= 10 ? parseISO(archivedAt) : new Date(archivedAt);
    if (Number.isNaN(dt.getTime())) return RETENTION_DAYS;
    const elapsed = Math.max(0, differenceInCalendarDays(new Date(), dt));
    return Math.max(0, RETENTION_DAYS - elapsed);
  } catch {
    return RETENTION_DAYS;
  }
}

function formatArchivedStamp(archivedAt) {
  if (!archivedAt) return "—";
  try {
    const dt = archivedAt.length <= 10 ? parseISO(archivedAt) : new Date(archivedAt);
    if (Number.isNaN(dt.getTime())) return "—";
    return format(dt, "MMM dd · HH:mm");
  } catch {
    return "—";
  }
}

function formatRoleLabel(role) {
  if (!role) return "";
  const cleaned = String(role).replace(/_/g, " ").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export default function RecycleBinPage() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { school, loading: schoolLoading } = useSchoolContext();
  const { context } = useAuthorization();
  const isOwner = context?.role === "owner" || context?.account_type === "platform_admin";
  const { subscription, userRole } = useSubscription(school?.id);
  const qc = useQueryClient();
  const purgedRef = useRef(false);

  const [activeFilter, setActiveFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [restoreConfirm, setRestoreConfirm] = useState(null); // { id, name, entityType }
  const [purgeConfirm, setPurgeConfirm] = useState(null); // { type: 'one'|'all', id?, name?, count? }
  const [limitModal, setLimitModal] = useState(null);
  const [busy, setBusy] = useState(false);

  // Auto-purge items older than 30 days once per visit
  useEffect(() => {
    if (!school?.id || purgedRef.current) return;
    purgedRef.current = true;
    purgeExpiredFromBin(school.id, RETENTION_DAYS)
      .then((count) => {
        if (count > 0) {
          qc.invalidateQueries({ queryKey: ["recycle-bin"] });
        }
      })
      .catch(() => {});
  }, [school?.id, qc]);

  const { data: binItems = [], isLoading } = useQuery({
    queryKey: ["recycle-bin", school?.id],
    queryFn: () =>
      school
        ? base44.entities.RecycleBin.filter(
            { school_id: school.id, status: "archived" },
            "-archived_at"
          )
        : [],
    enabled: !!school,
  });

  const items = useMemo(() => binItems?.items || binItems || [], [binItems]);

  const enrichedItems = useMemo(
    () =>
      items.map((item) => {
        const daysLeft = getDaysLeft(item.archived_at);
        const category =
          item.entity_type === "Class"
            ? "Class"
            : item.entity_type === "Subject"
              ? "Subject"
              : "Other";
        return {
          ...item,
          daysLeft,
          expiringSoon: daysLeft <= EXPIRING_SOON_DAYS,
          category,
          typeLabel: ENTITY_LABELS[item.entity_type] || item.entity_type || "Record",
        };
      }),
    [items]
  );

  const summary = useMemo(() => {
    const classCount = enrichedItems.filter((i) => i.entity_type === "Class").length;
    const subjectCount = enrichedItems.filter((i) => i.entity_type === "Subject").length;
    const otherCount = enrichedItems.length - classCount - subjectCount;
    const expiringSoonCount = enrichedItems.filter((i) => i.expiringSoon).length;

    const parts = [];
    if (classCount > 0) parts.push(`${classCount} ${classCount === 1 ? "class" : "classes"}`);
    if (subjectCount > 0)
      parts.push(`${subjectCount} ${subjectCount === 1 ? "subject" : "subjects"}`);
    if (otherCount > 0 && parts.length < 2)
      parts.push(`${otherCount} other`);

    return {
      total: enrichedItems.length,
      expiringSoonCount,
      breakdown: parts.length > 0 ? parts.join(" · ") : "Nothing in bin",
    };
  }, [enrichedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedItems.filter((item) => {
      if (activeFilter !== "all" && item.category !== activeFilter) return false;
      if (q) {
        const hay = [
          item.display_name,
          item.secondary_info,
          item.typeLabel,
          item.entity_type,
          item.archived_by_name,
          item.archived_by_role,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedItems, activeFilter, searchQuery]);

  const invalidateAllActiveLists = () => {
    qc.invalidateQueries({ queryKey: ["recycle-bin"] });
    qc.invalidateQueries({ queryKey: ["classes"] });
    qc.invalidateQueries({ queryKey: ["subjects"] });
    qc.invalidateQueries({ queryKey: ["departments"] });
    qc.invalidateQueries({ queryKey: ["students"] });
    qc.invalidateQueries({ queryKey: ["teachers"] });
    qc.invalidateQueries({ queryKey: ["parent-links"] });
    qc.invalidateQueries({ queryKey: ["notices"] });
    qc.invalidateQueries({ queryKey: ["fees"] });
    qc.invalidateQueries({ queryKey: ["academic-years"] });
    qc.invalidateQueries({ queryKey: ["calendar-events"] });
    qc.invalidateQueries({ queryKey: ["hr-vacancies"] });
    qc.invalidateQueries({ queryKey: ["tt-versions"] });
  };

  const handleRestoreOne = async (id, name, entityType) => {
    setBusy(true);
    try {
      // Enforce subscription capacity limits before restoring Student or Teacher
      if (entityType === "Student" && school?.id) {
        const res = await base44.entities.Student.filter({ school_id: school.id }).catch(() => []);
        const activeCount = (res?.items || res || []).filter((s) => !s.is_archived).length;
        const limitCheck = checkStudentLimit(subscription, activeCount);
        if (limitCheck) {
          setBusy(false);
          setRestoreConfirm(null);
          setLimitModal(limitCheck.message);
          return;
        }
      } else if (entityType === "Teacher" && school?.id) {
        const res = await base44.entities.Teacher.filter({ school_id: school.id }).catch(() => []);
        const activeCount = (res?.items || res || []).filter((t) => !t.is_archived).length;
        const limitCheck = checkStaffLimit(subscription, activeCount);
        if (limitCheck) {
          setBusy(false);
          setRestoreConfirm(null);
          setLimitModal(limitCheck.message);
          return;
        }
      }

      const result = await restoreFromBin(id);
      invalidateAllActiveLists();
      const relinked = result?._relinkedCount || 0;
      toast.success(
        relinked > 0
          ? `Restored "${name || "record"}" and reconnected ${relinked} related record${relinked === 1 ? "" : "s"}`
          : `Restored "${name || "record"}"`
      );
    } catch (err) {
      toast.error(err?.message || "Could not restore record");
    }
    setBusy(false);
    setRestoreConfirm(null);
  };

  const handlePurgeOne = async (id, name) => {
    if (!isOwner) {
      toast.error("Only the school owner can permanently delete records.");
      return;
    }
    setBusy(true);
    try {
      await permanentlyDeleteFromBin(id);
      qc.invalidateQueries({ queryKey: ["recycle-bin"] });
      toast.success(`Deleted "${name || "record"}" permanently`);
    } catch (err) {
      toast.error(err?.message || "Could not delete record");
    }
    setBusy(false);
    setPurgeConfirm(null);
  };

  const handleEmptyBin = async () => {
    if (!isOwner) {
      toast.error("Only the school owner can permanently delete records.");
      return;
    }
    if (filteredItems.length === 0) return;
    setBusy(true);
    try {
      let deleted = 0;
      for (const item of filteredItems) {
        await permanentlyDeleteFromBin(item.id);
        deleted++;
      }
      qc.invalidateQueries({ queryKey: ["recycle-bin"] });
      toast.success(
        activeFilter === "all" && !searchQuery.trim()
          ? `Recycle bin emptied (${deleted} ${deleted === 1 ? "item" : "items"} removed)`
          : `${deleted} ${deleted === 1 ? "item" : "items"} permanently deleted`
      );
    } catch (err) {
      toast.error(err?.message || "Could not empty recycle bin");
    }
    setBusy(false);
    setPurgeConfirm(null);
  };

  if (schoolLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading recycle bin" />;
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-screen w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col"
    >
      {/* Top Royal Blue Administrative Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5 shrink-0"
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)",
        }}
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
          <button
            type="button"
            onClick={() => outletCtx.toggleSidebar?.()}
            aria-label="Open admin menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors shrink-0"
          >
            <Icon name="menu" style={{ fontSize: "20px" }} />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90">
            Deleted items kept 30 days before purge
          </span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[32px] leading-[34px] lg:leading-[38px] tracking-[-0.25px] font-bold text-white"
          >
            Recycle bin
          </h1>
        </div>
      </header>

      <main className="flex-1 flex flex-col gap-3 pb-10 lg:px-6 lg:pt-5 max-w-4xl w-full lg:mx-auto">
        {/* Section 1: Summary Metrics */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            BIN SUMMARY
          </span>

          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1 rounded-none">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                DELETED ITEMS
              </span>
              <span
                style={FONT_HEADLINE}
                className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
              >
                {summary.total}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                {summary.breakdown}
              </span>
            </div>

            <div className="border border-[#D97706]/40 bg-[#FEF3C7]/40 dark:bg-amber-950/30 p-3 flex flex-col gap-1 rounded-none">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#78350F] dark:text-amber-200">
                EXPIRING SOON
              </span>
              <span
                style={FONT_HEADLINE}
                className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#78350F] dark:text-amber-300 tabular-nums"
              >
                {summary.expiringSoonCount}
              </span>
              <span className="text-[12px] leading-[16px] text-[#78350F] dark:text-amber-200/90">
                Within next 5 days
              </span>
            </div>
          </div>
        </section>

        {/* Section 2: Search & Category Filters */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
            <Icon
              name="search"
              className="text-[#434654] dark:text-[#C3C6D7] pl-3 shrink-0"
              style={{ fontSize: "18px" }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item or who deleted it"
              aria-label="Search deleted items or staff"
              className="w-full bg-transparent border-0 px-2.5 py-2.5 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#434654] dark:placeholder:text-[#C3C6D7] focus:outline-none focus:ring-0 rounded-none"
            />
          </div>

          <div className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]">
            {FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilter(tab.key)}
                  className={`py-2 px-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-center rounded-none transition-colors duration-100 ${
                    isActive
                      ? "bg-[#0A52D4] text-white"
                      : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 3: Deleted Records List */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              RECOVERABLE ITEMS ({filteredItems.length})
            </span>
            {isOwner && filteredItems.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  setPurgeConfirm({ type: "all", count: filteredItems.length })
                }
                className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#BA1A1A] dark:text-[#FFB4AB] hover:underline rounded-none disabled:opacity-50"
              >
                Empty bin
              </button>
            )}
            {!isOwner && (
              <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                You can restore items. Only the school owner can permanently delete records.
              </span>
            )}
          </div>

          {isLoading ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="p-3.5 animate-pulse space-y-2">
                  <div className="flex justify-between">
                    <div className="h-4 w-24 bg-[#EDEDF8] dark:bg-[#282A32]" />
                    <div className="h-4 w-20 bg-[#EDEDF8] dark:bg-[#282A32]" />
                  </div>
                  <div className="h-5 w-44 bg-[#EDEDF8] dark:bg-[#282A32]" />
                  <div className="h-3.5 w-60 bg-[#EDEDF8] dark:bg-[#282A32]" />
                </div>
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-6 flex flex-col items-center text-center gap-1 rounded-none">
              <Icon
                name="delete_sweep"
                className="text-[#434654] dark:text-[#C3C6D7]"
                style={{ fontSize: "28px" }}
              />
              <p
                style={FONT_HEADLINE}
                className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] mt-1"
              >
                {items.length === 0 ? "Recycle bin is empty" : "No deleted items match"}
              </p>
              <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Cleared or restored records will no longer appear here.
              </p>
            </div>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {filteredItems.map((item) => {
                const isPrimaryCat =
                  item.entity_type === "Class" || item.entity_type === "Subject";
                const roleLabel = formatRoleLabel(item.archived_by_role);

                return (
                  <article
                    key={item.id}
                    className="p-3.5 flex flex-col gap-2"
                  >
                    {/* Top meta row: Type badge + Days left | Deleted timestamp */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={
                            isPrimaryCat
                              ? "px-1.5 py-0.5 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none"
                              : "px-1.5 py-0.5 bg-[#EDEDF8] dark:bg-[#282A32] text-[#191B23] dark:text-[#E1E2ED] border border-[#C3C6D7] dark:border-[#434654] text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none"
                          }
                        >
                          {item.typeLabel}
                        </span>

                        {item.expiringSoon ? (
                          <span
                            style={FONT_MONO}
                            className="px-1.5 py-0.5 bg-[#FEF3C7] dark:bg-amber-950/60 text-[#78350F] dark:text-amber-200 text-[11px] leading-[14px] font-semibold rounded-none tabular-nums"
                          >
                            {item.daysLeft}d left
                          </span>
                        ) : (
                          <span
                            style={FONT_MONO}
                            className="text-[11px] leading-[14px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums"
                          >
                            {item.daysLeft}d left
                          </span>
                        )}
                      </div>

                      <span
                        style={FONT_MONO}
                        className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] tabular-nums shrink-0"
                      >
                        {formatArchivedStamp(item.archived_at)}
                      </span>
                    </div>

                    {/* Title, secondary info & deleted-by line */}
                    <div className="flex flex-col gap-0.5">
                      <h2
                        style={FONT_HEADLINE}
                        className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                      >
                        {item.display_name || "Unnamed record"}
                      </h2>
                      {item.secondary_info && (
                        <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                          {item.secondary_info}
                        </p>
                      )}
                      {item.archived_by_name && (
                        <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                          Deleted by{" "}
                          <span className="text-[#191B23] dark:text-[#E1E2ED] font-semibold">
                            {item.archived_by_name}
                          </span>
                          {roleLabel ? ` (${roleLabel})` : ""}
                        </p>
                      )}
                    </div>

                    {/* Action row: Primary Restore + Permanent Delete icon button */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setRestoreConfirm({
                            id: item.id,
                            name: item.display_name,
                            entityType: item.entity_type,
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-50"
                      >
                        <Icon name="restore" style={{ fontSize: "16px" }} />
                        <span>Restore</span>
                      </button>

                      {isOwner && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Delete ${item.display_name || "item"} permanently`}
                          onClick={() =>
                            setPurgeConfirm({
                              type: "one",
                              id: item.id,
                              name: item.display_name,
                            })
                          }
                          className="inline-flex items-center justify-center px-2.5 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#BA1A1A] dark:text-[#FFB4AB] hover:bg-[#FFDAD6] dark:hover:bg-[#93000A]/40 rounded-none transition-colors duration-100 disabled:opacity-50"
                        >
                          <Icon name="delete_forever" style={{ fontSize: "18px" }} />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Restore Confirmation Dialog */}
      <Dialog
        open={!!restoreConfirm}
        onOpenChange={(o) => {
          if (!o && !busy) setRestoreConfirm(null);
        }}
      >
        <DialogContent className="sm:max-w-sm rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="flex items-center gap-2 text-base">
              <Icon name="restore" className="text-[#0A52D4]" style={{ fontSize: "20px" }} />
              <span>Restore record?</span>
            </DialogTitle>
          </DialogHeader>
          <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] py-1">
            This will restore{" "}
            <strong className="text-[#191B23] dark:text-[#E1E2ED]">
              &ldquo;{restoreConfirm?.name}&rdquo;
            </strong>
            . Previous relationships will be reconnected where those records still exist.
          </p>
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setRestoreConfirm(null)}
              className="px-4 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                handleRestoreOne(
                  restoreConfirm?.id,
                  restoreConfirm?.name,
                  restoreConfirm?.entityType
                )
              }
              className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
            >
              {busy ? "Restoring…" : "Restore"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Permanent Delete / Empty Bin Confirmation Dialog */}
      <Dialog
        open={!!purgeConfirm}
        onOpenChange={(o) => {
          if (!o && !busy) setPurgeConfirm(null);
        }}
      >
        <DialogContent className="sm:max-w-sm rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle
              style={FONT_HEADLINE}
              className="flex items-center gap-2 text-base text-[#BA1A1A] dark:text-[#FFB4AB]"
            >
              <Icon name="delete_forever" style={{ fontSize: "20px" }} />
              <span>
                {purgeConfirm?.type === "all" ? "Empty recycle bin?" : "Permanently delete?"}
              </span>
            </DialogTitle>
          </DialogHeader>
          <div className="p-3 bg-[#FFDAD6]/50 dark:bg-[#93000A]/30 border border-[#BA1A1A]/30 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
            <p className="font-semibold">Warning: This cannot be undone.</p>
            <p className="mt-1">
              {purgeConfirm?.type === "all"
                ? `${purgeConfirm?.count} deleted ${purgeConfirm?.count === 1 ? "item" : "items"} will be permanently erased and cannot be recovered.`
                : `"${purgeConfirm?.name}" will be permanently erased and cannot be recovered.`}
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setPurgeConfirm(null)}
              className="px-4 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                purgeConfirm?.type === "all"
                  ? handleEmptyBin()
                  : handlePurgeOne(purgeConfirm?.id, purgeConfirm?.name)
              }
              className="px-4 py-2 bg-[#BA1A1A] text-white text-[13px] font-semibold rounded-none hover:bg-[#93000A] disabled:opacity-60"
            >
              {busy ? "Deleting…" : "Delete permanently"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LimitReachedModal
        open={Boolean(limitModal)}
        onClose={() => setLimitModal(null)}
        message={limitModal || ""}
        userRole={userRole}
      />
    </div>
  );
}
