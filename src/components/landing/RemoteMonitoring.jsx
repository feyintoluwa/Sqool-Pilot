import FeesIllustration from "@/components/landing/FeesIllustration";
import { Button } from "@/components/ui/button";

export default function RemoteMonitoring() {
  return (
    <section className="py-20 px-4 sm:px-8 border-t border-border">
      <div className="max-w-5xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
        <FeesIllustration />

        <div>
          <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">Remote monitoring</p>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
            Your school doesn't have to be within reach to stay within sight.
          </h2>
          <p className="mt-5 text-base text-muted-foreground leading-relaxed">
            Whether you're in Lagos, London, Dubai or anywhere else, Sqool Pilot helps you stay connected to the school you own. Check important information, monitor activity and stay informed without needing to be physically present every day.
          </p>

          <Button size="lg" variant="outline" asChild className="mt-8 rounded-none h-12 px-7 text-base">
            <a href="#product">Explore Sqool Pilot</a>
          </Button>
        </div>
      </div>
    </section>
  );
}