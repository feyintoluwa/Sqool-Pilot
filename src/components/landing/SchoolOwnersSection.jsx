import { Container, Eyebrow } from "./primitives";
import { AttendancePanel } from "./ProductPanels";

export default function SchoolOwnersSection() {
  return (
    <section className="border-b border-border bg-band text-band-foreground">
      <Container>
        <div className="grid gap-12 py-16 sm:py-24 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16">
          <div>
            <Eyebrow className="text-primary-tint-strong">For school owners</Eyebrow>
            <h2 className="mt-5 text-[1.875rem] leading-[1.1] font-semibold tracking-[-0.025em] sm:text-[2.5rem]">
              Own a school in Nigeria but live abroad? Stay connected from anywhere.
            </h2>
            <p className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-band-foreground/70">
              You shouldn't have to be physically at school to know what's happening.
              Sqool Pilot gives school owners access to important school operations from
              their phone, helping them monitor activity, stay informed and keep their
              school within reach wherever they are in the world.
            </p>
            <p className="mt-7 border-l-2 border-primary pl-5 text-[1.125rem] font-medium leading-snug sm:text-[1.25rem]">
              Your school is in Nigeria. Your oversight doesn't have to be.
            </p>
            <ul className="mt-8 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {[
                "Owners living outside Nigeria",
                "Owners who travel frequently",
                "Owners managing other responsibilities",
                "Owners who can't be present daily",
              ].map((x) => (
                <li key={x} className="flex items-start gap-3 text-[0.9375rem] text-band-foreground/70">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-primary" />
                  {x}
                </li>
              ))}
            </ul>
            <p className="mt-8 font-mono text-[0.75rem] leading-relaxed text-band-foreground/75">
              SQOOL PILOT GIVES YOU VISIBILITY AND ACCESS. IT DOES NOT REPLACE THE
              PEOPLE RUNNING YOUR SCHOOL DAY TO DAY.
            </p>
          </div>
          <div className="[&_figure]:border-band-foreground/20 [&_figure]:bg-surface">
            <AttendancePanel />
          </div>
        </div>
      </Container>
    </section>
  );
}