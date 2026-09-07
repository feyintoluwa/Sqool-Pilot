import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Lock, Crown, Sparkles, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { PLANS, FEATURE_LABELS } from "@/lib/subscriptionConfig";

const cycles = [
  { key: "monthly", label: "Monthly" },
  { key: "termly", label: "Termly" },
  { key: "annual", label: "Annual" },
];

const LIMIT_LABELS = {
  students: "Students",
  staff: "Staff Accounts",
  subAdmins: "Sub-Admin Accounts",
  storageGB: "File Storage",
};

const planOrder = ["basic", "pro"];

export default function Pricing() {
  const [cycle, setCycle] = useState("monthly");
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");

  return (
    <section id="pricing" className="py-16 px-4 sm:px-8 bg-muted/40">
      <div className="max-w-5xl mx-auto">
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

        <div className="grid md:grid-cols-2 gap-6 items-start max-w-3xl mx-auto">
          {planOrder.map((planId, i) => {
            const plan = PLANS[planId];
            const isPro = planId === "pro";
            const price = plan.price[cycle] || plan.price.monthly;

            return (
              <motion.div key={planId} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className={`relative rounded-2xl border-2 overflow-hidden ${isPro ? "border-violet-400 bg-gradient-to-b from-violet-50 to-white shadow-lg shadow-violet-100" : "border-border bg-card shadow-sm"}`}>
                {plan.recommended && (
                  <div className="absolute top-0 right-0 bg-violet-600 text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> RECOMMENDED
                  </div>
                )}
                <div className="p-6 sm:p-8">
                  <div className="flex items-center gap-3 mb-4">
                    <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${isPro ? "bg-violet-100" : "bg-primary/10"}`}>
                      {isPro ? <Crown className="h-5 w-5 text-violet-600" /> : <Sparkles className="h-5 w-5 text-primary" />}
                    </div>
                    <h3 className="text-xl font-bold">{plan.name}</h3>
                  </div>

                  <div className="mb-6">
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold">{plan.currency}{price.toLocaleString()}</span>
                      <span className="text-sm text-muted-foreground">/{cycle === "annual" ? "year" : cycle === "termly" ? "term" : "month"}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5 mb-6 pb-6 border-b border-border">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Limits</p>
                    {Object.entries(plan.limits).map(([key, val]) => (
                      <div key={key} className="flex items-center gap-2.5 text-sm">
                        <div className={`h-5 w-5 rounded-md flex items-center justify-center ${isPro ? "bg-violet-100 text-violet-600" : "bg-primary/10 text-primary"}`}>
                          <Check className="h-3 w-3" />
                        </div>
                        <span className="font-medium">{key === "storageGB" ? `${val}GB` : val} {LIMIT_LABELS[key] || key}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 mb-8">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Features</p>
                    {Object.entries(plan.features).map(([key, allowed]) => (
                      <div key={key} className="flex items-center gap-2.5 text-sm">
                        {allowed ? (
                          <div className={`h-5 w-5 rounded-md flex items-center justify-center ${isPro ? "bg-violet-100 text-violet-600" : "bg-emerald-100 text-emerald-600"}`}>
                            <Check className="h-3 w-3" />
                          </div>
                        ) : (
                          <div className="h-5 w-5 rounded-md flex items-center justify-center bg-muted text-muted-foreground">
                            <Lock className="h-3 w-3" />
                          </div>
                        )}
                        <span className={allowed ? "font-medium" : "text-muted-foreground"}>{FEATURE_LABELS[key] || key}</span>
                      </div>
                    ))}
                  </div>

                  <Button onClick={start} className={`w-full h-11 rounded-xl font-semibold ${isPro ? "bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-300/30" : ""}`}>
                    Get Started <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              </motion.div>
            );
          })}
        </div>
        <p className="text-center text-xs text-muted-foreground mt-6">Pricing shown in Naira. Termly and annual options offer savings versus monthly billing.</p>
      </div>
    </section>
  );
}