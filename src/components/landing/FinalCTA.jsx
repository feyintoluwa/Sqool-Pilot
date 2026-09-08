import { Button } from "@/components/ui/button";
import { ArrowRight, MessageCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

const WHATSAPP_NUMBER = "2349120363518";
const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello, I'd like to book a 15-minute walkthrough of Sqool Pilot")}`;

export default function FinalCTA() {
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");

  return (
    <section className="py-16 sm:py-20 px-4 sm:px-8 bg-background border-t border-border">
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">Book a 15-minute walkthrough on WhatsApp.</h2>
        <p className="mt-4 text-muted-foreground max-w-xl mx-auto">
          See the dashboard, ask your questions, and decide if Sqool Pilot fits your school — no commitment.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <Button size="lg" asChild className="rounded-xl h-12 px-7 text-base">
            <a href={waLink} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="mr-2 h-5 w-5" /> Book a walkthrough
            </a>
          </Button>
          <Button size="lg" variant="outline" onClick={start} className="rounded-xl h-12 px-7 text-base">
            Get Started now <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}