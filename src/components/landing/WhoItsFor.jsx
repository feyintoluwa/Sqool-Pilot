import { Section, SectionHead } from "./primitives";

const audiences = [
  { role: "School owners", body: "Enrolment, attendance, fee balances and staff activity in one view, without waiting for a report to be prepared." },
  { role: "Administrators", body: "Classes, students, staff, timetable, calendar and notices in one place, with sub-admin accounts scoped to each officer's duties." },
  { role: "Teachers", body: "The daily register and CA and exam scores entered from a phone, with report cards generated from what they enter." },
  { role: "Parents", body: "Their own child's attendance, results, fee balance and school notices once the school approves the link." },
];

export default function WhoItsFor() {
  return (
    <Section className="bg-surface-sunken">
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.4fr] lg:gap-16">
        <SectionHead
          eyebrow="Who it's for"
          title="One platform, four points of view."
          lede="Everyone in the school reaches the same records, but only the part that concerns them. It is built for nursery and primary schools, secondary schools and combined schools, day or boarding."
        />
        <dl className="border-t border-border">
          {audiences.map((a) => (
            <div
              key={a.role}
              className="grid gap-1.5 border-b border-border py-6 sm:grid-cols-[180px_1fr] sm:gap-8"
            >
              <dt className="text-[1rem] font-semibold text-ink">{a.role}</dt>
              <dd className="text-[0.9375rem] leading-relaxed text-muted-foreground">
                {a.body}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  );
}