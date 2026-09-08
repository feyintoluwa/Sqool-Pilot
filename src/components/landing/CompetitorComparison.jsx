const rows = [
  { label: "Pricing model", sqool: "Flat monthly — ₦8,000 to ₦20,000", saf: "Per-student (grows with school)", edves: "Per-student + setup fee" },
  { label: "Setup", sqool: "Self-serve in minutes", saf: "Implementation team", edves: "Training required" },
  { label: "Teacher clock-in", sqool: "AI face + GPS geofence", saf: "Manual", edves: "Manual", sqoolBest: true },
  { label: "Attendance", sqool: "Geofenced, can't be faked", saf: "Paper or manual", edves: "Manual", sqoolBest: true },
  { label: "Parent portal", sqool: "Included", saf: "Add-on", edves: "Included" },
  { label: "Mobile-first", sqool: "Yes", saf: "Partial", edves: "Partial", sqoolBest: true },
  { label: "Best for", sqool: "Small to mid private schools", saf: "Mid to large schools", edves: "Large schools" },
];

function Cell({ value, best }) {
  return (
    <td className={`px-3 sm:px-4 py-3.5 text-sm align-top ${best ? "bg-primary/5" : ""}`}>
      <span className={best ? "font-semibold text-foreground" : "text-muted-foreground"}>{value}</span>
    </td>
  );
}

export default function CompetitorComparison() {
  return (
    <section id="compare" className="py-16 sm:py-20 px-4 sm:px-8 bg-background">
      <div className="max-w-5xl mx-auto">
        <div className="max-w-2xl mb-10">
          <p className="font-mono text-xs text-primary mb-3 tracking-wide">How we compare</p>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">Flat monthly pricing. No implementation team. Built mobile-first.</h2>
          <p className="mt-3 text-muted-foreground">Sqool Pilot is built for the small-to-mid private school that can't afford per-student billing or a weeks-long setup.</p>
        </div>

        <div className="rounded-xl border border-border overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className="px-3 sm:px-4 py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide"></th>
                <th className="px-3 sm:px-4 py-3.5 text-left text-sm font-bold bg-primary/5">
                  <span className="text-primary">Sqool Pilot</span>
                </th>
                <th className="px-3 sm:px-4 py-3.5 text-left text-sm font-semibold text-muted-foreground">SAFSIMS</th>
                <th className="px-3 sm:px-4 py-3.5 text-left text-sm font-semibold text-muted-foreground">Edves</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-border last:border-0">
                  <td className="px-3 sm:px-4 py-3.5 text-sm font-medium text-foreground">{r.label}</td>
                  <Cell value={r.sqool} best />
                  <Cell value={r.saf} />
                  <Cell value={r.edves} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}