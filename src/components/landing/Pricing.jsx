import { Section, SectionHead } from "./primitives";

function formatNaira(n) {
  return `₦${n.toLocaleString("en-NG")}`;
}

const PLANS = [
  {
    name: "Basic",
    monthly: 8000,
    summary: "For small schools getting started.",
    limits: [
      { label: "Students", value: "200" },
      { label: "Staff accounts", value: "15" },
      { label: "Sub-admin accounts", value: "1" },
      { label: "File storage", value: "0.5GB" },
    ],
    includes: [
      "Student records and enrolment",
      "Student attendance",
      "Grades and report cards",
      "Fee records and balances",
      "Parent portal",
      "Notices and notifications",
      "Pilot AI assistant",
    ],
  },
  {
    name: "Pro",
    monthly: 20000,
    summary: "For growing schools that need more room.",
    recommended: true,
    limits: [
      { label: "Students", value: "800" },
      { label: "Staff accounts", value: "60" },
      { label: "Sub-admin accounts", value: "2" },
      { label: "File storage", value: "5GB" },
    ],
    includes: [
      "Everything in Basic",
      "Report card and fee statement PDFs",
      "Fee installment tracking",
      "School calendar",
      "Geofenced staff clock-in",
    ],
  },
];

export default function Pricing() {
  return (
    <Section id="pricing">
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.4fr] lg:gap-16">
        <SectionHead
          eyebrow="Pricing"
          title="One flat monthly price, not per student."
          lede="Your bill is the same whether you have 50 students or 500, within your plan's limits. Prices are in Naira, billed monthly."
        />
        <div className="grid gap-5 sm:grid-cols-2">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={
                plan.recommended
                  ? "border border-primary bg-surface p-6"
                  : "border border-border bg-surface p-6"
              }
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[1.0625rem] font-semibold text-ink">{plan.name}</h3>
                {plan.recommended ? (
                  <span className="bg-primary px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-wider text-primary-foreground">
                    Recommended
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-[0.875rem] text-muted-foreground">{plan.summary}</p>
              <p className="mt-5 font-mono text-[1.75rem] font-medium text-ink tabular-nums">
                {formatNaira(plan.monthly)}
                <span className="ml-1 font-sans text-[0.875rem] font-normal text-muted-foreground">
                  /month
                </span>
              </p>
              <dl className="mt-5 space-y-2 border-t border-border pt-4">
                {plan.limits.map((l) => (
                  <div key={l.label} className="flex justify-between text-[0.875rem]">
                    <dt className="text-muted-foreground">{l.label}</dt>
                    <dd className="font-mono text-ink tabular-nums">{l.value}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-5 space-y-2 border-t border-border pt-4">
                {plan.includes.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-[0.875rem] leading-relaxed text-muted-foreground"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}