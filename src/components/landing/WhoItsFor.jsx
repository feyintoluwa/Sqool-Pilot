const roles = [
  {
    title: "School owners",
    desc: "Visibility into enrolment, attendance, fee collection and staff activity without waiting for a report.",
  },
  {
    title: "Administrators",
    desc: "Day-to-day school activities — classes, students, staff, calendar and notices — from one platform.",
  },
  {
    title: "Teachers",
    desc: "Attendance and scores handled on a phone, with report cards generated from what they enter.",
  },
  {
    title: "Parents",
    desc: "Their own child's attendance, results, fee balance and school notices, without chasing the office.",
  },
];

export default function WhoItsFor() {
  return (
    <section className="py-20 px-4 sm:px-8 border-t border-border bg-muted/20">
      <div className="max-w-5xl mx-auto">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">Who it's for</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
          One platform, four points of view.
        </h2>
        <p className="mt-4 text-base text-muted-foreground max-w-2xl">
          Everyone in the school reaches the same records — but only the part that concerns them.
        </p>

        <div className="mt-10 grid sm:grid-cols-2 gap-4">
          {roles.map((r) => (
            <div key={r.title} className="rounded-xl border border-border bg-card p-6">
              <h3 className="text-base font-semibold">{r.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{r.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}