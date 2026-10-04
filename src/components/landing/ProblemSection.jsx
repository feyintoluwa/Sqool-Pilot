import { Section, SectionHead } from "./primitives";

const scattered = [
  "Student records",
  "Attendance",
  "Results",
  "Fees",
  "Teacher activity",
  "Parent communication",
];

export default function ProblemSection() {
  return (
    <Section className="bg-surface-sunken">
      <SectionHead
        eyebrow="The problem"
        title="School operations shouldn't live in scattered notebooks, spreadsheets and WhatsApp messages."
        lede="Every one of these records exists in most schools already. The difficulty is that each one sits somewhere else, and none of them agree with each other."
      />
      <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-10">
        <ul className="space-y-2.5">
          {scattered.map((item, i) => (
            <li
              key={item}
              className="flex items-center gap-4 border border-border bg-background px-4 py-3"
              style={{ marginLeft: `${(i % 3) * 14}px` }}
            >
              <span className="font-mono text-[0.6875rem] text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="text-[0.9375rem] text-ink">{item}</span>
              <span className="ml-auto font-mono text-[0.6875rem] text-muted-foreground">
                SEPARATE
              </span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-center lg:h-full">
          <div className="flex items-center gap-3 lg:flex-col">
            <span className="h-px w-10 bg-border-strong lg:h-16 lg:w-px" />
            <span className="label-mono whitespace-nowrap text-primary">One platform</span>
            <span className="h-px w-10 bg-border-strong lg:h-16 lg:w-px" />
          </div>
        </div>

        <div className="border border-primary bg-background">
          <div className="border-b border-border bg-primary px-4 py-2.5">
            <p className="label-mono text-primary-foreground">Sqool Pilot</p>
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-border">
            {scattered.map((item) => (
              <div key={item} className="p-4">
                <p className="text-[0.875rem] font-medium text-ink">{item}</p>
                <p className="mt-1 font-mono text-[0.625rem] text-primary">CONNECTED</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}