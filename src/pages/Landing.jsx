import LandingNav from "@/components/landing/LandingNav";
import Hero from "@/components/landing/Hero";
import Features from "@/components/landing/Features";
import ProblemSolution from "@/components/landing/ProblemSolution";
import HowItWorks from "@/components/landing/HowItWorks";
import UserTypes from "@/components/landing/UserTypes";
import ProductPreview from "@/components/landing/ProductPreview";
import Pricing from "@/components/landing/Pricing";
import WhySqool from "@/components/landing/WhySqool";
import FAQ from "@/components/landing/FAQ";
import ContactSection from "@/components/landing/ContactSection";
import FinalCTA from "@/components/landing/FinalCTA";
import LandingFooter from "@/components/landing/LandingFooter";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <Hero />
        <Features />
        <ProblemSolution />
        <HowItWorks />
        <UserTypes />
        <ProductPreview />
        <Pricing />
        <WhySqool />
        <FAQ />
        <ContactSection />
        <FinalCTA />
      </main>
      <LandingFooter />
    </div>
  );
}