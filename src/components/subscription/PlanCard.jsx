import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check, Lock, Crown, Sparkles, ArrowRight } from "@/lib/icons";
import { PLANS, FEATURE_LABELS } from "@/lib/subscriptionConfig";
import { motion } from "framer-motion";

const LIMIT_LABELS = {
  students: "Students",
  staff: "Staff Accounts",
  subAdmins: "Sub-Admin Accounts",
  storageGB: "File Storage",
};

export default function PlanCard({ planId, currentPlan, status, billingMode = "monthly", onSelect, index = 0 }) {
  const plan = PLANS[planId];
  if (!plan) return null;

  const isCurrent = currentPlan === planId && ["trial", "active"].includes(status);
  const isPro = planId === "pro";
  const price = plan.price?.[billingMode] || plan.price?.monthly;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.12, duration: 0.4 }}
      className={`relative rounded-2xl border-2 overflow-hidden transition-all duration-300 hover:shadow-xl hover:-translate-y-1 ${
        isPro
          ? "border-primary dark:border-primary-deep bg-gradient-to-b from-primary-tint to-white dark:from-primary-tint dark:to-card shadow-lg shadow-primary-tint-strong/40"
          : "border-border bg-card shadow-sm"
      } ${isCurrent ? "ring-2 ring-primary ring-offset-2" : ""}`}
    >
      {/* Recommended badge */}
      {plan.recommended && (
        <div className="absolute top-0 right-0">
          <div className="bg-primary text-primary-foreground text-[10px] font-bold px-3 py-1 rounded-bl-xl flex items-center gap-1">
            <Sparkles className="h-3 w-3" /> RECOMMENDED
          </div>
        </div>
      )}

      <div className="p-6 sm:p-8">
        {/* Plan name + badge */}
        <div className="flex items-center gap-3 mb-4">
          <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${isPro ? "bg-primary-tint-strong dark:bg-primary-tint" : "bg-primary/10"}`}>
            {isPro ? <Crown className="h-5 w-5 text-primary-deep dark:text-primary" /> : <Sparkles className="h-5 w-5 text-primary" />}
          </div>
          <div>
            <h3 className="text-xl font-bold">{plan.name}</h3>
            {isCurrent && <Badge className="bg-success/10 text-success text-[10px] mt-0.5">Current Plan</Badge>}
          </div>
        </div>

        {/* Price */}
        <div className="mb-6">
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-extrabold">{plan.currency}{price?.toLocaleString()}</span>
            <span className="text-sm text-muted-foreground">/{billingMode === "annual" ? "year" : billingMode === "termly" ? "term" : "month"}</span>
          </div>
        </div>

        {/* Limits */}
        <div className="space-y-2.5 mb-6 pb-6 border-b border-border">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Limits</p>
          {Object.entries(plan.limits).map(([key, val]) => (
            <div key={key} className="flex items-center gap-2.5 text-sm">
              <div className={`h-5 w-5 rounded-md flex items-center justify-center ${isPro ? "bg-primary-tint-strong dark:bg-primary-tint text-primary-deep dark:text-primary" : "bg-primary/10 text-primary"}`}>
                <Check className="h-3 w-3" />
              </div>
              <span className="font-medium">
                {key === "storageGB" ? `${val}GB` : val} {LIMIT_LABELS[key] || key}
              </span>
            </div>
          ))}
        </div>

        {/* Features */}
        <div className="space-y-2 mb-8">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Features</p>
          {Object.entries(plan.features).map(([key, allowed]) => (
            <div key={key} className="flex items-center gap-2.5 text-sm">
              {allowed ? (
                <div className={`h-5 w-5 rounded-md flex items-center justify-center ${isPro ? "bg-primary-tint-strong dark:bg-primary-tint text-primary-deep dark:text-primary" : "bg-success/10 dark:bg-success/15 text-success"}`}>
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

        {/* CTA */}
        {isCurrent && status === "active" ? (
          <Button onClick={() => onSelect?.(planId)} className="w-full h-11 rounded-xl" variant="secondary">
            Renew plan
          </Button>
        ) : (
          <Button
            onClick={() => onSelect?.(planId)}
            className={`w-full h-11 rounded-xl font-semibold ${isPro ? "bg-primary hover:bg-primary-deep text-primary-foreground shadow-lg shadow-primary/20" : ""}`}
          >
            {status !== "trial" && currentPlan === "basic" && planId === "pro" ? "Upgrade" : "Subscribe"}
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        )}
      </div>
    </motion.div>
  );
}