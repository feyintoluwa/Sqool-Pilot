import { Shield, BookOpen, Users, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const types = [
  { icon: Shield, title: "For School Administrators", desc: "Manage your entire school from one central dashboard — students, staff, fees, attendance and reports." },
  { icon: BookOpen, title: "For Teachers", desc: "Spend less time on paperwork and more time teaching. Mark attendance and enter results in seconds." },
  { icon: Users, title: "For Parents", desc: "Stay informed about your child's attendance, fees, grades and school updates — all in one place." },
];

export default function UserTypes() {
  return (
    <section className="py-16 px-4 sm:px-8 bg-muted/40">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-3xl font-extrabold tracking-tight text-center mb-12">Built for everyone in your school</h2>
        <div className="grid md:grid-cols-3 gap-6">
          {types.map((t) => (
            <div key={t.title} className="rounded-2xl border border-border bg-card p-7">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center mb-5">
                <t.icon className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-lg font-semibold mb-2">{t.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{t.desc}</p>
            </div>
          ))}
        </div>
        <div className="text-center mt-10">
          <Button variant="outline" size="lg" asChild className="rounded-xl h-12 px-8">
            <a href="#features">See how Sqool Pilot works <ArrowRight className="ml-2 h-4 w-4" /></a>
          </Button>
        </div>
      </div>
    </section>
  );
}