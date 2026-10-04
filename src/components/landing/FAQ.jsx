import { Section, SectionHead } from "./primitives";

const FAQS = [
  {
    q: "What is Sqool Pilot?",
    a: "Sqool Pilot is school management software. It holds student records, attendance, results, fees, staff information and parent access in one platform, so a school does not have to keep the same information in several notebooks, spreadsheets and chat groups.",
  },
  {
    q: "What is school management software?",
    a: "School management software is a single system a school uses to run its daily administration: enrolment and student records, class and subject structure, attendance registers, assessment and report cards, fee records, staff accounts and communication with parents. Instead of separate files per task, every record belongs to one school account with defined access.",
  },
  {
    q: "How can Sqool Pilot help my school?",
    a: "It reduces repeated data entry and the paperwork around keeping the same records in multiple places. Attendance, scores, fees and parent communication are all connected, so information entered once is available wherever it is needed.",
  },
  {
    q: "Can Sqool Pilot manage student attendance?",
    a: "Yes. Teachers mark daily attendance from their phone, and staff clock in using geofenced GPS verification so attendance is recorded on site.",
  },
  {
    q: "Can schools manage results with Sqool Pilot?",
    a: "Yes. Teachers enter CA and exam scores once, and report cards are generated automatically. Report cards can be exported as PDFs for printing.",
  },
];

export default function FAQ() {
  return (
    <Section id="faq" className="bg-surface-sunken">
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.4fr] lg:gap-16">
        <SectionHead eyebrow="FAQ" title="Questions school owners ask." />
        <div>
          <dl className="border-t border-border">
            {FAQS.map((f) => (
              <div key={f.q} className="border-b border-border py-6">
                <dt className="text-[1rem] font-semibold text-ink">{f.q}</dt>
                <dd className="mt-2.5 text-[0.9375rem] leading-relaxed text-muted-foreground">
                  {f.a}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Section>
  );
}