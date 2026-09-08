const pains = [
  { n: "01", pain: "Chasing fees over WhatsApp at the end of every term", fix: "Fee records, balances and automatic reminders — parents see what they owe without you messaging them one by one." },
  { n: "02", pain: "End-of-term result printing that takes days", fix: "Teachers enter CA and exam scores, Sqool Pilot generates printable report cards in minutes." },
  { n: "03", pain: "Attendance registers that go missing or get faked", fix: "Geofenced clock-in and AI face verification for staff — attendance that can't be marked from home." },
  { n: "04", pain: "Parents asking for updates you already sent", fix: "A parent portal where they see attendance, fees and grades themselves, anytime." },
  { n: "05", pain: "Three different tools that don't talk to each other", fix: "One platform — students, teachers, parents, fees and results connected, not copy-pasted." },
];

export default function WhySqool() {
  return (
    <section id="why" className="py-16 sm:py-20 px-4 sm:px-8 bg-background">
      <div className="max-w-4xl mx-auto">
        <p className="font-mono text-xs text-primary mb-3 tracking-wide">Why Sqool Pilot</p>
        <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
          The problems every Nigerian school owner already lives with.
        </h2>
        <p className="mt-3 text-muted-foreground max-w-2xl">We built Sqool Pilot around the actual daily grind — not generic school management theory.</p>

        <div className="mt-12 space-y-4">
          {pains.map((p) => (
            <div key={p.n} className="grid sm:grid-cols-12 gap-3 sm:gap-6 items-start rounded-xl border border-border bg-card p-5 sm:p-6">
              <div className="sm:col-span-1 font-mono text-sm font-semibold text-primary pt-0.5">{p.n}</div>
              <div className="sm:col-span-5">
                <p className="font-semibold text-foreground leading-snug">{p.pain}</p>
              </div>
              <div className="sm:col-span-6">
                <p className="text-sm text-muted-foreground leading-relaxed">{p.fix}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}