const steps = [
  { num: "01", title: "Set up your school", desc: "Create your school profile, academic year, classes and subjects." },
  { num: "02", title: "Add your people", desc: "Invite teachers and sub-admins, then add students to their classes." },
  { num: "03", title: "Manage daily operations", desc: "Mark attendance, enter scores, record fees and publish notices." },
  { num: "04", title: "Stay informed", desc: "Check school information and monitor activity wherever you are." },
];

export default function HowItWorks() {
  return (
    <section id="how" className="py-20 px-4 sm:px-8 border-t border-border">
      <div className="max-w-5xl mx-auto">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">How it works</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
          Four steps from paperwork to one platform.
        </h2>

        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((s, i) => (
            <div key={s.num} className="relative">
              <span className="text-2xl font-bold font-mono text-primary">{s.num}</span>
              <h3 className="mt-3 text-base font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              <p className="mt-3 text-xs text-muted-foreground">Step {i + 1} of 4</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}