import { Button } from "@/components/ui/button";
import { ArrowRight, CheckCircle, BarChart3, Bell } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";

const stats = [
  { label: "Students", val: "1,247" },
  { label: "Teachers", val: "86" },
  { label: "Classes", val: "42" },
  { label: "Attendance", val: "94%" },
];

export default function Hero() {
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");
  const login = () => navigate("/login?returnTo=/setup");

  return (
    <section id="home" className="relative pt-28 pb-16 px-4 sm:px-8 overflow-hidden bg-gradient-to-br from-primary/10 via-background to-primary/5">
      <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }} className="text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-6 border border-primary/20">
            <CheckCircle className="h-3.5 w-3.5" />
            Modern School Management Platform
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
            The smarter way to
            <span className="text-primary block mt-2">manage your school.</span>
          </h1>

          <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto lg:mx-0">
            Sqool Pilot brings students, teachers, parents, attendance, fees, results and everyday school administration into one simple platform.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
            <Button size="lg" onClick={start} className="rounded-xl h-12 px-8 text-base shadow-lg shadow-primary/25 w-full sm:w-auto">
              Get Started <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" asChild className="rounded-xl h-12 px-8 text-base w-full sm:w-auto">
              <a href="#features">Explore Features</a>
            </Button>
          </div>

          <p className="mt-5 text-sm text-muted-foreground">Built for schools. Designed for simplicity.</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, delay: 0.15 }} className="hidden lg:block">
          <div className="bg-white rounded-2xl shadow-2xl shadow-primary/15 border border-border/50 overflow-hidden">
            <div className="bg-primary px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png" alt="Logo" className="h-6 w-6 object-contain" />
                <span className="text-white text-sm font-semibold">Admin Dashboard</span>
              </div>
              <Bell className="h-4 w-4 text-white/70" />
            </div>
            <div className="p-5">
              <div className="grid grid-cols-2 gap-3 mb-5">
                {stats.map((s) => (
                  <div key={s.label} className="bg-muted rounded-xl p-3.5">
                    <p className="text-xs text-muted-foreground mb-1">{s.label}</p>
                    <p className="text-2xl font-bold text-foreground">{s.val}</p>
                  </div>
                ))}
              </div>
              <div className="bg-muted rounded-xl p-4 mb-3">
                <p className="text-xs font-semibold text-muted-foreground mb-3">Weekly Attendance</p>
                <div className="flex items-end gap-2 h-16">
                  {[70, 85, 90, 78, 95, 88, 92].map((h, i) => (
                    <div key={i} className="flex-1 bg-primary/20 rounded-sm relative" style={{ height: `${h}%` }}>
                      <div className="absolute bottom-0 left-0 right-0 bg-primary rounded-sm" style={{ height: `${h * 0.6}%` }} />
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                {["Amara Johnson", "Kwesi Mensah", "Fatima Al-Hassan"].map((name) => (
                  <div key={name} className="flex items-center gap-2.5 bg-muted rounded-lg px-3 py-2">
                    <div className="h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center text-xs font-bold text-primary">{name.charAt(0)}</div>
                    <span className="text-xs font-medium text-foreground">{name}</span>
                    <span className="ml-auto text-[10px] bg-emerald-100 text-emerald-600 rounded-md px-1.5 py-0.5 font-medium">Present</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}