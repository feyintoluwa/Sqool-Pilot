import { format } from "date-fns";
import { ChevronLeft, ChevronRight, Calendar, CalendarDays, CalendarRange } from "@/lib/icons";

/**
 * Segmented control for switching between Daily / Month / Term archive modes,
 * plus the period selector appropriate to each mode.
 *
 * Props:
 *  - mode: "daily" | "month" | "term"
 *  - setMode
 *  - date / setDate           (daily mode, "yyyy-MM-dd")
 *  - monthYear / setMonthYear (month mode, "yyyy-MM")
 *  - termKey / setTermKey     (term mode, key into allTerms)
 *  - allTerms                 (flattened list of terms from academic years)
 */
export default function AttendanceArchiveToolbar({
  mode,
  setMode,
  date,
  setDate,
  monthYear,
  setMonthYear,
  termKey,
  setTermKey,
  allTerms,
}) {
  const shiftMonth = (delta) => {
    const [y, m] = monthYear.split("-").map(Number);
    const d = new Date(y, m - 1, 1);
    d.setMonth(d.getMonth() + delta);
    setMonthYear(format(d, "yyyy-MM"));
  };

  const modes = [
    { id: "daily", label: "Daily", icon: Calendar },
    { id: "month", label: "Month", icon: CalendarDays },
    { id: "term", label: "Term", icon: CalendarRange },
  ];

  return (
    <div className="flex flex-col sm:flex-row gap-4 mb-6 items-start sm:items-center justify-between">
      {/* Mode toggle */}
      <div className="inline-flex rounded-xl border border-border bg-surface-sunken p-1 gap-1">
        {modes.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`px-3 sm:px-4 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Period selector */}
      <div className="flex items-center gap-2">
        {mode === "daily" && (
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 w-44 rounded-xl border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        )}

        {mode === "month" && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => shiftMonth(-1)}
              className="h-10 w-10 rounded-xl border border-border bg-card flex items-center justify-center hover:bg-accent transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={monthYear}
              onChange={(e) => setMonthYear(e.target.value)}
              className="h-10 w-40 rounded-xl border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <button
              onClick={() => shiftMonth(1)}
              className="h-10 w-10 rounded-xl border border-border bg-card flex items-center justify-center hover:bg-accent transition-colors"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {mode === "term" && (
          <select
            value={termKey || ""}
            onChange={(e) => setTermKey(e.target.value)}
            className="h-10 w-56 rounded-xl border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="" disabled>
              Select a term…
            </option>
            {allTerms.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}