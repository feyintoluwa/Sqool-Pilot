import { Section, SectionHead } from "./primitives";

const principles = [
  { t: "Simplicity first", b: "A school administrator should be able to use it without training sessions or an implementation team." },
  { t: "One place for information", b: "Students, attendance, results, fees and staff records belong to the same school account." },
  { t: "Role-based access", b: "Owners, administrators, teachers and parents each see the information relevant to them." },
  { t: "Real school workflows", b: "Terms, academic years, CA and exam scoring, installment fees — shaped around how schools actually run." },
  { t: "Built for phones", b: "Most people in a school reach it from a phone, so every view works at that size first." },
  { t: "Security-conscious", b: "Access is scoped per role and per school, so records are not open to everyone with a login." },
];

export default function HowItsBuilt() {
  return (
    <Section id="how-its-built" className="bg-surface-sunken">
      <SectionHead
        eyebrow="How it's built"
        title="Built around the realities of running a school."
        lede="Sqool Pilot is a new product, so instead of borrowed logos and round numbers, here is what it is built on."
      />
      <div className="mt-12 grid gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
        {principles.map((p) => (
          <div key={p.t} className="bg-background p-6">
            <h3 className="text-[1rem] font-semibold text-ink">{p.t}</h3>
            <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-muted-foreground">
              {p.b}
            </p>
          </div>
        ))}
      </div>
    </Section>
  );
}