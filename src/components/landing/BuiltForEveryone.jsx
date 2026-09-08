const roles = [
  {
    role: "School Administrators",
    line: "See the whole school from one dashboard.",
    points: ["Students, staff, classes and subjects in one place", "Fees, attendance and performance at a glance", "Invite teachers and sub-admins with controlled access"],
  },
  {
    role: "Teachers",
    line: "Spend less time on paperwork, more on teaching.",
    points: ["Mark attendance in seconds from your phone", "Enter CA and exam scores once, generate report cards", "See your class list and student profiles anytime"],
  },
  {
    role: "Parents",
    line: "Stay informed without chasing the school.",
    points: ["View attendance, fees and grades from a phone", "Receive notices and updates directly", "Pay fees and track outstanding balances"],
  },
];

export default function BuiltForEveryone() {
  return (
    <section className="py-16 sm:py-20 px-4 sm:px-8 bg-background">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-12">
          <p className="font-mono text-xs text-primary mb-3 tracking-wide">Built for everyone</p>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">One platform. Three tailored views.</h2>
          <p className="mt-3 text-muted-foreground">Every person in the school sees only what they need — and nothing they shouldn't.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {roles.map((r) => (
            <div key={r.role} className="rounded-xl border border-border bg-card p-6">
              <h3 className="font-bold text-lg">{r.role}</h3>
              <p className="text-sm text-muted-foreground mt-1 mb-5">{r.line}</p>
              <ul className="space-y-2.5">
                {r.points.map((p) => (
                  <li key={p} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    <span className="text-muted-foreground leading-relaxed">{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}