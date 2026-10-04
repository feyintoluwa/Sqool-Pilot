const scattered = [
  { num: "01", label: "Student records" },
  { num: "02", label: "Attendance" },
  { num: "03", label: "Results" },
  { num: "04", label: "Fees" },
  { num: "05", label: "Teacher activity" },
  { num: "06", label: "Parent communication" },
];

const connected = [
  "Student records",
  "Attendance",
  "Results",
  "Fees",
  "Teacher activity",
  "Parent communication",
];

export default function ProblemSection() {
  return (
    <section id="problem" className="py-20 px-4 sm:px-8 border-t border-border">
      <div className="max-w-5xl mx-auto">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">The problem</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight max-w-3xl">
          School operations shouldn't live in scattered notebooks, spreadsheets and WhatsApp messages.
        </h2>
        <p className="mt-5 text-base text-muted-foreground leading-relaxed max-w-2xl">
          Every one of these records exists in most schools already. The difficulty is that each one sits somewhere else, and none of them agree with each other.
        </p>

        <div className="mt-12 grid md:grid-cols-2 gap-8 lg:gap-12">
          {/* Scattered */}
          <div>
            <p className="text-sm font-semibold text-muted-foreground mb-4">Most schools</p>
            <div className="space-y-2">
              {scattered.map((s) => (
                <div key={s.num} className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3">
                  <span className="text-xs font-mono text-muted-foreground">{s.num}</span>
                  <span className="text-sm font-medium">{s.label}</span>
                  <span className="ml-auto text-[10px] font-semibold tracking-wide text-muted-foreground border border-border rounded px-1.5 py-0.5">SEPARATE</span>
                </div>
              ))}
            </div>
          </div>

          {/* Connected */}
          <div>
            <p className="text-sm font-semibold text-primary mb-4">One platform — Sqool Pilot</p>
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              {connected.map((c) => (
                <div key={c} className="flex items-center gap-3 rounded-lg bg-card border border-border px-4 py-3">
                  <span className="text-sm font-medium">{c}</span>
                  <span className="ml-auto text-[10px] font-semibold tracking-wide text-primary">CONNECTED</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}