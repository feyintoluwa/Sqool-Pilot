import { Button } from "@/components/ui/button";
import { MessageCircle, ArrowRight } from "lucide-react";

const WHATSAPP_NUMBER = "2349120363518";
const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello, I'd like to know more about Sqool Pilot for my school")}`;

export default function WhatsAppContact() {
  return (
    <section id="contact" className="py-16 sm:py-20 px-4 sm:px-8 bg-muted/40">
      <div className="max-w-3xl mx-auto text-center">
        <div className="h-14 w-14 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
          <MessageCircle className="h-7 w-7 text-primary" />
        </div>
        <p className="font-mono text-xs text-primary mb-3 tracking-wide">Talk to us</p>
        <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">Have a question? Chat with us on WhatsApp.</h2>
        <p className="mt-4 text-muted-foreground max-w-xl mx-auto">
          No forms, no waiting. Send us a message and we'll help you decide if Sqool Pilot fits your school.
        </p>
        <div className="mt-8">
          <Button size="lg" asChild className="rounded-xl h-12 px-7 text-base">
            <a href={waLink} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="mr-2 h-5 w-5" /> Chat on WhatsApp <ArrowRight className="ml-2 h-4 w-4" />
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}