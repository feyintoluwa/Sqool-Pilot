import { useState } from "react";
import { Section, SectionHead, AppButton } from "./primitives";
import { PLANS, PLAN_ORDER, formatLimitValue } from "@/lib/subscriptionConfig";
import { authLinkProps } from "@/lib/appDomain";
import { saveSelectedPlan } from "@/lib/planSelection";

function formatNaira(n) {
  return `₦${Number(n || 0).toLocaleString("en-NG")}`;
}

const PLAN_HIGHLIGHTS = {
  basic: [
    "Admin, teacher & parent portals (PWA)",
    "Student records, student photos & auto admission numbers",
    "Daily student & manual staff attendance",
    "Grades, report cards & auto signature cleanup",
    "Fee structures, records & balances",
    "150 AI credits/mo + cached schemes of work",
    "Notices, email & in-app alerts",
  ],
  pro: [
    "Everything in Basic",
    "Clean report card & fee statement PDFs",
    "Automated teacher comments & auto-graduation",
    "School calendar & automatic timetable solver",
    "Geofenced, per-level & face staff clock-in",
    "Fee installments & parent payment proof queue",
    "Public careers page, onboarding & 2 job listings",
    "500 AI credits/mo, teacher allowances & Web Push",
  ],
  max: [
    "Everything in Pro",
    "Unlimited students & staff accounts",
    "Bulk term report card PDF export",
    "Timetable substitutions & multi-version drafts",
    "Bulk school archive & CSV exports",
    "Embeddable careers widget & unlimited job listings",
    "1,500 AI credits/mo + ledger CSV export",
    "Dedicated onboarding & priority support",
  ],
};

export default function Pricing() {
  const [billingMode, setBillingMode] = useState("monthly");

  return (
    <Section id="pricing">
      <div className="space-y-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHead
            eyebrow="Pricing"
            title="One flat price per school, not per student."
            lede="Choose Basic, Pro, or Max in Naira. Your bill stays flat within your plan's capacity, with optional AI credit top-ups whenever you need more."
          />

          <div className="inline-flex self-start border border-border bg-surface-sunken p-1 gap-1 shrink-0">
            {["monthly", "annual"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setBillingMode(mode)}
                className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                  billingMode === mode
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-ink"
                }`}
              >
                {mode}
                {mode === "annual" && (
                  <span
                    className={`ml-1.5 font-mono text-[0.625rem] ${
                      billingMode === "annual" ? "text-primary-foreground/90" : "text-primary"
                    }`}
                  >
                    -21%
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[0.9375rem] font-medium text-ink">
          Every school starts with a 7-day free trial, no card needed.
        </p>

        <div className="grid gap-5 md:grid-cols-3">
          {PLAN_ORDER.map((planId) => {
            const plan = PLANS[planId];
            if (!plan) return null;
            const amount = plan.price?.[billingMode] ?? plan.price?.monthly ?? 0;
            const highlights = PLAN_HIGHLIGHTS[planId] || [];

            return (
              <div
                key={plan.id}
                className={`flex flex-col border bg-surface p-6 ${
                  plan.recommended
                    ? "border-primary ring-1 ring-primary"
                    : planId === "max"
                    ? "border-border-strong"
                    : "border-border"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[1.125rem] font-semibold text-ink">{plan.name}</h3>
                  {plan.recommended ? (
                    <span className="bg-primary px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-wider text-primary-foreground">
                      Recommended
                    </span>
                  ) : planId === "max" ? (
                    <span className="border border-primary/30 bg-primary-tint px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-wider text-primary dark:text-[#93B4FF]">
                      Flagship
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-[0.875rem] text-muted-foreground">{plan.tagline}</p>

                <p className="mt-5 font-mono text-[1.75rem] font-medium text-ink tabular-nums">
                  {formatNaira(amount)}
                  <span className="ml-1 font-sans text-[0.875rem] font-normal text-muted-foreground">
                    /{billingMode === "annual" ? "year" : "month"}
                  </span>
                </p>

                <dl className="mt-5 space-y-2 border-t border-border pt-4">
                  {[
                    { label: "Students", value: formatLimitValue("students", plan.limits.students) },
                    { label: "Staff accounts", value: formatLimitValue("staff", plan.limits.staff) },
                    { label: "Sub-admin accounts", value: formatLimitValue("subAdmins", plan.limits.subAdmins) },
                    { label: "File storage", value: formatLimitValue("storageGB", plan.limits.storageGB) },
                    {
                      label: "AI credits / mo",
                      value: `${formatLimitValue("aiCreditsMonthly", plan.limits.aiCreditsMonthly)} cr`,
                    },
                  ].map((l) => (
                    <div key={l.label} className="flex justify-between text-[0.875rem]">
                      <dt className="text-muted-foreground">{l.label}</dt>
                      <dd className="font-mono text-ink tabular-nums">{l.value}</dd>
                    </div>
                  ))}
                </dl>

                <ul className="mt-5 space-y-2 border-t border-border pt-4 flex-1">
                  {highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-[0.875rem] leading-relaxed text-muted-foreground"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>

                <div className="mt-6 pt-4 border-t border-border">
                  <AppButton
                    {...authLinkProps(`/school-register?plan=${plan.id}&billing=${billingMode}`)}
                    variant={plan.recommended ? "primary" : "outline"}
                    className="w-full min-h-[44px]"
                    onClick={() => saveSelectedPlan(plan.id, billingMode)}
                  >
                    Start free with {plan.name}
                  </AppButton>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Section>
  );
}