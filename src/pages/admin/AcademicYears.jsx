import { useState, useMemo, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAuth } from "@/lib/AuthContext";
import { archiveAndDelete } from "@/lib/recycleBin";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import CloseAcademicYearDialog from "@/components/admin/CloseAcademicYearDialog";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";

const DEFAULT_TERMS = [
  { name: "First Term", start_date: "", end_date: "", is_active: true },
  { name: "Second Term", start_date: "", end_date: "", is_active: false },
  { name: "Third Term", start_date: "", end_date: "", is_active: false },
];

function fmtShortDate(d) {
  if (!d) return "";
  try {
    return format(parseISO(d), "MMM d, yyyy");
  } catch {
    return String(d);
  }
}

function formatRange(start, end) {
  if (start && end) return `${fmtShortDate(start)} – ${fmtShortDate(end)}`;
  if (start) return `Starts ${fmtShortDate(start)}`;
  if (end) return `Ends ${fmtShortDate(end)}`;
  return "Dates not set";
}

function getYearDateRange(year) {
  const terms = Array.isArray(year?.terms) ? year.terms : [];
  const starts = terms.map((t) => t.start_date).filter(Boolean).sort();
  const ends = terms.map((t) => t.end_date).filter(Boolean).sort();
  if (starts.length && ends.length) {
    return `${fmtShortDate(starts[0])} – ${fmtShortDate(ends[ends.length - 1])}`;
  }
  return null;
}

function getTermStatus(term) {
  if (term?.is_active) {
    return {
      label: "Active",
      cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]",
    };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (term?.end_date && term.end_date < today) {
    return {
      label: "Completed",
      cls: "bg-[#E7E7F2] text-[#434654] dark:bg-[#282A32] dark:text-[#C3C6D7]",
    };
  }
  return {
    label: "Upcoming",
    cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
  };
}

export default function AcademicYears() {
  const outletCtx = useOutletContext() || {};
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [selectedYearId, setSelectedYearId] = useState(null);
  const [showNewYearForm, setShowNewYearForm] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState("");
  const [newYearStart, setNewYearStart] = useState("");
  const [newYearEnd, setNewYearEnd] = useState("");

  const [showNewTermForm, setShowNewTermForm] = useState(false);
  const [newTermForm, setNewTermForm] = useState({ name: "", start_date: "", end_date: "" });

  const [editingTermIdx, setEditingTermIdx] = useState(null);
  const [editTermDraft, setEditTermDraft] = useState({ name: "", start_date: "", end_date: "" });
  const [savingTerms, setSavingTerms] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [archiveYear, setArchiveYear] = useState(null);

  const { data: years = [], isLoading } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AcademicYear.filter({ school_id: school.id }).then((r) =>
            (Array.isArray(r) ? r : r?.items || []).filter((y) => !y.is_archived)
          )
        : [],
    enabled: !!school,
  });

  const sortedYears = useMemo(
    () =>
      [...years].sort((a, b) => {
        if (a.is_current && !b.is_current) return -1;
        if (!a.is_current && b.is_current) return 1;
        return String(b.name || "").localeCompare(String(a.name || ""));
      }),
    [years]
  );

  const currentYear = useMemo(
    () => sortedYears.find((y) => y.is_current) || sortedYears[0] || null,
    [sortedYears]
  );

  useEffect(() => {
    if (!selectedYearId && currentYear?.id) {
      setSelectedYearId(currentYear.id);
    } else if (selectedYearId && !sortedYears.some((y) => y.id === selectedYearId)) {
      setSelectedYearId(currentYear?.id || null);
    }
  }, [selectedYearId, currentYear, sortedYears]);

  const selectedYear = useMemo(
    () => sortedYears.find((y) => y.id === selectedYearId) || currentYear || null,
    [sortedYears, selectedYearId, currentYear]
  );

  const activeTermOfCurrentYear = useMemo(() => {
    const terms = currentYear?.terms || [];
    return terms.find((t) => t.is_active) || terms[0] || null;
  }, [currentYear]);

  const createYearMutation = useMutation({
    mutationFn: async () => {
      const label = newYearLabel.trim();
      if (!label) throw new Error("Enter an academic year label (e.g. 2026/2027).");
      const terms = DEFAULT_TERMS.map((t, idx) => ({
        ...t,
        is_active: idx === 0,
        start_date: idx === 0 ? newYearStart : "",
        end_date: idx === 2 ? newYearEnd : "",
      }));
      return base44.entities.AcademicYear.create({
        school_id: school.id,
        name: label,
        is_current: sortedYears.length === 0,
        terms,
      });
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      qc.invalidateQueries({ queryKey: ["current-academic-year"] });
      setShowNewYearForm(false);
      setNewYearLabel("");
      setNewYearStart("");
      setNewYearEnd("");
      if (created?.id) setSelectedYearId(created.id);
      toast.success(`Academic year ${created?.name || ""} created`);
    },
    onError: (err) => toast.error(err?.message || "Could not create academic year."),
  });

  const setCurrentYearMutation = useMutation({
    mutationFn: async (yearId) => {
      await Promise.all(
        years.map((y) =>
          base44.entities.AcademicYear.update(y.id, { is_current: y.id === yearId })
        )
      );
      return years.find((y) => y.id === yearId);
    },
    onSuccess: (yr) => {
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      qc.invalidateQueries({ queryKey: ["academic_years"] });
      qc.invalidateQueries({ queryKey: ["current-academic-year"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["owner-executive-brief"] });
      qc.invalidateQueries({ queryKey: ["cbt-staff-list"] });
      if (yr?.id) setSelectedYearId(yr.id);
      toast.success(`Active year set to ${yr?.name || "selected session"}`);
    },
    onError: (err) => toast.error(err?.message || "Could not update active year."),
  });

  const deleteYearMutation = useMutation({
    mutationFn: async (id) => {
      const record = years.find((y) => y.id === id);
      if (!record) throw new Error("Academic year not found");
      await archiveAndDelete("AcademicYear", record, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      qc.invalidateQueries({ queryKey: ["current-academic-year"] });
      toast.success("Academic year moved to Recycle Bin");
    },
    onError: (err) => toast.error(err?.message || "Could not remove academic year."),
  });

  const persistTerms = async (year, nextTerms, successMsg) => {
    if (!year?.id) return;
    setSavingTerms(true);
    try {
      await base44.entities.AcademicYear.update(year.id, { terms: nextTerms });
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      qc.invalidateQueries({ queryKey: ["academic_years"] });
      qc.invalidateQueries({ queryKey: ["current-academic-year"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["owner-executive-brief"] });
      qc.invalidateQueries({ queryKey: ["cbt-staff-list"] });
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err?.message || "Could not save terms.");
    } finally {
      setSavingTerms(false);
    }
  };

  const handleActivateTerm = (idx) => {
    if (!selectedYear) return;
    const terms = (selectedYear.terms || []).map((t, i) => ({
      ...t,
      is_active: i === idx,
    }));
    const targetName = terms[idx]?.name || "Term";
    persistTerms(selectedYear, terms, `Active term set to ${targetName}`);
  };

  const handleAddTerm = async (e) => {
    e.preventDefault();
    if (!selectedYear) return;
    const name = newTermForm.name.trim();
    if (!name) {
      toast.error("Enter a term name.");
      return;
    }
    const existing = Array.isArray(selectedYear.terms) ? selectedYear.terms : [];
    const nextTerms = [
      ...existing,
      {
        name,
        start_date: newTermForm.start_date || "",
        end_date: newTermForm.end_date || "",
        is_active: existing.length === 0,
      },
    ];
    await persistTerms(selectedYear, nextTerms, `${name} added`);
    setNewTermForm({ name: "", start_date: "", end_date: "" });
    setShowNewTermForm(false);
  };

  const handleSaveEditedTerm = async (idx) => {
    if (!selectedYear) return;
    const name = editTermDraft.name.trim();
    if (!name) {
      toast.error("Term name is required.");
      return;
    }
    const nextTerms = (selectedYear.terms || []).map((t, i) =>
      i === idx
        ? {
            ...t,
            name,
            start_date: editTermDraft.start_date || "",
            end_date: editTermDraft.end_date || "",
          }
        : t
    );
    await persistTerms(selectedYear, nextTerms, `${name} updated`);
    setEditingTermIdx(null);
  };

  const handleRemoveTerm = async (idx) => {
    if (!selectedYear) return;
    const existing = selectedYear.terms || [];
    if (existing.length <= 1) {
      toast.error("An academic year must keep at least one term.");
      return;
    }
    const removed = existing[idx];
    const nextTerms = existing.filter((_, i) => i !== idx);
    await persistTerms(selectedYear, nextTerms, `${removed?.name || "Term"} removed`);
  };

  if (schoolLoading) {
    return <PageSkeleton variant="band" />;
  }

  const schoolName = school?.name || "Sqool Pilot";
  const selectedTerms = selectedYear?.terms || [];

  return (
    <div
      style={FONT_BODY}
      className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
    >
      {/* Top Royal Blue Administrative Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95 truncate">
              {schoolName}
            </span>
            <span className="text-[14px] leading-[20px] text-white/90">Administration</span>
          </div>
          <button
            type="button"
            onClick={() => outletCtx.openSidebar?.()}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="menu" style={{ fontSize: "20px" }} />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90 tabular-nums">
            {currentYear
              ? `Active: ${currentYear.name}${activeTermOfCurrentYear ? ` · ${activeTermOfCurrentYear.name}` : ""}`
              : "Configure your school's active session"}
          </span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white"
          >
            Academic year &amp; terms
          </h1>
        </div>
      </header>

      <div className="flex-1 w-full max-w-4xl lg:px-6 lg:pt-4 flex flex-col gap-3">
        {/* Section 1: Current Active Session Summary */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className={LABEL_CLS}>CURRENT PORTAL SESSION</span>
            <span
              className={`px-2 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none ${
                currentYear
                  ? "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]"
                  : "bg-[#FEF3C7] text-[#78350F]"
              }`}
            >
              {currentYear ? "Active" : "Not set"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1">
              <span className={LABEL_CLS}>ACADEMIC YEAR</span>
              <span
                style={FONT_MONO}
                className="text-[14px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
              >
                {currentYear?.name || "—"}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                {currentYear ? `${(currentYear.terms || []).length} terms configured` : "Create a year below"}
              </span>
            </div>
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1">
              <span className={LABEL_CLS}>CURRENT TERM</span>
              <span
                style={FONT_HEADLINE}
                className="text-[15px] leading-[20px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] truncate"
              >
                {activeTermOfCurrentYear?.name || "Not set"}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                {activeTermOfCurrentYear
                  ? formatRange(activeTermOfCurrentYear.start_date, activeTermOfCurrentYear.end_date)
                  : "Activate a term below"}
              </span>
            </div>
          </div>
        </section>

        {/* Section 2: Academic Years Directory */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className={LABEL_CLS}>ACADEMIC YEARS ({sortedYears.length})</span>
            <button
              type="button"
              onClick={() => setShowNewYearForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0A52D4] text-white text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none hover:bg-[#003CA4] transition-colors duration-100"
            >
              <Icon name={showNewYearForm ? "close" : "add"} style={{ fontSize: "16px" }} />
              <span>{showNewYearForm ? "Close" : "New year"}</span>
            </button>
          </div>

          {/* Inline New Academic Year Form */}
          {showNewYearForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createYearMutation.mutate();
              }}
              className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-2.5"
            >
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                ADD ACADEMIC YEAR
              </span>
              <div className="flex flex-col gap-1">
                <label htmlFor="new-year-label" className={LABEL_CLS}>
                  SESSION LABEL
                </label>
                <input
                  id="new-year-label"
                  type="text"
                  required
                  placeholder="e.g. 2026/2027"
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  style={FONT_MONO}
                  className={INPUT_CLS}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-year-start" className={LABEL_CLS}>
                    FIRST TERM START
                  </label>
                  <input
                    id="new-year-start"
                    type="date"
                    value={newYearStart}
                    onChange={(e) => setNewYearStart(e.target.value)}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-year-end" className={LABEL_CLS}>
                    THIRD TERM END
                  </label>
                  <input
                    id="new-year-end"
                    type="date"
                    value={newYearEnd}
                    onChange={(e) => setNewYearEnd(e.target.value)}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                Creates First, Second, and Third Term automatically. You can customize dates below.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowNewYearForm(false)}
                  className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[14px] font-semibold rounded-none hover:bg-[#EDEDF8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createYearMutation.isPending || !newYearLabel.trim()}
                  className="px-3 py-2 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                >
                  {createYearMutation.isPending ? "Creating…" : "Create year"}
                </button>
              </div>
            </form>
          )}

          {/* Year Cards */}
          {isLoading ? (
            <div className="py-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
              Loading academic years…
            </div>
          ) : sortedYears.length === 0 ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-6 text-center flex flex-col items-center gap-2">
              <Icon name="calendar_month" className="text-[#0A52D4]" style={{ fontSize: "28px" }} />
              <p className="text-[14px] font-semibold">No academic years yet</p>
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Create your first academic year to configure terms, grades, attendance, and fees.
              </p>
            </div>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {sortedYears.map((yr) => {
                const isSelected = selectedYear?.id === yr.id;
                const dateRange = getYearDateRange(yr);
                const termCount = (yr.terms || []).length;
                return (
                  <div
                    key={yr.id}
                    onClick={() => {
                      setSelectedYearId(yr.id);
                      setEditingTermIdx(null);
                    }}
                    className={`p-3 flex flex-wrap items-center justify-between gap-2.5 cursor-pointer transition-colors duration-100 ${
                      isSelected
                        ? "bg-[#F3F3FE] dark:bg-[#191B23] border-l-4 border-l-[#0A52D4]"
                        : "bg-white dark:bg-[#1D1F27] hover:bg-[#F3F3FE]/60 dark:hover:bg-[#282A32]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          style={FONT_MONO}
                          className="text-[14px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                        >
                          {yr.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] leading-[14px] tracking-[0.5px] uppercase font-semibold rounded-none ${
                            yr.is_current
                              ? "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]"
                              : "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]"
                          }`}
                        >
                          {yr.is_current ? "Active" : "Session"}
                        </span>
                      </div>
                      <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                        {dateRange ? `${dateRange} · ` : ""}
                        {termCount} {termCount === 1 ? "term" : "terms"}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isSelected ? (
                        <span className="px-2.5 py-1 border border-[#0A52D4] bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[11px] font-semibold rounded-none">
                          Viewing
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedYearId(yr.id);
                            setEditingTermIdx(null);
                          }}
                          className="px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] text-[11px] font-semibold rounded-none hover:text-[#191B23]"
                        >
                          View
                        </button>
                      )}

                      {!yr.is_current && (
                        <button
                          type="button"
                          disabled={setCurrentYearMutation.isPending}
                          onClick={() => setCurrentYearMutation.mutate(yr.id)}
                          className="px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[#003CA4] dark:text-[#B4C5FF] text-[11px] font-semibold rounded-none hover:bg-[#DBE1FF]/40"
                        >
                          Set active
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setArchiveYear(yr)}
                        title={
                          yr.is_current
                            ? "Close academic year, graduate final class & archive"
                            : "Archive academic year & graduate final class"
                        }
                        aria-label={`Close and archive ${yr.name}`}
                        className="px-2 py-1 h-7 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] hover:border-[#0A52D4] inline-flex items-center gap-1 text-[11px] font-semibold rounded-none"
                      >
                        <Icon name="inventory_2" style={{ fontSize: "14px" }} />
                        <span className="hidden sm:inline">
                          {yr.is_current ? "End & Archive" : "Archive"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDelete(yr.id)}
                        title="Move to Recycle Bin"
                        aria-label={`Delete ${yr.name}`}
                        className="w-7 h-7 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] hover:text-[#BA1A1A] hover:border-[#BA1A1A]/50 flex items-center justify-center rounded-none"
                      >
                        <Icon name="delete" style={{ fontSize: "15px" }} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 3: Terms for Selected Academic Year */}
        {selectedYear && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL_CLS}>TERMS · {selectedYear.name}</span>
              <button
                type="button"
                onClick={() => setShowNewTermForm((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[#191B23] dark:text-[#E1E2ED] text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none hover:bg-[#EDEDF8] transition-colors duration-100"
              >
                <Icon name={showNewTermForm ? "close" : "add"} style={{ fontSize: "16px" }} />
                <span>{showNewTermForm ? "Close" : "Add term"}</span>
              </button>
            </div>

            {/* Inline Add Term Form */}
            {showNewTermForm && (
              <form
                onSubmit={handleAddTerm}
                className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-2.5"
              >
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                  NEW TERM
                </span>
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-term-name" className={LABEL_CLS}>
                    TERM NAME
                  </label>
                  <input
                    id="new-term-name"
                    type="text"
                    required
                    placeholder="e.g. Summer Bridge Term"
                    value={newTermForm.name}
                    onChange={(e) => setNewTermForm((f) => ({ ...f, name: e.target.value }))}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="new-term-start" className={LABEL_CLS}>
                      STARTS
                    </label>
                    <input
                      id="new-term-start"
                      type="date"
                      value={newTermForm.start_date}
                      onChange={(e) =>
                        setNewTermForm((f) => ({ ...f, start_date: e.target.value }))
                      }
                      style={FONT_MONO}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="new-term-end" className={LABEL_CLS}>
                      ENDS
                    </label>
                    <input
                      id="new-term-end"
                      type="date"
                      value={newTermForm.end_date}
                      onChange={(e) =>
                        setNewTermForm((f) => ({ ...f, end_date: e.target.value }))
                      }
                      style={FONT_MONO}
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowNewTermForm(false)}
                    className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[14px] font-semibold rounded-none hover:bg-[#EDEDF8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingTerms || !newTermForm.name.trim()}
                    className="px-3 py-2 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                  >
                    {savingTerms ? "Saving…" : "Save term"}
                  </button>
                </div>
              </form>
            )}

            {/* Term Cards */}
            <div className="flex flex-col gap-2.5">
              {selectedTerms.length === 0 ? (
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-5 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No terms configured for {selectedYear.name}. Click <strong>Add term</strong> above.
                </div>
              ) : (
                selectedTerms.map((term, idx) => {
                  const status = getTermStatus(term);
                  const isEditing = editingTermIdx === idx;
                  return (
                    <div
                      key={`${selectedYear.id}-term-${idx}`}
                      className={`border p-3.5 flex flex-col gap-2.5 rounded-none ${
                        term.is_active
                          ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23]"
                          : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]"
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex flex-col gap-2.5">
                          <div className="flex flex-col gap-1">
                            <label className={LABEL_CLS}>TERM NAME</label>
                            <input
                              type="text"
                              value={editTermDraft.name}
                              onChange={(e) =>
                                setEditTermDraft((d) => ({ ...d, name: e.target.value }))
                              }
                              className={INPUT_CLS}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="flex flex-col gap-1">
                              <label className={LABEL_CLS}>STARTS</label>
                              <input
                                type="date"
                                value={editTermDraft.start_date}
                                onChange={(e) =>
                                  setEditTermDraft((d) => ({ ...d, start_date: e.target.value }))
                                }
                                style={FONT_MONO}
                                className={INPUT_CLS}
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className={LABEL_CLS}>ENDS</label>
                              <input
                                type="date"
                                value={editTermDraft.end_date}
                                onChange={(e) =>
                                  setEditTermDraft((d) => ({ ...d, end_date: e.target.value }))
                                }
                                style={FONT_MONO}
                                className={INPUT_CLS}
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingTermIdx(null)}
                              className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[13px] font-semibold rounded-none"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingTerms}
                              onClick={() => handleSaveEditedTerm(idx)}
                              className="px-3 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                            >
                              {savingTerms ? "Saving…" : "Save changes"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p
                                style={FONT_HEADLINE}
                                className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                              >
                                {term.name}
                              </p>
                              <p
                                style={FONT_MONO}
                                className="text-[12px] leading-[18px] text-[#434654] dark:text-[#C3C6D7] mt-0.5"
                              >
                                {formatRange(term.start_date, term.end_date)}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none shrink-0 ${status.cls}`}
                            >
                              {status.label}
                            </span>
                          </div>

                          <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTermIdx(idx);
                                  setEditTermDraft({
                                    name: term.name || "",
                                    start_date: term.start_date || "",
                                    end_date: term.end_date || "",
                                  });
                                }}
                                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4]"
                              >
                                <Icon name="edit" style={{ fontSize: "15px" }} />
                                <span>Edit dates</span>
                              </button>
                              {selectedTerms.length > 1 && !term.is_active && (
                                <button
                                  type="button"
                                  disabled={savingTerms}
                                  onClick={() => handleRemoveTerm(idx)}
                                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#434654] hover:text-[#BA1A1A]"
                                >
                                  <Icon name="delete" style={{ fontSize: "15px" }} />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>

                            {term.is_active ? (
                              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                                Current term
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={savingTerms}
                                onClick={() => handleActivateTerm(idx)}
                                className="px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[#003CA4] dark:text-[#B4C5FF] text-[11px] font-semibold rounded-none hover:bg-[#DBE1FF]/40 disabled:opacity-60"
                              >
                                Set active
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}
      </div>

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(v) => {
          if (!v) setConfirmDelete(null);
        }}
        title="Move academic year to Recycle Bin?"
        description="This removes the academic year from the active list and moves it to Recycle Bin. Existing grade and fee records remain intact."
        loading={deleteYearMutation.isPending}
        onConfirm={() => {
          if (confirmDelete) deleteYearMutation.mutate(confirmDelete);
          setConfirmDelete(null);
        }}
      />

      <CloseAcademicYearDialog
        open={!!archiveYear}
        onClose={() => setArchiveYear(null)}
        schoolId={school?.id}
        academicYear={archiveYear}
        onCompleted={() => {
          qc.invalidateQueries({ queryKey: ["academic-years"] });
          qc.invalidateQueries({ queryKey: ["current-academic-year"] });
          qc.invalidateQueries({ queryKey: ["students"] });
          qc.invalidateQueries({ queryKey: ["school-archive"] });
        }}
      />
    </div>
  );
}
