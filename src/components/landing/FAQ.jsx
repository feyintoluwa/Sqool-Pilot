import { Section, SectionHead } from "./primitives";

const FAQS = [
  {
    q: "What is Sqool Pilot?",
    a: "Sqool Pilot is school management software for Nigerian private schools. It holds student records, attendance, results, fees, staff information and parent access in one school account, so the same information does not have to be kept in several notebooks, spreadsheets and chat groups.",
  },
  {
    q: "What is school management software?",
    a: "School management software is a single system a school uses to run its daily administration: enrolment and student records, class and subject structure, attendance registers, assessment and report cards, fee records, staff accounts and communication with parents. Instead of separate files per task, every record belongs to one school account with defined access.",
  },
  {
    q: "Which schools is Sqool Pilot built for?",
    a: "It is built for Nigerian private schools: nursery and primary schools, secondary schools, and schools that run both levels, whether day or boarding. Setup covers the school profile, academic session, classes, departments and subjects.",
  },
  {
    q: "Can Sqool Pilot manage student attendance?",
    a: "Yes. Teachers mark the daily register for their class from a phone, and attendance follows the school calendar, so public holidays and approved exceptions are already handled. Schools can review and correct records, and parents see their own child's attendance.",
  },
  {
    q: "How does staff clock-in work?",
    a: "Staff clock in from a phone within a set distance of the school, and the capture is checked against the reference photo the school approved before it is accepted. If verification does not pass, a school administrator can review and approve the entry. Geofenced clock-in is part of the Pro plan.",
  },
  {
    q: "Can schools manage results and report cards with Sqool Pilot?",
    a: "Yes. Teachers enter CA and exam scores once, grades are computed from the school's grading scale, and report cards are generated with the teacher's comment. Report card PDF export is part of the Pro plan.",
  },
  {
    q: "How does Sqool Pilot handle school fees?",
    a: "Fee structures can apply to all classes or target specific classes, departments, gender or religion. The school records amounts due, part payments and outstanding balances, and a parent can declare a payment with a receipt for the school to approve or reject. PDF fee statements are part of the Pro plan.",
  },
  {
    q: "Does Sqool Pilot include a parent portal?",
    a: "Yes. Parents see their own child's attendance, results, fee balance and school notices. A parent is linked to a student only after the school approves the link, so access stays with the right family.",
  },
  {
    q: "Does Sqool Pilot cover staff records and recruitment?",
    a: "Yes. Staff records hold employment details, documents, credentials and an onboarding checklist. For recruitment, a school can publish vacancies to a public job board and its own careers page, then move applicants through shortlisting, interview and hiring.",
  },
  {
    q: "How much does Sqool Pilot cost?",
    a: "₦8,000 a month on Basic, for up to 200 students, 15 staff accounts, 1 sub-admin account and 0.5GB of storage. ₦20,000 a month on Pro, for up to 800 students, 60 staff accounts, 2 sub-admin accounts and 5GB of storage. It is a flat monthly price, not per student.",
  },
  {
    q: "Does Sqool Pilot work on a phone?",
    a: "Yes. Every view is built for a phone first, so teachers can mark attendance, enter scores and clock in from a phone, and owners can check the school from anywhere. It also runs in a browser on a laptop or tablet, with nothing to install.",
  },
];

export default function FAQ() {
  return (
    <Section id="faq" className="bg-surface-sunken">
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.4fr] lg:gap-16">
        <SectionHead
          eyebrow="FAQ"
          title="Questions school owners ask."
          lede="Plain answers about what Sqool Pilot does, which plan includes what, and how a school gets started."
        />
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