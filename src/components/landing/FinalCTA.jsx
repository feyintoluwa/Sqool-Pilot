import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function FinalCTA() {
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");
  return (
    <section className="py-16 px-4 sm:px-8 bg-primary text-primary-foreground">
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Ready to simplify your school's administration?</h2>
        <p className="mt-4 text-primary-foreground/80">Join schools using Sqool Pilot to manage their everyday operations from one platform.</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <Button size="lg" onClick={start} className="rounded-xl h-12 px-8 bg-background text-primary hover:bg-background/90">
            Get Started <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Button size="lg" variant="outline" asChild className="rounded-xl h-12 px-8 bg-transparent border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10">
            <a href="#contact">Talk to Us</a>
          </Button>
        </div>
      </div>
    </section>
  );
}