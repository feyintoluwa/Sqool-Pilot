import { Section, SectionHead } from "./primitives";

const CORE = [
  {
    index: "01",
    name: "Student records & enrolment",
    blurb:
      "Profiles with admission numbers, guardians, class, department and subject enrolment — kept per academic year and term instead of retyped each session.",
  },
  {
    index: "02",
    name: "Student attendance",
    blurb:
      "Teachers mark the daily register from a phone. The register follows the school calendar, so public holidays and approved exceptions are already accounted for.",
    plan: "All plans",
  },
  {
    index: "03",
    name: "Staff attendance & clock-in",
    blurb:
      "Staff clock in on site within a set distance of the school, checked against the reference photo the school approved. Failed checks wait for an administrator.",
    plan: "Pro & Max",
  },
  {
    index: "04",
    name: "Results & report cards",
    blurb:
      "CA and exam scores are entered once, grades are computed from your grading scale, and report cards generate with the teacher's comment for the term.",
    plan: "PDF export on Pro & Max",
  },
  {
    index: "05",
    name: "Fees & balances",
    blurb:
      "Fee structures for a class, department, gender or religion. Track part payments and balances, and approve payments parents declare with a receipt.",
    plan: "PDF statements on Pro & Max",
  },
  {
    index: "06",
    name: "Teachers & sub-admins",
    blurb:
      "Staff records, invite codes and class assignments, plus sub-admin accounts for a principal, bursar or HR officer with only the permissions they need.",
  },
  {
    index: "07",
    name: "Parent portal",
    blurb:
      "Parents see their own child's attendance, results, fee balance and school notices on a phone. The school approves each link before access is granted.",
  },
];

const ALSO = [
  "Timetable management with substitutions",
  "Notices with in-app, email and push notifications",
  "School calendar with Nigerian public holidays",
  "HR records: employment details, documents, credentials",
  "Teacher recruitment: job board, careers page, applicant pipeline",
  "Archive and recycle bin for past records",
  "Pilot AI assistant for school summaries",
];

export default function ProductSection() {
  return (
    <Section id="product">
      <SectionHead
        eyebrow="The product"
        title="Seven areas of school administration, connected."
        lede="Each one is shaped around how a Nigerian school already runs a term — not a generic template with the school name swapped in."
      />
      <div className="mt-12 border-t border-border">
        {CORE.map((f) => (
          <div
            key={f.index}
            className="grid gap-2 border-b border-border py-7 sm:grid-cols-[auto_1fr_1.4fr_auto] sm:items-baseline sm:gap-8"
          >
            <span className="font-mono text-[0.75rem] text-muted-foreground">{f.index}</span>
            <h3 className="text-[1.125rem] font-semibold tracking-[-0.01em] text-ink">
              {f.name}
            </h3>
            <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">{f.blurb}</p>
            <span className="font-mono text-[0.625rem] uppercase tracking-wider text-primary">
              {f.plan ?? "All plans"}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-12 border border-border bg-surface-sunken p-6 sm:p-8">
        <p className="label-mono text-muted-foreground">Also in the platform</p>
        <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {ALSO.map((item) => (
            <li key={item} className="flex items-start gap-3 text-[0.9375rem] text-ink">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-primary" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}