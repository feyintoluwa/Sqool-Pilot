import { motion } from "framer-motion";
import { GraduationCap, Users, ClipboardCheck, DollarSign, FileText, School, BarChart3, UserCheck } from "lucide-react";

const features = [
  { icon: GraduationCap, title: "Student Management", desc: "Manage student records, classes, profiles, enrollment and academic information." },
  { icon: Users, title: "Teacher Management", desc: "Manage teachers, class assignments, attendance and access to school resources." },
  { icon: ClipboardCheck, title: "Attendance", desc: "Track student and staff attendance and easily monitor attendance records." },
  { icon: DollarSign, title: "School Fees", desc: "Keep track of fees, payments and outstanding balances in one place." },
  { icon: FileText, title: "Results & Report Cards", desc: "Create, manage and generate student results and term report cards." },
  { icon: UserCheck, title: "Parent Portal", desc: "Give parents access to their child's attendance, fees, grades and school updates." },
  { icon: School, title: "School Administration", desc: "Centralize important school operations instead of relying on spreadsheets and paper." },
  { icon: BarChart3, title: "Dashboard & Reports", desc: "See enrolment, attendance, fees and performance at a glance." },
];

export default function Features() {
  return (
    <section id="features" className="py-16 px-4 sm:px-8 bg-background">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Everything your school needs, in one place</h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">One platform for managing the people, processes and information that keep your school running.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f, i) => (
            <motion.div key={f.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-border bg-card p-6 hover:shadow-md transition-shadow">
              <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                <f.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="font-semibold mb-1.5">{f.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}