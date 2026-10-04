import { Section, SectionHead } from "./primitives";

const steps = [
  { n: "01", title: "Set up your school", body: "Create your school profile, academic year, classes and subjects." },
  { n: "02", title: "Add your people", body: "Invite teachers and sub-admins, then add students to their classes." },
  { n: "03", title: "Manage daily operations", body: "Mark attendance, enter scores, record fees and publish notices." },
  { n: "04", title: "Stay informed", body: "Check school information and monitor activity wherever you are." },
];

export default function HowItWorks() {
  return (
    <Section id="how">
      <SectionHead eyebrow="How it works" title="Four steps from paperwork to one platform." />
      <ol className="mt-12 grid gap-0 border-t border-border sm:grid-cols-2 lg:grid-cols-4 lg:border-t-0">
        {steps.map((s, i) => (
          <li
            key={s.n}
            className="relative border-b border-border pb-8 pt-7 sm:px-6 sm:first:pl-0 lg:border-b-0 lg:border-l lg:pb-0 lg:first:border-l-0 lg:first:pl-0"
          >
            <div className="flex items-center gap-3">
              <span className="font-mono text-[1.5rem] font-medium leading-none text-primary-tint-strong">
                {s.n}
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>
            <h3 className="mt-5 text-[1.0625rem] font-semibold text-ink">{s.title}</h3>
            <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-muted-foreground">
              {s.body}
            </p>
            <span className="sr-only">Step {i + 1} of 4</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}