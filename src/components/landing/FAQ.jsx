import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const faqs = [
  { q: "What is Sqool Pilot?", a: "Sqool Pilot is a school management platform that brings students, teachers, parents, attendance, fees, results and everyday school administration into one simple dashboard." },
  { q: "Who can use Sqool Pilot?", a: "School administrators, teachers and parents. Each gets a tailored view of the information relevant to them." },
  { q: "Is Sqool Pilot suitable for primary and secondary schools?", a: "Yes. Sqool Pilot works for both primary and secondary schools, and supports classes, subjects and term-based reporting." },
  { q: "How much does Sqool Pilot cost?", a: "Pricing starts at ₦8,000/month for the Starter plan, with termly and annual options available. See the Pricing section above for full details." },
  { q: "Can I try Sqool Pilot before paying?", a: "Yes. You can sign up and explore the platform before committing to a paid plan." },
  { q: "Can I import my existing student records?", a: "Yes. Sqool Pilot supports bulk student import via CSV, so you can migrate your existing records quickly." },
  { q: "Can teachers and parents have their own accounts?", a: "Yes. Teachers and parents each get their own login with a role-based view of the information they need." },
  { q: "Can parents access their child's information?", a: "Yes. Parents can view their child's attendance, fees, grades and school notices from a dedicated parent portal." },
  { q: "Can I manage school fees through Sqool Pilot?", a: "Yes. Track fee structures, payments and outstanding balances, and send reminders to parents." },
  { q: "Can Sqool Pilot generate student report cards?", a: "Yes. Teachers enter continuous assessment and exam scores, and Sqool Pilot generates printable report cards." },
  { q: "Is my school's data secure?", a: "Data is protected with role-based access control so users only see what they're permitted to. Each school's data is kept separate from others." },
  { q: "Can my school use Sqool Pilot on a phone?", a: "Yes. Sqool Pilot is mobile-friendly and works in the browser on phones, tablets and computers." },
];

export default function FAQ() {
  return (
    <section id="faq" className="py-16 px-4 sm:px-8 bg-muted/40">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-3xl font-extrabold tracking-tight text-center mb-10">Frequently asked questions</h2>
        <Accordion type="single" collapsible className="space-y-3">
          {faqs.map((f, i) => (
            <AccordionItem key={i} value={`item-${i}`} className="rounded-xl border border-border bg-card px-5">
              <AccordionTrigger className="text-left font-semibold">{f.q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}