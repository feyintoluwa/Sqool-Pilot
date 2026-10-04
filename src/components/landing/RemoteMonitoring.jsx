import { Section, Eyebrow, LinkButton } from "./primitives";
import { FeesPanel } from "./ProductPanels";

export default function RemoteMonitoring() {
  return (
    <Section>
      <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-16">
        <FeesPanel />
        <div>
          <Eyebrow>Remote monitoring</Eyebrow>
          <h2 className="mt-5 text-[1.75rem] leading-[1.12] font-semibold tracking-[-0.02em] text-ink sm:text-[2.125rem]">
            Your school doesn't have to be within reach to stay within sight.
          </h2>
          <p className="mt-5 text-[1.0625rem] leading-relaxed text-muted-foreground">
            Whether you're in Lagos, London, Dubai or anywhere else, Sqool Pilot helps
            you stay connected to the school you own. Check important information,
            monitor activity and stay informed without needing to be physically present
            every day.
          </p>
          <div className="mt-8">
            <LinkButton href="#product" variant="primary">
              Explore Sqool Pilot
            </LinkButton>
          </div>
        </div>
      </div>
    </Section>
  );
}