const principles = [
  { title: "Simplicity first", desc: "A school administrator should be able to use it without training sessions or an implementation team." },
  { title: "One place for information", desc: "Students, attendance, results, fees and staff records belong to the same school account." },
  { title: "Role-based access", desc: "Owners, administrators, teachers and parents each see the information relevant to them." },
  { title: "Real school workflows", desc: "Terms, academic years, CA and exam scoring, installment fees — shaped around how schools actually run." },
  { title: "Built for phones", desc: "Most people in a school reach it from a phone, so every view works at that size first." },
  { title: "Security-conscious", desc: "Access is scoped per role and per school, so records are not open to everyone with a login." },
];

export default function HowItsBuilt() {
  return (
    <section id="how-its-built" className="py-20 px-4 sm:px-8 border-t border-border">
      <div className="max-w-5xl mx-auto">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">How it's built</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
          Built around the realities of running a school.
        </h2>
        <p className="mt-4 text-base text-muted-foreground max-w-2xl">
          Sqool Pilot is a new product, so instead of borrowed logos and round numbers, here is what it is built on.
        </p>

        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {principles.map((p) => (
            <div key={p.title} className="border border-border bg-card p-6">
              <h3 className="text-base font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}