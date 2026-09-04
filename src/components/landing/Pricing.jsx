import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { motion } from "framer-motion";
import { base44 } from "@/api/base44Client";

const cycles = [
  { key: "monthly", label: "Monthly" },
  { key: "termly", label: "Termly" },
  { key: "annual", label: "Annual" },
];

const plans = [
  {
    name: "Starter",
    monthly: 8000,
    termly: 24000,
    annual: 80000,
    blurb: "For smaller schools getting started with digital school management.",
    features: ["Student management", "Teacher management", "Attendance", "Basic results", "School dashboard", "Basic parent access"],
    cta: "Get Started",
    highlight: false,
  },
  {
    name: "Professional",
    monthly: 20000,
    termly: 60000,
    annual: 200000,
    blurb: "For growing schools that need more functionality.",
    features: ["Everything in Starter", "Advanced reporting", "Fee management", "Report card generation", "Bulk student import", "More staff & admin accounts"],
    cta: "Get Started",
    highlight: true,
  },
  {
    name: "Enterprise",
    custom: true,
    blurb: "For larger schools or school groups.",
    features: ["Multiple campuses", "Advanced administration", "Dedicated support", "Custom requirements"],
    cta: "Contact Us",
    highlight: false,
  },
];

const naira = (n) => `₦${n.toLocaleString()}`;

export default function Pricing() {
  const [cycle, setCycle] = useState("monthly");
  const start = () => base44.auth.redirectToLogin("/setup");

  return (
    <section id="pricing" className="py-16 px-4 sm:px-8 bg-muted/40">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-10">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Simple, transparent pricing</h2>
          <p className="mt-3 text-muted-foreground">Choose a plan that fits your school. Cancel anytime.</p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-background border border-border mx-auto mb-10 flex">
          {cycles.map((c) => (
            <button key={c.key} onClick={() => setCycle(c.key)} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${cycle === c.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid md:grid-cols-3 gap-6 items-start">
          {plans.map((p) => (
            <motion.div key={p.name} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className={`rounded-2xl border bg-card p-7 ${p.highlight ? "border-primary shadow-lg ring-1 ring-primary/30" : "border-border"}`}>
              {p.highlight && <span className="inline-block text-xs font-bold text-primary-foreground bg-primary rounded-full px-3 py-1 mb-3">RECOMMENDED</span>}
              <h3 className="text-lg font-bold">{p.name}</h3>
              <p className="text-sm text-muted-foreground mt-1 mb-4 min-h-[40px]">{p.blurb}</p>
              <div className="mb-5">
                {p.custom ? (
                  <p className="text-3xl font-extrabold">Custom</p>
                ) : (
                  <>
                    <span className="text-3xl font-extrabold">{naira(cycle === "monthly" ? p.monthly : cycle === "termly" ? p.termly : p.annual)}</span>
                    <span className="text-muted-foreground text-sm">/{cycle === "monthly" ? "month" : cycle === "termly" ? "term" : "year"}</span>
                  </>
                )}
              </div>
              <Button onClick={start} className={`w-full rounded-xl mb-5 ${p.highlight ? "" : "bg-background text-foreground border border-border hover:bg-muted"}`} variant={p.highlight ? "default" : "outline"}>
                {p.cta}
              </Button>
              <ul className="space-y-2.5">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span className="text-muted-foreground">{f}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
        <p className="text-center text-xs text-muted-foreground mt-6">Pricing shown in Naira. Termly and annual options offer savings versus monthly billing.</p>
      </div>
    </section>
  );
}