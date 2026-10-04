import { useState } from "react";
import { ChevronDown } from "lucide-react";

const faqs = [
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
    a: "It reduces repeated data entry and the paperwork around it. Attendance is marked on a phone, scores are entered once and become report cards, fee balances are visible without recalculating them, and parents can look up their own child's information rather than asking the office.",
  },
  {
    q: "Can Sqool Pilot manage student attendance?",
    a: "Yes. Student attendance is marked digitally per class and kept as a record you can review later. Staff clock-in supports geofencing, so a clock-in is tied to the school location.",
  },
  {
    q: "Can schools manage results with Sqool Pilot?",
    a: "Yes. Teachers enter continuous assessment and exam scores, add remarks, and Sqool Pilot produces report cards that can be exported as PDFs for printing.",
  },
];

export default function FAQ() {
  const [open, setOpen] = useState(0);

  return (
    <section id="faq" className="py-20 px-4 sm:px-8 border-t border-border">
      <div className="max-w-3xl mx-auto">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">FAQ</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
          Questions school owners ask.
        </h2>

        <div className="mt-10 space-y-3">
          {faqs.map((f, i) => (
            <div key={f.q} className="rounded-xl border border-border bg-card overflow-hidden">
              <button
                onClick={() => setOpen(open === i ? -1 : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left"
              >
                <span className="text-sm sm:text-base font-semibold pr-4">{f.q}</span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${open === i ? "rotate-180" : ""}`}
                />
              </button>
              {open === i && (
                <div className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed">
                  {f.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}