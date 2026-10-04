import { Section, SectionHead } from "./primitives";

const FEATURES = [
  { index: "01", name: "Student Management", blurb: "Student profiles, classes, subjects and academic years held in one record instead of several registers." },
  { index: "02", name: "Attendance", blurb: "Daily registers marked from a phone, plus geofenced clock-in for staff so attendance is recorded on site." },
  { index: "03", name: "Results & Report Cards", blurb: "Teachers enter CA and exam scores once; report cards are generated and exported as PDFs for printing." },
  { index: "04", name: "School Fees", blurb: "Fee structures, installment tracking, outstanding balances and PDF statements for parents." },
  { index: "05", name: "Teacher Management", blurb: "Staff records, invite codes, class and subject assignments, and controlled sub-admin access." },
  { index: "06", name: "Parent Access", blurb: "A parent view of attendance, results, fee balances and school notices, on a phone." },
];

export default function ProductSection() {
  return (
    <Section id="product">
      <SectionHead
        eyebrow="The product"
        title="Everything your school needs to stay organised."
        lede="Six areas of school administration, each with its own detailed page."
      />
      <div className="mt-12 border-t border-border">
        {FEATURES.map((f) => (
          <a
            key={f.index}
            href="#product"
            className="group grid gap-2 border-b border-border py-7 transition-colors hover:bg-surface-sunken sm:grid-cols-[auto_1fr_1.2fr_auto] sm:items-baseline sm:gap-8"
          >
            <span className="font-mono text-[0.75rem] text-muted-foreground">{f.index}</span>
            <h3 className="text-[1.125rem] font-semibold tracking-[-0.01em] text-ink transition-colors group-hover:text-primary">
              {f.name}
            </h3>
            <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">{f.blurb}</p>
            <span className="font-mono text-[0.75rem] text-primary transition-transform duration-150 group-hover:translate-x-1">
              &rarr;
            </span>
          </a>
        ))}
      </div>
    </Section>
  );
}