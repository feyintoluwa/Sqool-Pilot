import { Container, Eyebrow, AppButton, LinkButton } from "./primitives";
import { DashboardPanel } from "./ProductPanels";

export default function Hero() {
  return (
    <section id="home" className="relative overflow-hidden border-b border-border">
      <div className="pointer-events-none absolute inset-0 grid-rule opacity-40" />
      <Container className="relative">
        <div className="grid gap-12 py-16 sm:py-20 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-14 lg:py-24">
          <div>
            <Eyebrow>School management software</Eyebrow>
            <h1 className="mt-5 text-[2.25rem] leading-[1.06] font-semibold tracking-[-0.03em] text-ink sm:text-[3rem] lg:text-[3.375rem]">
              Run your school with less paperwork and more control.
            </h1>
            <p className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-[1.125rem]">
              Sqool Pilot brings students, teachers, attendance, results, fees and
              everyday school operations into one connected platform built for modern
              schools.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-2.5">
              <AppButton to="/login?returnTo=/setup">Register your school</AppButton>
              <AppButton to="/teacher-register" variant="outline">Join as a teacher</AppButton>
              <AppButton to="/parent-register" variant="outline">I'm a Parent</AppButton>
              <LinkButton href="#product" className="sm:ml-1">See how it works</LinkButton>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-6 sm:grid-cols-3">
              {[
                ["Billing", "Flat monthly, in Naira"],
                ["Setup", "Self-serve, no install"],
                ["Access", "Browser, phone or laptop"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="label-mono text-muted-foreground">{k}</dt>
                  <dd className="mt-1.5 text-[0.9375rem] font-medium text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <DashboardPanel />
        </div>
      </Container>
    </section>
  );
}