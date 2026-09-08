import LandingNav from "@/components/landing/LandingNav";
import Hero from "@/components/landing/Hero";
import WhySqool from "@/components/landing/WhySqool";
import ProductPreview from "@/components/landing/ProductPreview";
import CompetitorComparison from "@/components/landing/CompetitorComparison";
import Pricing from "@/components/landing/Pricing";
import BuiltForEveryone from "@/components/landing/BuiltForEveryone";
import FounderStory from "@/components/landing/FounderStory";
import FAQ from "@/components/landing/FAQ";
import WhatsAppContact from "@/components/landing/WhatsAppContact";
import FinalCTA from "@/components/landing/FinalCTA";
import LandingFooter from "@/components/landing/LandingFooter";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <Hero />
        <WhySqool />
        <ProductPreview />
        <CompetitorComparison />
        <Pricing />
        <BuiltForEveryone />
        <FounderStory />
        <FAQ />
        <WhatsAppContact />
        <FinalCTA />
      </main>
      <LandingFooter />
    </div>
  );
}