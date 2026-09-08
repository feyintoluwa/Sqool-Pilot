import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const faqs = [
  { q: "What is Sqool Pilot?", a: "A school management platform that brings students, teachers, parents, attendance, fees, results and everyday school administration into one dashboard — built for Nigerian primary and secondary schools." },
  { q: "Is it suitable for primary and secondary schools?", a: "Yes. Sqool Pilot works for both, and supports classes, subjects and the three-term reporting cycle used in Nigerian schools." },
  { q: "How much does it cost?", a: "Pricing is flat monthly — from ₦8,000 for Basic to ₦20,000 for Pro — with termly and annual options that save versus monthly. Your bill stays the same regardless of student count." },
  { q: "Can I try it before paying?", a: "Yes. You can sign up and explore the platform before committing to a paid plan." },
  { q: "Can I import my existing student records?", a: "Yes. Sqool Pilot supports bulk student import via CSV, so you can migrate your current records quickly." },
  { q: "Is my school's data secure?", a: "Data is protected with role-based access control — users only see what they're permitted to. Each school's data is kept separate from others." },
];

export default function FAQ() {
  return (
    <section id="faq" className="py-16 sm:py-20 px-4 sm:px-8 bg-background">
      <div className="max-w-3xl mx-auto">
        <p className="font-mono text-xs text-primary mb-3 tracking-wide">FAQ</p>
        <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight mb-10">Questions school owners ask.</h2>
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