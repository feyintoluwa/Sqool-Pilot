import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { base44 } from "@/api/base44Client";

const steps = [
  { n: "1", title: "Create your school", desc: "Sign up and set up your school in minutes." },
  { n: "2", title: "Add your staff & students", desc: "Import or enter your school's information." },
  { n: "3", title: "Start managing", desc: "Manage attendance, fees, results, teachers and students from one dashboard." },
  { n: "4", title: "Stay connected", desc: "Give parents and staff access to the information they need." },
];

export default function HowItWorks() {
  const start = () => base44.auth.redirectToLogin("/setup");
  return (
    <section className="py-16 px-4 sm:px-8 bg-background">
      <div className="max-w-5xl mx-auto">
        <h2 className="text-3xl font-extrabold tracking-tight text-center mb-12">How it works</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((s) => (
            <div key={s.n} className="relative rounded-2xl border border-border bg-card p-6">
              <div className="h-10 w-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold mb-4">{s.n}</div>
              <h3 className="font-semibold mb-1.5">{s.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
        <div className="text-center mt-10">
          <Button size="lg" onClick={start} className="rounded-xl h-12 px-8">Get Started <ArrowRight className="ml-2 h-4 w-4" /></Button>
        </div>
      </div>
    </section>
  );
}