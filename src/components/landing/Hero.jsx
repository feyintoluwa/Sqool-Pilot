import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import DashboardPreview from "@/components/landing/DashboardPreview";

export default function Hero() {
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");

  return (
    <section id="home" className="relative pt-28 pb-20 px-4 sm:px-8 overflow-hidden">
      <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <p className="text-xs font-medium text-primary mb-5 tracking-[0.15em] uppercase">School management software</p>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.1]">
            Run your school with less paperwork and more control.
          </h1>

          <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
            Sqool Pilot brings students, teachers, attendance, results, fees and everyday school operations into one connected platform built for modern schools.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Button size="lg" onClick={start} className="rounded-none h-12 px-7 text-base w-full sm:w-auto">
              Register your school <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" asChild className="rounded-none h-12 px-7 text-base w-full sm:w-auto">
              <a href="#product">See how it works</a>
            </Button>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-4 max-w-md">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Billing</p>
              <p className="text-sm font-semibold mt-1">Flat monthly, in Naira</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Setup</p>
              <p className="text-sm font-semibold mt-1">Self-serve, no install</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Access</p>
              <p className="text-sm font-semibold mt-1">Browser, phone or laptop</p>
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>
          <DashboardPreview />
        </motion.div>
      </div>
    </section>
  );
}