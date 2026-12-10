import { Link } from "react-router-dom";
import { format, subDays, isWeekend } from "date-fns";
import { ArrowRight } from "@/lib/icons";

// Presentational only: all numbers are computed by the Dashboard page from its existing queries.

export function AdminHero({ schoolName, staffIn, staffTotal, studentsPresent, studentsMarked }) {
  const items = [
    { label: "Staff in", value: staffIn, hint: `of ${staffTotal}` },
    { label: "Students in", value: studentsPresent, hint: `of ${studentsMarked} marked` },
  ];
  return (
    <section className="bg-[#0A52D4] text-white mb-6 -mx-4 sm:mx-0 px-4 py-5 sm:px-6 flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
          {schoolName || "School"} · Administration
        </span>
        <span className="text-sm text-white/90">{format(new Date(), "EEEE, d MMMM")}</span>
      </div>
      <div className="grid grid-cols-2 border border-white/30 divide-x divide-white/30">
        {items.map((i) => (
          <div key={i.label} className="p-3 flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-white/80">{i.label}</span>
            <span className="text-2xl font-bold font-mono tabular-nums leading-none">{i.value}</span>
            <span className="text-xs text-white/80">{i.hint}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AttendanceClassesSection({ attendance, classCount, classesWithTeacher, studentsPresent, studentsMarked }) {
  // Last 5 weekdays, newest last
  const days = [];
  let d = new Date();
  while (days.length < 5) {
    if (!isWeekend(d)) days.unshift(new Date(d));
    d = subDays(d, 1);
  }
  const bars = days.map((day) => {
    const key = format(day, "yyyy-MM-dd");
    const rows = attendance.filter((a) => a.date === key);
    const present = rows.filter((a) => ["present", "late"].includes(a.status)).length;
    return { key, label: format(day, "EEEEE"), rate: rows.length ? Math.round((present / rows.length) * 100) : null };
  });
  const last = bars[bars.length - 1];

  return (
    <section className="bg-card border border-border mb-6 p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Students &amp; coverage</span>
          <h2 className="text-lg font-bold">Attendance &amp; classes</h2>
        </div>
        <span className="text-lg font-bold font-mono tabular-nums text-[#0A52D4]">
          {last.rate !== null ? `${last.rate}%` : "—"}
        </span>
      </div>

      <div className="grid grid-cols-2 border border-border divide-x divide-border">
        <div className="p-3 flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Students in</span>
          <span className="font-semibold font-mono tabular-nums">
            {studentsPresent} <span className="text-xs font-normal text-muted-foreground">of {studentsMarked}</span>
          </span>
        </div>
        <div className="p-3 flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Class coverage</span>
          <span className="font-semibold font-mono tabular-nums">
            {classesWithTeacher}/{classCount} <span className="text-xs font-normal text-muted-foreground">with teacher</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-3 items-end" aria-label="Weekly student attendance">
        {bars.map((b, i) => (
          <div key={b.key} className="flex flex-col items-center gap-1">
            <div className="w-full h-16 flex items-end justify-center">
              <div
                className={`w-6 ${i === bars.length - 1 ? "bg-[#0A52D4]" : "bg-[#DBE1FF]"}`}
                style={{ height: `${b.rate === null ? 0 : Math.max(b.rate, 4)}%` }}
                title={b.rate === null ? "No data" : `${b.rate}%`}
              />
            </div>
            <span className="text-xs text-muted-foreground">{b.label}</span>
          </div>
        ))}
      </div>

      <Link to="/admin/attendance" className="flex items-center justify-between text-sm font-semibold text-[#0A52D4] hover:underline">
        View attendance <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
