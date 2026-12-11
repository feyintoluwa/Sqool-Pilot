import { eachDayOfInterval, parseISO, format, getDay } from "date-fns";

// ── Day status constants ──────────────────────────────────────────────────

export const DAY_STATUS = {
  SCHOOL_DAY: "school_day",
  WEEKEND: "weekend",
  PUBLIC_HOLIDAY: "public_holiday",
  SCHOOL_HOLIDAY: "school_holiday",
  SCHOOL_BREAK: "school_break",
  SCHOOL_CLOSURE: "school_closure",
  SCHOOL_EVENT: "school_event",
  OVERRIDE_OPEN: "override_open",
  OVERRIDE_CLOSED: "override_closed",
};

// CalendarEvent type → day status
const EVENT_TYPE_TO_STATUS = {
  holiday: DAY_STATUS.SCHOOL_HOLIDAY,
  school_holiday: DAY_STATUS.SCHOOL_HOLIDAY,
  mid_term_break: DAY_STATUS.SCHOOL_BREAK,
  emergency_closure: DAY_STATUS.SCHOOL_CLOSURE,
  exam: DAY_STATUS.SCHOOL_EVENT,
  pta_meeting: DAY_STATUS.SCHOOL_EVENT,
  school_event: DAY_STATUS.SCHOOL_EVENT,
  other: DAY_STATUS.SCHOOL_EVENT,
};

// CalendarEvent types that mean school is closed
const EVENT_TYPE_CLOSED = {
  holiday: true,
  school_holiday: true,
  mid_term_break: true,
  emergency_closure: true,
  exam: false,
  pta_meeting: false,
  school_event: false,
  other: false,
};

// ── Core classification ────────────────────────────────────────────────────

/**
 * Classify a single date against the school calendar data.
 *
 * @param {string} dateStr — "yyyy-MM-dd"
 * @param {{ holidays?: array, events?: array, overrides?: array }} calendarData
 * @returns {{ status: string, isExpectedSchoolDay: boolean, label: string, source: string }}
 */
export function classifyDate(dateStr, calendarData) {
  const { holidays = [], events = [], overrides = [] } = calendarData || {};

  // 1. Admin override — highest priority
  const override = overrides.find((o) => o.date === dateStr);
  if (override) {
    if (override.operating_status === "open") {
      return {
        status: DAY_STATUS.OVERRIDE_OPEN,
        isExpectedSchoolDay: true,
        label: override.reason || "Open (Admin Override)",
        source: "override",
      };
    }
    return {
      status: DAY_STATUS.OVERRIDE_CLOSED,
      isExpectedSchoolDay: false,
      label: override.reason || "Closed (Admin Override)",
      source: "override",
    };
  }

  // 2. Public holiday
  const holiday = holidays.find((h) => h.date === dateStr);
  if (holiday) {
    return {
      status: DAY_STATUS.PUBLIC_HOLIDAY,
      isExpectedSchoolDay: false,
      label: holiday.name,
      source: "public_holiday",
    };
  }

  // 3. Calendar events — check date ranges
  let dayEvents = [];
  try {
    dayEvents = events.filter((e) => {
      const start = parseISO(e.date);
      const end = e.end_date ? parseISO(e.end_date) : start;
      const target = parseISO(dateStr);
      return target >= start && target <= end;
    });
  } catch {
    dayEvents = events.filter((e) => e.date === dateStr);
  }

  // Closure event (school is closed)
  const closureEvent = dayEvents.find(
    (e) => e.is_school_open === false || (e.is_school_open == null && EVENT_TYPE_CLOSED[e.type])
  );
  if (closureEvent) {
    const mappedStatus = EVENT_TYPE_TO_STATUS[closureEvent.type];
    const status =
      mappedStatus && mappedStatus !== DAY_STATUS.SCHOOL_EVENT
        ? mappedStatus
        : DAY_STATUS.SCHOOL_CLOSURE;
    return {
      status,
      isExpectedSchoolDay: false,
      label: closureEvent.title || "School Closed",
      source: "calendar_event",
    };
  }

  // 4. Weekend (Saturday = 6, Sunday = 0)
  try {
    const day = getDay(parseISO(dateStr));
    if (day === 0 || day === 6) {
      return {
        status: DAY_STATUS.WEEKEND,
        isExpectedSchoolDay: false,
        label: "Weekend",
        source: "weekend",
      };
    }
  } catch {
    // fall through
  }

  // 5. Open event (school is open, but there's an event)
  const openEvent = dayEvents.find(
    (e) => e.is_school_open === true || (e.is_school_open == null && !EVENT_TYPE_CLOSED[e.type])
  );
  if (openEvent) {
    return {
      status: DAY_STATUS.SCHOOL_EVENT,
      isExpectedSchoolDay: true,
      label: openEvent.title,
      source: "calendar_event",
    };
  }

  // 6. Default: school day
  return {
    status: DAY_STATUS.SCHOOL_DAY,
    isExpectedSchoolDay: true,
    label: "School Day",
    source: "default",
  };
}

/**
 * Get all expected school days in a date range (inclusive).
 * @returns {string[]} Array of "yyyy-MM-dd" strings
 */
export function getExpectedSchoolDays(startDate, endDate, calendarData) {
  if (!startDate || !endDate) return [];
  try {
    const days = eachDayOfInterval({
      start: parseISO(startDate),
      end: parseISO(endDate),
    });
    return days
      .map((d) => format(d, "yyyy-MM-dd"))
      .filter((dateStr) => classifyDate(dateStr, calendarData).isExpectedSchoolDay);
  } catch {
    return [];
  }
}

/**
 * Classify all dates in a range (inclusive).
 * @returns {Map<string, { status, isExpectedSchoolDay, label, source }>}
 */
export function classifyDateRange(startDate, endDate, calendarData) {
  if (!startDate || !endDate) return new Map();
  try {
    const days = eachDayOfInterval({
      start: parseISO(startDate),
      end: parseISO(endDate),
    });
    const map = new Map();
    for (const d of days) {
      const dateStr = format(d, "yyyy-MM-dd");
      map.set(dateStr, classifyDate(dateStr, calendarData));
    }
    return map;
  } catch {
    return new Map();
  }
}

/**
 * Count non-school days by category in a date range.
 * @returns {{ weekends: number, publicHolidays: number, schoolHolidays: number, schoolBreaks: number, schoolClosures: number, totalNonSchoolDays: number }}
 */
export function countNonSchoolDays(startDate, endDate, calendarData) {
  const classifications = classifyDateRange(startDate, endDate, calendarData);
  const counts = {
    weekends: 0,
    publicHolidays: 0,
    schoolHolidays: 0,
    schoolBreaks: 0,
    schoolClosures: 0,
    totalNonSchoolDays: 0,
  };
  for (const { status, isExpectedSchoolDay } of classifications.values()) {
    if (!isExpectedSchoolDay) {
      counts.totalNonSchoolDays++;
      switch (status) {
        case DAY_STATUS.WEEKEND:
          counts.weekends++;
          break;
        case DAY_STATUS.PUBLIC_HOLIDAY:
          counts.publicHolidays++;
          break;
        case DAY_STATUS.SCHOOL_HOLIDAY:
          counts.schoolHolidays++;
          break;
        case DAY_STATUS.SCHOOL_BREAK:
          counts.schoolBreaks++;
          break;
        case DAY_STATUS.SCHOOL_CLOSURE:
        case DAY_STATUS.OVERRIDE_CLOSED:
          counts.schoolClosures++;
          break;
      }
    }
  }
  return counts;
}

/**
 * Return true if the date is closed (holiday, closure event, override closed, or weekend).
 */
export function isSchoolClosed(dateStr, calendarData) {
  if (!dateStr) return false;
  return !classifyDate(dateStr, calendarData).isExpectedSchoolDay;
}

/**
 * Exclude attendance records falling on closed school days / holidays / weekends.
 */
export function filterExpectedSchoolDayRecords(records, calendarData) {
  if (!Array.isArray(records) || records.length === 0) return [];
  const cache = new Map();
  return records.filter((r) => {
    if (!r?.date) return true;
    if (!cache.has(r.date)) {
      cache.set(r.date, classifyDate(r.date, calendarData).isExpectedSchoolDay);
    }
    return cache.get(r.date);
  });
}

/**
 * Human-readable closed label for UI banners and badges.
 */
export function getClosedLabel(classification) {
  if (!classification || classification.isExpectedSchoolDay) return "";
  if (classification.status === DAY_STATUS.PUBLIC_HOLIDAY) {
    return classification.label ? `Holiday — ${classification.label}` : "Public Holiday";
  }
  if (classification.status === DAY_STATUS.WEEKEND) {
    return "Weekend (School Closed)";
  }
  return classification.label ? `Closed — ${classification.label}` : "School Closed";
}

// ── Display helpers ───────────────────────────────────────────────────────

export const STATUS_LABELS = {
  [DAY_STATUS.SCHOOL_DAY]: "School Day",
  [DAY_STATUS.WEEKEND]: "Weekend",
  [DAY_STATUS.PUBLIC_HOLIDAY]: "Public Holiday",
  [DAY_STATUS.SCHOOL_HOLIDAY]: "School Holiday",
  [DAY_STATUS.SCHOOL_BREAK]: "School Break",
  [DAY_STATUS.SCHOOL_CLOSURE]: "School Closure",
  [DAY_STATUS.SCHOOL_EVENT]: "School Event",
  [DAY_STATUS.OVERRIDE_OPEN]: "Open (Override)",
  [DAY_STATUS.OVERRIDE_CLOSED]: "Closed (Override)",
};

export const STATUS_COLORS = {
  [DAY_STATUS.SCHOOL_DAY]: "bg-emerald-50 text-emerald-700 border-emerald-200",
  [DAY_STATUS.WEEKEND]: "bg-slate-100 text-slate-500 border-slate-200",
  [DAY_STATUS.PUBLIC_HOLIDAY]: "bg-red-50 text-red-700 border-red-200",
  [DAY_STATUS.SCHOOL_HOLIDAY]: "bg-orange-50 text-orange-700 border-orange-200",
  [DAY_STATUS.SCHOOL_BREAK]: "bg-amber-50 text-amber-700 border-amber-200",
  [DAY_STATUS.SCHOOL_CLOSURE]: "bg-red-50 text-red-700 border-red-200",
  [DAY_STATUS.SCHOOL_EVENT]: "bg-primary-tint text-primary-deep border-primary-tint-strong",
  [DAY_STATUS.OVERRIDE_OPEN]: "bg-emerald-50 text-emerald-700 border-emerald-300 ring-1 ring-emerald-300",
  [DAY_STATUS.OVERRIDE_CLOSED]: "bg-red-50 text-red-700 border-red-300 ring-1 ring-red-300",
};

export const STATUS_DOT_COLORS = {
  [DAY_STATUS.SCHOOL_DAY]: "bg-emerald-400",
  [DAY_STATUS.WEEKEND]: "bg-slate-300",
  [DAY_STATUS.PUBLIC_HOLIDAY]: "bg-red-400",
  [DAY_STATUS.SCHOOL_HOLIDAY]: "bg-orange-400",
  [DAY_STATUS.SCHOOL_BREAK]: "bg-amber-400",
  [DAY_STATUS.SCHOOL_CLOSURE]: "bg-red-500",
  [DAY_STATUS.SCHOOL_EVENT]: "bg-primary",
  [DAY_STATUS.OVERRIDE_OPEN]: "bg-emerald-500 ring-2 ring-emerald-200",
  [DAY_STATUS.OVERRIDE_CLOSED]: "bg-red-500 ring-2 ring-red-200",
};