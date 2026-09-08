import { Button } from "@/components/ui/button";
import { ArrowRight, MessageCircle } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";

const WHATSAPP_NUMBER = "2349120363518";
const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello, I'd like to know more about Sqool Pilot for my school")}`;

export default function Hero() {
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");

  return (
    <section id="home" className="relative pt-28 pb-16 px-4 sm:px-8 overflow-hidden bg-gradient-to-b from-primary/5 via-background to-background">
      <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <p className="font-mono text-xs text-primary mb-5 tracking-wide">Built in Nigeria for Nigerian schools</p>

          <h1 className="text-3xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight leading-[1.08]">
            Run your school from one dashboard — not five notebooks and three WhatsApp groups.
          </h1>

          <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
            Sqool Pilot puts student records, attendance, fees, results and parent communication in one place — built for primary and secondary schools.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Button size="lg" onClick={start} className="rounded-xl h-12 px-7 text-base w-full sm:w-auto">
              Get Started <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" asChild className="rounded-xl h-12 px-7 text-base w-full sm:w-auto">
              <a href={waLink} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="mr-2 h-4 w-4" /> Chat on WhatsApp
              </a>
            </Button>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>
          <div className="rounded-xl border-2 border-dashed border-border bg-muted/30 p-6 sm:p-10 flex flex-col items-center justify-center text-center min-h-[280px]">
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
              <MessageCircle className="h-6 w-6 text-primary" />
            </div>
            <p className="text-sm font-semibold text-foreground">Product screenshot</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">Swap this placeholder for a real capture of the admin dashboard.</p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}