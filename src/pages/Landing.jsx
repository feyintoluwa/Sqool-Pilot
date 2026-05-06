import { Button } from "@/components/ui/button";
import { School, ArrowRight, Users, GraduationCap, BookOpen, Shield, CheckCircle, Key, BarChart3, Bell } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { useEffect } from "react";

const features = [
  { icon: Users, title: "Teacher Management", desc: "Manage staff, assign classes and track performance" },
  { icon: GraduationCap, title: "Student Records", desc: "Complete profiles with parent contact information" },
  { icon: BarChart3, title: "Grades & Reports", desc: "Track assessments and publish term report cards" },
  { icon: Shield, title: "Role-Based Access", desc: "Secure portals for admins, teachers and parents" },
];

const stats = [
  { label: "Students", val: "1,247" },
  { label: "Teachers", val: "86" },
  { label: "Classes", val: "42" },
  { label: "Attendance", val: "94%" },
];

export default function Landing() {
  const navigate = useNavigate();

  useEffect(() => {
    const checkAuth = async () => {
      const isAuth = await base44.auth.isAuthenticated();
      if (isAuth) {
        const user = await base44.auth.me();
        if (user?.app_role) {
          navigate(`/${user.app_role}`);
        } else {
          navigate("/setup");
        }
      }
    };
    checkAuth();
  }, [navigate]);

  const handleLogin = () => {
    base44.auth.redirectToLogin("/setup");
  };

  const handleRegister = () => {
    base44.auth.redirectToLogin("/setup");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/10 via-background to-primary/5 flex flex-col">

      {/* Navbar */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-white/80 backdrop-blur-lg border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg overflow-hidden flex items-center justify-center">
              <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/de3a9cceb_file_0000000014bc7243851dc09a08258c001.png" alt="Skool Pilot Logo" className="h-full w-full object-contain" />
            </div>
            <span className="font-bold text-base tracking-tight">Skool Pilot</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild className="rounded-xl text-sm hidden sm:flex">
              <Link to="/teacher-register">Teacher? Join here</Link>
            </Button>
            <Button onClick={handleLogin} size="sm" className="rounded-xl px-5">
              Sign In <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <main className="flex-1 flex items-center justify-center px-4 pt-24 pb-16">
        <div className="max-w-6xl mx-auto w-full grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">

          {/* Left: CTA */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-6 border border-primary/20">
              <CheckCircle className="h-3.5 w-3.5" />
              Modern School Management Platform
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
              Manage your school
              <span className="text-primary block mt-2">smarter, faster.</span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto lg:mx-0">
              One platform for administrators, teachers, and parents. From attendance to report cards — everything in one place.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
              <Button size="lg" onClick={handleLogin} className="rounded-xl h-12 px-8 text-base shadow-lg shadow-primary/25 w-full sm:w-auto">
                Sign In to Continue
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" onClick={handleRegister} className="rounded-xl h-12 px-8 text-base w-full sm:w-auto">
                Register Your School
              </Button>
            </div>

            <p className="mt-5 text-sm text-muted-foreground flex items-center justify-center lg:justify-start gap-1.5">
              <Key className="h-3.5 w-3.5 text-primary" />
              Teacher?{" "}
              <Link to="/teacher-register" className="text-primary font-semibold hover:underline">
                Join with invite code
              </Link>
            </p>
          </motion.div>

          {/* Right: Dashboard mockup */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="hidden lg:block"
          >
            <div className="bg-white rounded-2xl shadow-2xl shadow-primary/15 border border-border/50 overflow-hidden">
              {/* Mock header */}
              <div className="bg-primary px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-md overflow-hidden flex items-center justify-center">
                    <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/de3a9cceb_file_0000000014bc7243851dc09a08258c001.png" alt="Skool Pilot Logo" className="h-full w-full object-contain" />
                  </div>
                  <span className="text-white text-sm font-semibold">Admin Dashboard</span>
                </div>
                <Bell className="h-4 w-4 text-white/70" />
              </div>

              {/* Stats */}
              <div className="p-5">
                <div className="grid grid-cols-2 gap-3 mb-5">
                  {stats.map((s) => (
                    <div key={s.label} className="bg-muted rounded-xl p-3.5">
                      <p className="text-xs text-muted-foreground mb-1">{s.label}</p>
                      <p className="text-2xl font-bold text-foreground">{s.val}</p>
                    </div>
                  ))}
                </div>

                {/* Mock chart bar */}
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

                {/* Mock student list */}
                <div className="space-y-2">
                  {["Amara Johnson", "Kwesi Mensah", "Fatima Al-Hassan"].map((name) => (
                    <div key={name} className="flex items-center gap-2.5 bg-muted rounded-lg px-3 py-2">
                      <div className="h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center text-xs font-bold text-primary">
                        {name.charAt(0)}
                      </div>
                      <span className="text-xs font-medium text-foreground">{name}</span>
                      <span className="ml-auto text-[10px] bg-emerald-100 text-emerald-600 rounded-md px-1.5 py-0.5 font-medium">Present</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Features strip */}
      <section className="bg-white border-t border-border py-14 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="flex gap-4 items-start"
              >
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <f.icon className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm mb-1">{f.title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-5 px-4 border-t border-border bg-white">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/de3a9cceb_file_0000000014bc7243851dc09a08258c001.png" alt="Skool Pilot Logo" className="h-4 w-4 object-contain" />
            <span className="font-semibold text-foreground">Skool Pilot</span>
          </div>
          <p>© 2026 Skool Pilot. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}