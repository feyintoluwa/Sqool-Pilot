import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { School, ArrowRight, Users, GraduationCap, BookOpen, Shield, CheckCircle, Key } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";

const features = [
  { icon: Users, title: "Teacher Management", desc: "Manage teachers, assign classes, track performance" },
  { icon: GraduationCap, title: "Student Records", desc: "Complete student profiles with parent information" },
  { icon: BookOpen, title: "Class Organization", desc: "Organize classes with assigned teachers and students" },
  { icon: Shield, title: "Role-Based Access", desc: "Secure portals for Admin, Teachers, and Parents" },
];

export default function Landing() {
  const handleLogin = () => {
    base44.auth.redirectToLogin("/setup");
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Navbar */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-card/80 backdrop-blur-lg border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center">
              <School className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-lg">Skool Pilot</span>
          </div>
          <Button onClick={handleLogin} className="rounded-xl">
            Sign In <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-28 sm:pt-32 pb-16 sm:pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs sm:text-sm font-medium mb-5 sm:mb-6">
              <CheckCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              Modern School Management
            </div>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight max-w-4xl mx-auto leading-tight">
              Simplify Your School
              <span className="text-primary block mt-1">Management Today</span>
            </h1>
            <p className="mt-4 sm:mt-6 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed px-2">
              A powerful platform for administrators, teachers, and parents. Manage students, attendance, grades, and more — all in one place.
            </p>
            <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center max-w-sm sm:max-w-none mx-auto">
              <Button size="lg" onClick={handleLogin} className="rounded-xl text-base px-6 sm:px-8 h-12 shadow-lg shadow-primary/25 w-full sm:w-auto">
                Sign In <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" asChild className="rounded-xl text-base px-6 sm:px-8 h-12 w-full sm:w-auto">
                <Link to="/school-register">Register Your School</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Are you a teacher?{" "}
              <Link to="/teacher-register" className="text-primary font-medium hover:underline inline-flex items-center gap-1">
                <Key className="h-3.5 w-3.5" />Register with invite code
              </Link>
            </p>
          </motion.div>

          {/* Dashboard Preview */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="mt-16 max-w-5xl mx-auto"
          >
            <Card className="border-0 shadow-2xl shadow-primary/10 p-2 rounded-2xl overflow-hidden">
              <div className="bg-muted rounded-xl p-4 sm:p-8">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6">
                  {[
                    { label: "Students", val: "1,247", color: "bg-primary/10 text-primary" },
                    { label: "Teachers", val: "86", color: "bg-emerald-50 text-emerald-600" },
                    { label: "Classes", val: "42", color: "bg-amber-50 text-amber-600" },
                    { label: "Attendance", val: "94%", color: "bg-violet-50 text-violet-600" },
                  ].map((item) => (
                    <div key={item.label} className="bg-card rounded-xl p-4 text-left">
                      <p className="text-xs text-muted-foreground">{item.label}</p>
                      <p className="text-xl font-bold mt-1">{item.val}</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 bg-card rounded-xl p-4 h-32" />
                  <div className="bg-card rounded-xl p-4 h-32" />
                </div>
              </div>
            </Card>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-card">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold tracking-tight">Everything You Need</h2>
            <p className="mt-3 text-muted-foreground max-w-xl mx-auto">
              Powerful tools designed specifically for schools
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <Card className="p-6 border-0 shadow-sm hover:shadow-md transition-shadow h-full">
                  <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                    <f.icon className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="font-semibold mb-2">{f.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-4 border-t border-border">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <School className="h-4 w-4 text-primary" />
            <span className="font-semibold text-foreground">Skool Pilot</span>
          </div>
          <p>© 2026 Skool Pilot. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}