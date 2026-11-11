import LandingNav from "@/components/landing/LandingNav";
import Hero from "@/components/landing/Hero";
import ProblemSection from "@/components/landing/ProblemSection";
import ProductSection from "@/components/landing/ProductSection";
import SchoolOwnersSection from "@/components/landing/SchoolOwnersSection";
import HowItWorks from "@/components/landing/HowItWorks";
import WhoItsFor from "@/components/landing/WhoItsFor";
import RemoteMonitoring from "@/components/landing/RemoteMonitoring";
import HowItsBuilt from "@/components/landing/HowItsBuilt";
import FounderSection from "@/components/landing/FounderSection";
import Pricing from "@/components/landing/Pricing";
import FAQ from "@/components/landing/FAQ";
import CtaBand from "@/components/landing/CtaBand";
import LandingFooter from "@/components/landing/LandingFooter";
import FloatingWhatsApp from "@/components/landing/FloatingWhatsApp";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <Hero />
        <ProblemSection />
        <ProductSection />
        <SchoolOwnersSection />
        <HowItWorks />
        <WhoItsFor />
        <RemoteMonitoring />
        <HowItsBuilt />
        <FounderSection />
        <Pricing />
        <FAQ />
        <CtaBand />
      </main>
      <LandingFooter />
      <FloatingWhatsApp />
    </div>
  );
}