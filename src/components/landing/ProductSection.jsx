const features = [
  {
    num: "01",
    title: "Student Management",
    desc: "Student profiles, classes, subjects and academic years held in one record instead of several registers.",
  },
  {
    num: "02",
    title: "Attendance",
    desc: "Daily registers marked from a phone, plus geofenced clock-in for staff so attendance is recorded on site.",
  },
  {
    num: "03",
    title: "Results & Report Cards",
    desc: "Teachers enter CA and exam scores once; report cards are generated and exported as PDFs for printing.",
  },
  {
    num: "04",
    title: "School Fees",
    desc: "Fee structures, installment tracking, outstanding balances and PDF statements for parents.",
  },
  {
    num: "05",
    title: "Teacher Management",
    desc: "Staff records, invite codes, class and subject assignments, and controlled sub-admin access.",
  },
  {
    num: "06",
    title: "Parent Access",
    desc: "A parent view of attendance, results, fee balances and school notices, on a phone.",
  },
];

export default function ProductSection() {
  return (
    <section id="product" className="py-20 px-4 sm:px-8 border-t border-border">
      <div className="max-w-5xl mx-auto">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">The product</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
          Everything your school needs to stay organised.
        </h2>
        <p className="mt-4 text-base text-muted-foreground">
          Six areas of school administration, each with its own detailed page.
        </p>

        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((f) => (
            <div
              key={f.num}
              className="group rounded-xl border border-border bg-card p-6 hover:border-primary/40 transition-colors cursor-pointer"
            >
              <span className="text-xs font-mono font-semibold text-primary">{f.num}</span>
              <h3 className="mt-3 text-base font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              <span className="mt-4 inline-block text-sm font-medium text-primary group-hover:translate-x-1 transition-transform">
                →
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}