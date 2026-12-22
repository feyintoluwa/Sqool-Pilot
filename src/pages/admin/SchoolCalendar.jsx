import { useState, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  parseISO,
  addMonths,
  subMonths,
} from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/lib/AuthContext";
import { archiveAndDelete } from "@/lib/recycleBin";
import { classifyDate, DAY_STATUS } from "@/lib/schoolCalendar";
import Icon from "@/components/ui/icon";
import { Loader2 } from "@/lib/icons";
import PageSkeleton from "@/components/shared/PageSkeleton";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import CalendarDayDetail from "@/components/admin/CalendarDayDetail";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";

const EVENT_TYPES = {
  school_event: { label: "School Event", bucket: "event", closesSchool: false },
  exam: { label: "Exam Period", bucket: "academic", closesSchool: false },
  pta_meeting: { label: "PTA Meeting", bucket: "event", closesSchool: false },
  school_holiday: { label: "School Holiday", bucket: "holiday", closesSchool: true },
  mid_term_break: { label: "Mid-Term Break", bucket: "holiday", closesSchool: true },
  emergency_closure: { label: "Emergency Closure", bucket: "closure", closesSchool: true },
  holiday: { label: "Holiday", bucket: "holiday", closesSchool: true },
  other: { label: "Other", bucket: "event", closesSchool: false },
};

function getItemStyle(item) {
  if (item.kind === "holiday" || EVENT_TYPES[item.type]?.bucket === "holiday") {
    return {
      tile: "border-[#15803D] bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]",
      badge: "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]",
      label: item.kind === "holiday" ? "Holiday" : EVENT_TYPES[item.type]?.label || "Holiday",
      filterKey: "holiday",
    };
  }
  if (EVENT_TYPES[item.type]?.bucket === "closure") {
    return {
      tile: "border-[#BA1A1A] bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]",
      badge: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]",
      label: "Closure",
      filterKey: "holiday",
    };
  }
  if (EVENT_TYPES[item.type]?.bucket === "academic") {
    return {
      tile: "border-[#D97706] bg-[#FEF3C7]/60 text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]",
      badge: "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]",
      label: "Academic",
      filterKey: "event",
    };
  }
  return {
    tile: "border-[#0A52D4] bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
    badge: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
    label: EVENT_TYPES[item.type]?.label || "Event",
    filterKey: "event",
  };
}

export default function SchoolCalendar() {
  const outletCtx = useOutletContext() || {};
  const { school, currentYear, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const { calendarData, holidays } = useSchoolCalendar();
  const { subscription, canUse } = useSubscription(school?.id);
  const isCalendarLocked = !canUse("schoolCalendar");
  const qc = useQueryClient();

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [importYear, setImportYear] = useState(() => String(new Date().getFullYear()));
  const [importingHolidays, setImportingHolidays] = useState(false);
  const [upcomingFilter, setUpcomingFilter] = useState("all"); // "all" | "holiday"
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [showUpgrade, setShowUpgrade] = useState(false);

  const [form, setForm] = useState({
    title: "",
    date: format(new Date(), "yyyy-MM-dd"),
    end_date: "",
    type: "school_event",
    target_level: "all",
    is_school_open: true,
    description: "",
  });
  const isMultiLevel = school?.school_type === "nursery_primary_secondary";

  const { data: events = [] } = useQuery({
    queryKey: ["calendar-events", school?.id],
    queryFn: () =>
      school
        ? base44.entities.CalendarEvent.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r.items || []
          )
        : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.CalendarEvent.create({ ...data, school_id: school.id }),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ["calendar-events"] });
      qc.invalidateQueries({ queryKey: ["school-calendar"] });
      setShowAddForm(false);
      setForm({
        title: "",
        date: format(new Date(), "yyyy-MM-dd"),
        end_date: "",
        type: "school_event",
        target_level: "all",
        is_school_open: true,
        description: "",
      });
      toast.success(`Added "${vars.title}"`);
    },
    onError: (err) => toast.error(err?.message || "Could not save calendar event."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = events.find((e) => e.id === id);
      if (!record) throw new Error("Event not found");
      await archiveAndDelete("CalendarEvent", record, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["calendar-events"] });
      qc.invalidateQueries({ queryKey: ["school-calendar"] });
      toast.success("Event moved to Recycle Bin");
    },
    onError: (err) => toast.error(err?.message || "Could not remove event."),
  });

  const handleTypeChange = (type) => {
    const closesSchool = EVENT_TYPES[type]?.closesSchool;
    setForm((f) => ({ ...f, type, is_school_open: !closesSchool }));
  };

  const handleImportHolidays = async () => {
    if (!school?.id) return;
    setImportingHolidays(true);
    try {
      const yearNum = Number(importYear) || new Date().getFullYear();
      const response = await base44.functions.invoke("importNigerianHolidays", {
        year: yearNum,
        school_id: school.id,
      });
      const data = response?.data || response || {};
      qc.invalidateQueries({ queryKey: ["public-holidays"] });
      qc.invalidateQueries({ queryKey: ["school-calendar"] });
      toast.success(
        `Imported ${data.created || 0} new, updated ${data.updated || 0} public holidays`
      );
      setShowImportForm(false);
    } catch {
      toast.error("Failed to import holidays. Please try again.");
    } finally {
      setImportingHolidays(false);
    }
  };

  // Full 7-column calendar grid including leading/trailing overflow days
  const calendarDays = useMemo(() => {
    const mStart = startOfMonth(currentMonth);
    const mEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(mStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(mEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentMonth]);

  const getDayInfo = (day) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const classification = classifyDate(dateStr, calendarData);
    const dayEvents = events.filter((e) => {
      try {
        const start = parseISO(e.date);
        const end = e.end_date ? parseISO(e.end_date) : start;
        return day >= start && day <= end;
      } catch {
        return false;
      }
    });
    const dayHoliday = holidays.find((h) => h.date === dateStr);
    const override = (calendarData.overrides || []).find((o) => o.date === dateStr);
    return { dateStr, classification, dayEvents, dayHoliday, override };
  };

  const upcomingItems = useMemo(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const eventItems = events
      .filter((e) => (e.end_date || e.date || "") >= todayStr)
      .map((e) => ({ ...e, kind: "event", sortDate: e.date }));
    const holidayItems = holidays
      .filter((h) => (h.date || "") >= todayStr)
      .map((h) => ({
        ...h,
        kind: "holiday",
        sortDate: h.date,
        title: h.name,
        type: "public_holiday",
      }));
    const combined = [...eventItems, ...holidayItems].sort((a, b) =>
      String(a.sortDate || "").localeCompare(String(b.sortDate || ""))
    );
    if (upcomingFilter === "holiday") {
      return combined
        .filter((item) => getItemStyle(item).filterKey === "holiday")
        .slice(0, 15);
    }
    return combined.slice(0, 15);
  }, [events, holidays, upcomingFilter]);

  if (schoolLoading) {
    return <PageSkeleton variant="band" />;
  }

  const schoolName = school?.name || "Sqool Pilot";
  const currentYearNum = new Date().getFullYear();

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
            {currentYear?.name ? `${currentYear.name} · ` : ""}
            {format(currentMonth, "MMMM yyyy")}
          </span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white"
          >
            School calendar
          </h1>
        </div>
      </header>

      <div className="flex-1 w-full max-w-5xl lg:px-6 lg:pt-4 flex flex-col gap-3">
        {/* Section 1: Action Bar (Add Event & Import Holidays) */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (isCalendarLocked) {
                  setShowUpgrade(true);
                  return;
                }
                setShowImportForm(false);
                setShowAddForm((v) => !v);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
            >
              <Icon
                name={isCalendarLocked ? "lock" : showAddForm ? "close" : "add"}
                style={{ fontSize: "18px" }}
              />
              <span>{isCalendarLocked ? "Upgrade to add" : showAddForm ? "Close form" : "Add event"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setShowImportForm((v) => !v);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
            >
              <Icon name="download" style={{ fontSize: "18px" }} />
              <span>Import holidays</span>
            </button>
          </div>

          {/* Inline Add Event Form */}
          {showAddForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!form.title.trim() || !form.date) return;
                createMutation.mutate({
                  ...form,
                  title: form.title.trim(),
                  end_date: form.end_date || undefined,
                });
              }}
              className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-3"
            >
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                NEW CALENDAR EVENT
              </span>

              <div className="flex flex-col gap-1">
                <label htmlFor="event-title-input" className={LABEL_CLS}>
                  EVENT TITLE *
                </label>
                <input
                  id="event-title-input"
                  type="text"
                  required
                  placeholder="e.g. Mid-term Break or PTA Meeting"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="event-date-input" className={LABEL_CLS}>
                    START DATE *
                  </label>
                  <input
                    id="event-date-input"
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="event-end-date-input" className={LABEL_CLS}>
                    END DATE (OPT.)
                  </label>
                  <input
                    id="event-end-date-input"
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="event-type-select" className={LABEL_CLS}>
                    CATEGORY
                  </label>
                  <select
                    id="event-type-select"
                    value={form.type}
                    onChange={(e) => handleTypeChange(e.target.value)}
                    className={INPUT_CLS}
                  >
                    {Object.entries(EVENT_TYPES).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isMultiLevel && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="event-level-select" className={LABEL_CLS}>
                    CAMPUS / LEVEL
                  </label>
                  <select
                    id="event-level-select"
                    value={form.target_level || "all"}
                    onChange={(e) => setForm((f) => ({ ...f, target_level: e.target.value }))}
                    className={INPUT_CLS}
                  >
                    <option value="all">All Campuses (Primary &amp; Secondary)</option>
                    <option value="primary">Primary Only</option>
                    <option value="secondary">Secondary Only</option>
                  </select>
                </div>
              )}

              <label className="flex items-center justify-between gap-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3 cursor-pointer">
                <div>
                  <p className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    School is open on this date
                  </p>
                  <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                    Uncheck to mark campus closed and automatically exclude from attendance calculations.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.is_school_open}
                  onChange={(e) => setForm((f) => ({ ...f, is_school_open: e.target.checked }))}
                  className="w-5 h-5 text-[#0A52D4] border-[#C3C6D7] rounded-none focus:ring-0 shrink-0"
                />
              </label>

              <div className="flex flex-col gap-1">
                <label htmlFor="event-desc-input" className={LABEL_CLS}>
                  NOTES (OPTIONAL)
                </label>
                <textarea
                  id="event-desc-input"
                  rows={2}
                  placeholder="Optional details or schedule notes…"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className={`${INPUT_CLS} resize-none`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[14px] font-semibold rounded-none hover:bg-[#EDEDF8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || !form.title.trim() || !form.date}
                  className="px-3 py-2 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                >
                  {createMutation.isPending ? "Saving…" : "Save event"}
                </button>
              </div>
            </form>
          )}

          {/* Inline Import Public Holidays Form */}
          {showImportForm && (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-2.5">
              <span className={LABEL_CLS}>IMPORT PUBLIC HOLIDAYS</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="holiday-region" className={LABEL_CLS}>
                    CALENDAR FEED
                  </label>
                  <div className={`${INPUT_CLS} flex items-center text-[13px]`}>
                    Nigeria · National Public Holidays
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="holiday-year" className={LABEL_CLS}>
                    YEAR
                  </label>
                  <select
                    id="holiday-year"
                    value={importYear}
                    onChange={(e) => setImportYear(e.target.value)}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  >
                    {[currentYearNum - 1, currentYearNum, currentYearNum + 1].map((yr) => (
                      <option key={yr} value={String(yr)}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Imported public holidays automatically mark the school closed and exclude those days from attendance calculations.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={importingHolidays}
                  onClick={() => setShowImportForm(false)}
                  className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[14px] font-semibold rounded-none hover:bg-[#EDEDF8]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importingHolidays}
                  onClick={handleImportHolidays}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                >
                  {importingHolidays ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{importingHolidays ? "Importing…" : `Import ${importYear} holidays`}</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Section 2: Current Month Calendar */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              style={FONT_HEADLINE}
              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
            >
              {format(currentMonth, "MMMM yyyy")}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
                className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex items-center justify-center text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#EDEDF8] rounded-none"
              >
                <Icon name="chevron_left" style={{ fontSize: "18px" }} />
              </button>
              <button
                type="button"
                onClick={() => setCurrentMonth(new Date())}
                className="px-2.5 h-8 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[11px] font-semibold uppercase tracking-[0.5px] text-[#003CA4] dark:text-[#B4C5FF] hover:bg-[#DBE1FF]/40 rounded-none"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex items-center justify-center text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#EDEDF8] rounded-none"
              >
                <Icon name="chevron_right" style={{ fontSize: "18px" }} />
              </button>
            </div>
          </div>

          {/* 7-Column Hairline Calendar Grid */}
          <div className="border border-[#C3C6D7] dark:border-[#434654]">
            <div className="grid grid-cols-7 border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-center">
              {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                <span
                  key={d}
                  className="py-1.5 text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]"
                >
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 text-center">
              {calendarDays.map((day, idx) => {
                const { dateStr, classification, dayEvents, dayHoliday, override } = getDayInfo(day);
                const inMonth = isSameMonth(day, currentMonth);
                const isToday = isSameDay(day, new Date());
                const status = classification.status;

                const isHolidayLike =
                  !!dayHoliday ||
                  status === DAY_STATUS.PUBLIC_HOLIDAY ||
                  status === DAY_STATUS.SCHOOL_HOLIDAY ||
                  status === DAY_STATUS.SCHOOL_BREAK;
                const isClosure = status === DAY_STATUS.SCHOOL_CLOSURE;
                const hasExam = dayEvents.some((e) => e.type === "exam");
                const hasEvent = dayEvents.length > 0;

                let cellBg = inMonth
                  ? "bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED]"
                  : "bg-[#F3F3FE] dark:bg-[#11131B] text-[#737686] dark:text-[#8D90A0]";

                if (isToday) {
                  cellBg = "bg-[#0A52D4] text-white";
                } else if (isClosure) {
                  cellBg = "bg-[#FFDAD6]/60 dark:bg-[#93000A]/40 text-[#93000A] dark:text-[#FFB4AB]";
                } else if (isHolidayLike) {
                  cellBg = "bg-[#DCFCE7]/70 dark:bg-[#14532D]/40 text-[#14532D] dark:text-[#86EFAC]";
                } else if (hasExam) {
                  cellBg = "bg-[#FEF3C7]/60 dark:bg-[#78350F]/40 text-[#78350F] dark:text-[#FDE68A]";
                } else if (status === DAY_STATUS.WEEKEND && inMonth) {
                  cellBg = "bg-[#F3F3FE]/70 dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7]";
                }

                const barColor = isToday
                  ? "bg-white"
                  : isClosure
                    ? "bg-[#BA1A1A]"
                    : isHolidayLike
                      ? "bg-[#15803D]"
                      : hasExam
                        ? "bg-[#D97706]"
                        : hasEvent
                          ? "bg-[#0A52D4]"
                          : null;

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDay({ dateStr, classification, override })}
                    className={`h-12 lg:h-14 p-1 flex flex-col items-center justify-between border-b border-r border-[#C3C6D7] dark:border-[#434654] ${
                      (idx + 1) % 7 === 0 ? "border-r-0" : ""
                    } hover:opacity-90 transition-opacity rounded-none ${cellBg}`}
                    title={dayHoliday?.name || dayEvents[0]?.title || dateStr}
                  >
                    <span
                      style={FONT_MONO}
                      className="text-[13px] leading-[18px] font-semibold tabular-nums"
                    >
                      {format(day, "d")}
                    </span>
                    <div className="flex items-center gap-0.5 min-h-[4px]">
                      {barColor && <span className={`w-3.5 h-1 ${barColor}`} />}
                      {override && !isToday && (
                        <span className="w-1.5 h-1.5 bg-[#0A52D4]" title="Admin override" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#0A52D4] inline-block" />
              <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Event</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#15803D] inline-block" />
              <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Holiday / Break</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#D97706] inline-block" />
              <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Exam / Academic</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#BA1A1A] inline-block" />
              <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Closure</span>
            </div>
          </div>
        </section>

        {/* Section 3: Upcoming Events & Holidays */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className={LABEL_CLS}>UPCOMING EVENTS &amp; HOLIDAYS</span>
            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654]">
              <button
                type="button"
                onClick={() => setUpcomingFilter("all")}
                className={`px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.5px] rounded-none ${
                  upcomingFilter === "all"
                    ? "bg-[#0A52D4] text-white"
                    : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7]"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setUpcomingFilter("holiday")}
                className={`px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.5px] border-l border-[#C3C6D7] dark:border-[#434654] rounded-none ${
                  upcomingFilter === "holiday"
                    ? "bg-[#0A52D4] text-white"
                    : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7]"
                }`}
              >
                Holidays
              </button>
            </div>
          </div>

          {upcomingItems.length === 0 ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
              No upcoming {upcomingFilter === "holiday" ? "holidays or closures" : "events or holidays"} scheduled.
            </div>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {upcomingItems.map((item) => {
                const st = getItemStyle(item);
                let mon = "—";
                let dayNum = "--";
                try {
                  const parsed = parseISO(item.sortDate);
                  mon = format(parsed, "MMM").toUpperCase();
                  dayNum = format(parsed, "dd");
                } catch {
                  /* ignore */
                }
                const subtitleParts = [];
                if (item.end_date && item.end_date !== item.date) {
                  try {
                    subtitleParts.push(
                      `${format(parseISO(item.date), "MMM d")} – ${format(parseISO(item.end_date), "MMM d")}`
                    );
                  } catch {
                    /* ignore */
                  }
                }
                if (item.kind === "holiday" || item.is_school_open === false) {
                  subtitleParts.push("Campus closed");
                }
                if (item.description) {
                  subtitleParts.push(item.description);
                }

                return (
                  <div
                    key={item.id || `${item.kind}-${item.sortDate}-${item.title}`}
                    className="p-3 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className={`w-11 py-1 border text-center shrink-0 rounded-none ${st.tile}`}>
                        <span className="block text-[10px] leading-[13px] tracking-[0.5px] font-semibold uppercase">
                          {mon}
                        </span>
                        <span
                          style={FONT_MONO}
                          className="block text-[13px] leading-[18px] font-semibold tabular-nums"
                        >
                          {dayNum}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          style={FONT_HEADLINE}
                          className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                        >
                          {item.title}
                        </p>
                        <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-0.5 truncate">
                          {subtitleParts.length > 0
                            ? subtitleParts.join(" · ")
                            : item.kind === "holiday"
                              ? "Public holiday · No classes"
                              : "Scheduled school activity"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.target_level && item.target_level !== "all" && (
                        <span className="px-2 py-0.5 text-[10px] leading-[14px] tracking-[0.5px] uppercase font-semibold rounded-none border border-[#0A52D4]/40 text-[#0A52D4] dark:text-[#B4C5FF]">
                          {item.target_level}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 text-[10px] leading-[14px] tracking-[0.5px] uppercase font-semibold rounded-none ${st.badge}`}
                      >
                        {st.label}
                      </span>
                      {item.kind === "event" && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="w-7 h-7 border border-[#C3C6D7] dark:border-[#434654] text-[#434654] hover:text-[#BA1A1A] hover:border-[#BA1A1A]/50 flex items-center justify-center rounded-none"
                        >
                          <Icon name="delete" style={{ fontSize: "15px" }} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => {
          if (!o) setConfirmDelete(null);
        }}
        onConfirm={() => {
          deleteMutation.mutate(confirmDelete);
          setConfirmDelete(null);
        }}
        loading={deleteMutation.isPending}
      />

      <CalendarDayDetail
        dateStr={selectedDay?.dateStr}
        classification={selectedDay?.classification}
        existingOverride={selectedDay?.override}
        schoolId={school?.id}
        open={!!selectedDay}
        onOpenChange={(o) => !o && setSelectedDay(null)}
      />

      <UpgradeModal
        open={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        featureKey="schoolCalendar"
        currentPlan={subscription?.current_plan}
      />
    </div>
  );
}
