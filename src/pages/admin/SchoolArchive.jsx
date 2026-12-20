import { useState, useMemo } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { isSchoolAdministrator } from "@/lib/authorization/model";
import AccessDenied from "@/components/admin/AccessDenied";
import Icon from "@/components/ui/icon";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { Loader2, ExternalLink } from "@/lib/icons";
import { toast } from "sonner";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const SELECT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const TYPE_META = {
  student: { label: "Former Student", badge: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]" },
  teacher: { label: "Former Staff", badge: "bg-[#FEF3C7] text-[#78350F] dark:bg-amber-900/40 dark:text-amber-200" },
  document: { label: "Document", badge: "bg-[#E7E7F2] text-[#191B23] dark:bg-[#282A32] dark:text-[#E1E2ED]" },
  notice: { label: "Archived Notice", badge: "bg-[#E7E7F2] text-[#191B23] dark:bg-[#282A32] dark:text-[#E1E2ED]" },
  academic_year: { label: "School Year", badge: "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/50 dark:text-emerald-200" },
};

function formatArchiveDate(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return format(d, "d MMM yyyy, HH:mm");
  } catch {
    return "—";
  }
}

export default function SchoolArchive() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const canExportArchive = canUse("schoolArchiveBulkExport");
  const canRestoreArchive = canUse("schoolArchiveFull");
  const { context } = useAuthorization();
  const outletCtx = useOutletContext() || {};
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [typeFilter, setTypeFilter] = useState("all"); // all | student | teacher | document | academic_year
  const [yearFilter, setYearFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all"); // all | 30d | 90d | year
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  // Restore conflict-check modal state
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [checkingRestore, setCheckingRestore] = useState(false);
  const [restoreCheck, setRestoreCheck] = useState(null);
  const [targetClassId, setTargetClassId] = useState("");
  const [restoring, setRestoring] = useState(false);

  const isAdmin = isSchoolAdministrator(context);

  const { data, isLoading, error } = useQuery({
    queryKey: ["school-archive", school?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke("schoolArchive", {
        action: "list",
        school_id: school.id,
      });
      const out = res?.data || res;
      if (out?.error) throw new Error(out.error);
      return out;
    },
    enabled: !!school?.id && isAdmin,
  });

  const records = data?.records || [];
  const counts = data?.counts || { all: 0, student: 0, teacher: 0, document: 0, academic_year: 0 };
  const classesList = data?.classes || [];

  const availableYears = useMemo(() => {
    const set = new Set();
    for (const y of data?.academic_years || []) {
      if (y?.name) set.add(y.name);
    }
    for (const r of records) {
      if (r.academic_year) set.add(r.academic_year);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data?.academic_years, records]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    return records.filter((r) => {
      if (typeFilter !== "all") {
        if (typeFilter === "document") {
          if (r.record_type !== "document" && r.record_type !== "notice") return false;
        } else if (r.record_type !== typeFilter) {
          return false;
        }
      }
      if (yearFilter !== "all" && r.academic_year !== yearFilter) return false;
      if (dateFilter !== "all" && r.archived_at) {
        const ts = new Date(r.archived_at).getTime();
        if (!Number.isNaN(ts)) {
          if (dateFilter === "30d" && now - ts > 30 * 86400000) return false;
          if (dateFilter === "90d" && now - ts > 90 * 86400000) return false;
          if (dateFilter === "year" && new Date(ts).getFullYear() !== new Date().getFullYear()) return false;
        }
      }
      if (!q) return true;
      const hay = [
        r.title,
        r.subtitle,
        r.student_status,
        r.archived_by,
        r.archived_reason,
        r.academic_year,
        r.related_summary,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [records, typeFilter, yearFilter, dateFilter, search]);

  if (!isAdmin) {
    return <AccessDenied reason="not_granted" />;
  }

  if (schoolLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading School Archive" />;
  }

  const handleRefresh = () => qc.invalidateQueries({ queryKey: ["school-archive", school?.id] });

  const openRestoreModal = async (record) => {
    if (!canRestoreArchive) {
      setUpgradeFeature("schoolArchiveFull");
      return;
    }
    setRestoreTarget(record);
    setRestoreCheck(null);
    setTargetClassId(record.class_id || "");
    setCheckingRestore(true);
    try {
      const res = await base44.functions.invoke("schoolArchive", {
        action: "check_restore",
        school_id: school.id,
        record_type: record.record_type,
        record_id: record.id,
      });
      const out = res?.data || res;
      if (out?.error) throw new Error(out.error);
      setRestoreCheck(out);
      if (
        record.record_type === "student" &&
        out.conflicts?.some((c) => c.code === "missing_class") &&
        out.classes?.[0]?.id
      ) {
        setTargetClassId(out.classes[0].id);
      }
    } catch (err) {
      toast.error(err?.message || "Could not run restore conflict check.");
      setRestoreTarget(null);
    } finally {
      setCheckingRestore(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await base44.functions.invoke("schoolArchive", {
        action: "restore",
        school_id: school.id,
        record_type: restoreTarget.record_type,
        record_id: restoreTarget.id,
        target_class_id: restoreTarget.record_type === "student" ? targetClassId : undefined,
      });
      const out = res?.data || res;
      if (out?.error) throw new Error(out.error);
      toast.success(`Restored "${restoreTarget.title}" back to active records.`);
      setRestoreTarget(null);
      setRestoreCheck(null);
      qc.invalidateQueries({ queryKey: ["school-archive"] });
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["teachers"] });
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      qc.invalidateQueries({ queryKey: ["onboarding-items"] });
    } catch (err) {
      toast.error(err?.message || "Could not restore record.");
    } finally {
      setRestoring(false);
    }
  };

  const handleExportCsv = async () => {
    if (filteredRecords.length === 0) {
      toast.info("No archived records to export.");
      return;
    }
    setExporting(true);
    try {
      const res = await base44.functions.invoke("schoolArchive", {
        action: "export",
        school_id: school.id,
        records: filteredRecords,
      });
      const out = res?.data || res;
      if (out?.error) throw new Error(out.error);
      const blob = new Blob([out.csv || ""], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = out.filename || "school-archive.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("School Archive exported to CSV.");
    } catch (err) {
      toast.error(err?.message || "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const hasBlockingConflict = Boolean(
    restoreCheck?.conflicts?.some((c) => c.severity === "error")
  );
  const needsClassPick = Boolean(
    restoreTarget?.record_type === "student" &&
      restoreCheck?.conflicts?.some((c) => c.code === "missing_class")
  );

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
                School Admin Only
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={exporting || filteredRecords.length === 0}
                onClick={() => {
                  if (!canExportArchive) {
                    setUpgradeFeature("schoolArchiveBulkExport");
                    return;
                  }
                  handleExportCsv();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 h-10 border border-white/40 text-white bg-[#0A52D4] text-[12px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors disabled:opacity-50"
              >
                <Icon name={canExportArchive ? "download" : "lock"} style={{ fontSize: "18px" }} />
                <span>{exporting ? "Exporting..." : "Export CSV"}</span>
              </button>
              <button
                type="button"
                onClick={() => outletCtx.toggleSidebar?.()}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4]"
              >
                <Icon name="menu" style={{ fontSize: "20px" }} />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[12px] leading-[16px] text-white/90 tabular-nums">
              {counts.student} former students · {counts.teacher} staff · {counts.document} documents · {counts.academic_year} school years
            </span>
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              School Archive
            </h1>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3 lg:px-6 lg:pt-4">
          {/* Search & Filters */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
              <Icon
                name="search"
                className="text-[#434654] dark:text-[#C3C6D7] pl-3 shrink-0"
                style={{ fontSize: "20px" }}
              />
              <input
                type="search"
                aria-label="Search archived records"
                placeholder="Search student, staff, document, reason, or admin..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-transparent border-0 px-2.5 py-2.5 text-[14px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none focus:ring-0 rounded-none"
              />
            </div>

            {/* Record Type Tabs */}
            <div
              className="grid grid-cols-2 sm:grid-cols-5 border border-[#C3C6D7] dark:border-[#434654] divide-y sm:divide-y-0 sm:divide-x divide-[#C3C6D7] dark:divide-[#434654]"
              role="tablist"
              aria-label="Filter by record type"
            >
              {[
                { key: "all", label: `All (${counts.all})` },
                { key: "student", label: `Students (${counts.student})` },
                { key: "teacher", label: `Staff (${counts.teacher})` },
                { key: "document", label: `Docs (${counts.document})` },
                { key: "academic_year", label: `Years (${counts.academic_year})` },
              ].map((tab) => {
                const active = typeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTypeFilter(tab.key)}
                    className={`py-2 px-2 text-center text-[11px] leading-[14px] tracking-[0.5px] font-semibold transition-colors rounded-none ${
                      active
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* School Year & Archive Date Filters */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="archive-year-filter" className={LABEL_CLS}>
                  SCHOOL YEAR
                </label>
                <select
                  id="archive-year-filter"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="all">All school years</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="archive-date-filter" className={LABEL_CLS}>
                  ARCHIVE DATE
                </label>
                <select
                  id="archive-date-filter"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="all">Any time</option>
                  <option value="30d">Last 30 days</option>
                  <option value="90d">Last 90 days</option>
                  <option value="year">This year</option>
                </select>
              </div>
            </div>
          </section>

          {/* Policy Info Banner */}
          <div className="mx-4 lg:mx-0 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3.5 py-2.5 flex items-start gap-2.5">
            <Icon name="verified_user" className="text-[#0A52D4] shrink-0 mt-0.5" style={{ fontSize: "18px" }} />
            <p className="text-[12px] leading-[17px] text-[#434654] dark:text-[#C3C6D7]">
              Archived records are preserved indefinitely with all historical grades, attendance, and links intact. Archiving is separate from permanent deletion in Recycle Bin and is restricted to School Administrators.
            </p>
          </div>

          {/* Archived Records List */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-2">
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
              >
                Archived records
              </h2>
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                {filteredRecords.length} {filteredRecords.length === 1 ? "record" : "records"}
              </span>
            </div>

            {error ? (
              <div className="p-4 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px]">
                {error.message || "Could not load School Archive."}
              </div>
            ) : isLoading ? (
              <div className="py-10 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                Loading School Archive…
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-4 py-10 text-center flex flex-col items-center gap-1.5">
                <Icon name="inventory_2" className="text-[#434654] dark:text-[#C3C6D7]" style={{ fontSize: "28px" }} />
                <p className="text-[14px] font-semibold">No archived records found</p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] max-w-sm">
                  Archive former students, departed staff, old documents, or completed school years from their respective directories to store them here safely.
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {filteredRecords.map((rec) => {
                  const meta = TYPE_META[rec.record_type] || TYPE_META.document;
                  const canRestore =
                    rec.record_type !== "academic_year" || rec.is_explicitly_archived;
                  const profilePath =
                    rec.record_type === "student"
                      ? `/admin/students/${rec.id}`
                      : rec.record_type === "teacher"
                        ? `/admin/teachers/${rec.id}`
                        : null;

                  return (
                    <li
                      key={`${rec.record_type}-${rec.id}`}
                      className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] flex flex-col rounded-none"
                    >
                      <div
                        role={profilePath ? "button" : undefined}
                        tabIndex={profilePath ? 0 : undefined}
                        onClick={
                          profilePath
                            ? () => navigate(profilePath, { state: { fromArchive: true } })
                            : undefined
                        }
                        onKeyDown={
                          profilePath
                            ? (e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  navigate(profilePath, { state: { fromArchive: true } });
                                }
                              }
                            : undefined
                        }
                        className={`p-3 bg-[#F3F3FE] dark:bg-[#191B23] flex items-start justify-between gap-2 ${
                          profilePath
                            ? "cursor-pointer hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                            : ""
                        }`}
                      >
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <span
                            style={FONT_HEADLINE}
                            className={`text-[16px] leading-[22px] font-semibold truncate ${
                              profilePath ? "text-[#0A52D4] dark:text-[#B4C5FF]" : ""
                            }`}
                          >
                            {rec.title}
                          </span>
                          {rec.subtitle && (
                            <span
                              style={FONT_MONO}
                              className="text-[12px] leading-[17px] text-[#434654] dark:text-[#C3C6D7] truncate"
                            >
                              {rec.subtitle}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {rec.record_type === "student" && rec.student_status === "graduated" && (
                            <span className="px-2 py-1 text-[10px] leading-[14px] uppercase tracking-[0.5px] font-semibold rounded-none shrink-0 bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]">
                              Graduated
                            </span>
                          )}
                          <span
                            className={`px-2 py-1 text-[10px] leading-[14px] uppercase tracking-[0.5px] font-semibold rounded-none shrink-0 ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                          {profilePath && (
                            <Icon
                              name="chevron_right"
                              className="text-[#434654] dark:text-[#C3C6D7]"
                              style={{ fontSize: "18px" }}
                            />
                          )}
                        </div>
                      </div>

                      <div className="p-3 border-t border-[#C3C6D7] dark:border-[#434654] flex flex-col gap-2 text-[12px]">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] uppercase tracking-[0.5px] font-semibold text-[#737686] block">
                              {rec.record_type === "teacher" && rec.departure_date ? "DEPARTURE DATE" : "ARCHIVED DATE"}
                            </span>
                            <span style={FONT_MONO} className="text-[12px] font-semibold tabular-nums">
                              {formatArchiveDate(
                                rec.record_type === "teacher" && rec.departure_date
                                  ? rec.departure_date
                                  : rec.archived_at
                              )}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase tracking-[0.5px] font-semibold text-[#737686] block">
                              SCHOOL YEAR
                            </span>
                            <span style={FONT_MONO} className="text-[12px] font-semibold">
                              {rec.academic_year || "—"}
                            </span>
                          </div>
                        </div>

                        {rec.record_type === "teacher" && rec.archived_account_action && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[10px] uppercase tracking-[0.4px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                              {rec.archived_account_action === "removed_school_access_multi_school"
                                ? "School access removed (multi-school kept)"
                                : rec.archived_account_action === "deactivated_single_school"
                                  ? "School sign-in deactivated"
                                  : "No portal login"}
                            </span>
                            {(rec.archived_removed_assignments?.classes?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[10px] font-medium text-[#434654] dark:text-[#C3C6D7]">
                                {rec.archived_removed_assignments.classes.length} class(es) unassigned
                              </span>
                            )}
                          </div>
                        )}

                        <div>
                          <span className="text-[10px] uppercase tracking-[0.5px] font-semibold text-[#737686] block">
                            ARCHIVED BY
                          </span>
                          <span className="text-[12px] text-[#191B23] dark:text-[#E1E2ED]">
                            {rec.archived_by || "School Admin"}
                          </span>
                        </div>

                        {rec.archived_reason && (
                          <div className="p-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/60 dark:bg-[#191B23]">
                            <span className="text-[10px] uppercase tracking-[0.5px] font-semibold text-[#737686] block">
                              REASON
                            </span>
                            <span className="text-[12px] text-[#191B23] dark:text-[#E1E2ED]">
                              {rec.archived_reason}
                            </span>
                          </div>
                        )}

                        <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7] truncate">
                            {rec.related_summary}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {profilePath && (
                              <Link
                                to={profilePath}
                                state={{ fromArchive: true }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[11px] uppercase tracking-[0.5px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] rounded-none"
                              >
                                <Icon name="visibility" style={{ fontSize: "14px" }} />
                                <span>View profile</span>
                              </Link>
                            )}
                            {rec.file_url && (
                              <a
                                href={rec.file_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] rounded-none"
                              >
                                <ExternalLink className="h-3 w-3" /> File
                              </a>
                            )}
                            {canRestore && (
                              <button
                                type="button"
                                onClick={() => openRestoreModal(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0A52D4] text-white text-[11px] uppercase tracking-[0.5px] font-semibold hover:bg-[#003CA4] rounded-none"
                              >
                                <Icon name="unarchive" style={{ fontSize: "15px" }} />
                                <span>Restore</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </main>

        {/* Restore Conflict-Check Modal */}
        {restoreTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Restore archived record"
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-[#191B23]/55"
            onClick={(e) => {
              if (e.target === e.currentTarget && !restoring) setRestoreTarget(null);
            }}
          >
            <div className="w-full max-w-[440px] bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] rounded-none flex flex-col">
              <div className="px-4 py-3 bg-[#0A52D4] text-white flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] uppercase tracking-[0.6px] font-semibold block">
                    RESTORE CHECK
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[18px] font-bold truncate">
                    Restore {restoreTarget.title}
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setRestoreTarget(null)}
                  className="w-9 h-9 border border-white/40 flex items-center justify-center rounded-none"
                >
                  <Icon name="close" style={{ fontSize: "20px" }} />
                </button>
              </div>

              <div className="p-4 flex flex-col gap-3.5">
                {checkingRestore ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-[13px] text-[#434654]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0A52D4]" />
                    <span>Checking for conflicts with active records...</span>
                  </div>
                ) : (
                  <>
                    {restoreCheck?.conflicts?.length > 0 ? (
                      <div className="flex flex-col gap-2">
                        {restoreCheck.conflicts.map((c, idx) => (
                          <div
                            key={idx}
                            className={`p-3 border text-[12px] leading-[17px] rounded-none ${
                              c.severity === "error"
                                ? "border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A]"
                                : "border-[#D97706] bg-[#FEF3C7] text-[#78350F]"
                            }`}
                          >
                            <strong className="uppercase text-[10px] tracking-[0.5px] block mb-0.5">
                              {c.severity === "error" ? "Blocking Conflict" : "Warning"}
                            </strong>
                            {c.message}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 border border-[#15803D]/40 bg-[#DCFCE7] text-[#14532D] text-[12px] flex items-center gap-2">
                        <Icon name="check_circle" style={{ fontSize: "18px" }} />
                        <span>No conflicts detected. Ready to restore to active records.</span>
                      </div>
                    )}

                    {needsClassPick && (
                      <div className="flex flex-col gap-1">
                        <label htmlFor="restore-class-select" className={LABEL_CLS}>
                          ASSIGN ACTIVE CLASS FOR RESTORE
                        </label>
                        <select
                          id="restore-class-select"
                          value={targetClassId}
                          onChange={(e) => setTargetClassId(e.target.value)}
                          className={SELECT_CLS}
                        >
                          <option value="">Leave unassigned</option>
                          {(restoreCheck?.classes || classesList).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={() => setRestoreTarget(null)}
                        className="px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[14px] font-semibold rounded-none"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={restoring || hasBlockingConflict}
                        onClick={handleConfirmRestore}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-50"
                      >
                        {restoring ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Restoring...</span>
                          </>
                        ) : (
                          <span>Confirm restore</span>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <UpgradeModal
        open={Boolean(upgradeFeature)}
        onClose={() => setUpgradeFeature(null)}
        featureKey={upgradeFeature || "schoolArchiveBulkExport"}
        currentPlan={subscription?.current_plan}
      />
    </PullToRefresh>
  );
}
