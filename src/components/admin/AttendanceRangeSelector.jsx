import { useState, useEffect, useMemo } from "react";
import { format } from "date-fns";
import { CalendarDays, CalendarRange, Calendar } from "@/lib/icons";

/**
 * Range selector for attendance reports: Current Term, Current Session, or Custom.
 * Calls onChange({ start, end, label }) whenever the selection changes.
 *
 * Props:
 *  - academicYears: array of AcademicYear records
 *  - onChange: (range) => void  where range = { start, end, label }
 *  - initialMode: "term" | "session" | "custom" (default "term")
 */
export default function AttendanceRangeSelector({ academicYears = [], onChange, initialMode = "term" }) {
  const [mode, setMode] = useState(initialMode);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );

  // Compute the date range for the selected mode
  useEffect(() => {
    if (mode === "term" && currentYear) {
      const terms = currentYear.terms || [];
      const today = format(new Date(), "yyyy-MM-dd");
      const term =
        terms.find((t) => t.is_active) ||
        terms.find((t) => t.start_date && t.end_date && today >= t.start_date && today <= t.end_date) ||
        terms.find((t) => t.start_date && t.end_date) ||
        terms[0];
      if (term?.start_date && term?.end_date) {
        onChange({ start: term.start_date, end: term.end_date, label: `${term.name} — ${currentYear.name}` });
      } else {
        onChange(null);
      }
    } else if (mode === "session" && currentYear) {
      const terms = (currentYear.terms || []).filter((t) => t.start_date && t.end_date);
      if (terms.length > 0) {
        const starts = terms.map((t) => t.start_date).sort();
        const ends = terms.map((t) => t.end_date).sort().reverse();
        onChange({ start: starts[0], end: ends[0], label: `Session ${currentYear.name}` });
      } else {
        onChange(null);
      }
    } else if (mode === "custom") {
      if (customStart && customEnd) {
        onChange({
          start: customStart,
          end: customEnd,
          label: `${customStart} to ${customEnd}`,
        });
      } else {
        onChange(null);
      }
    }
  }, [mode, currentYear, customStart, customEnd]);

  const modes = [
    { id: "term", label: "Current Term", icon: CalendarDays },
    { id: "session", label: "Full Session", icon: CalendarRange },
    { id: "custom", label: "Custom Range", icon: Calendar },
  ];

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-xl border border-border bg-surface-sunken p-1 gap-1 flex-wrap">
        {modes.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {m.label}
            </button>
          );
        })}
      </div>

      {mode === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="h-9 w-40 rounded-lg border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <span className="text-muted-foreground text-sm">to</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="h-9 w-40 rounded-lg border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
      )}

      {mode !== "custom" && !currentYear && (
        <p className="text-sm text-amber-600">
          No academic year found. Set up academic years first.
        </p>
      )}
    </div>
  );
}