import { useState } from "react";
import { Check, Lock, Crown, Sparkles, ArrowRight, ChevronDown, ChevronUp } from "@/lib/icons";
import {
  PLANS,
  PLAN_ORDER,
  LIMIT_LABELS,
  FEATURE_LABELS,
  FEATURE_GROUPS,
  formatLimitValue,
} from "@/lib/subscriptionConfig";

const DISPLAY_LIMIT_KEYS = [
  "students",
  "staff",
  "subAdmins",
  "storageGB",
  "aiCreditsMonthly",
  "jobBoardListings",
  "aiQuestionsMax",
  "auditLogRetentionDays",
];

const PLAN_BADGES = {
  basic: null,
  pro: { label: "RECOMMENDED", icon: Sparkles, cls: "bg-[#0A52D4] text-white" },
  max: { label: "FLAGSHIP", icon: Crown, cls: "bg-[#191B23] text-white dark:bg-[#B4C5FF] dark:text-[#002D7E]" },
};

export default function PlanCard({
  planId,
  currentPlan,
  status,
  billingMode = "monthly",
  onSelect,
  index = 0,
}) {
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const plan = PLANS[planId];
  if (!plan) return null;

  const isCurrent = currentPlan === planId && ["trial", "active"].includes(status);
  const isPro = planId === "pro";
  const isMax = planId === "max";
  const price = plan.price?.[billingMode] ?? plan.price?.monthly ?? 0;
  const badge = PLAN_BADGES[planId];
  const BadgeIcon = badge?.icon;

  const currentIdx = PLAN_ORDER.indexOf(currentPlan);
  const targetIdx = PLAN_ORDER.indexOf(planId);

  let ctaLabel = "Start a two weeks free trial";
  if (isCurrent && status === "active") {
    ctaLabel = "Renew plan";
  } else if (status === "active" && currentIdx >= 0 && targetIdx > currentIdx) {
    ctaLabel = `Upgrade to ${plan.name}`;
  } else if (status === "active" && currentIdx >= 0 && targetIdx < currentIdx) {
    ctaLabel = `Switch to ${plan.name}`;
  }

  const includedCount = FEATURE_GROUPS.reduce(
    (sum, g) => sum + g.keys.filter((k) => plan.features?.[k]).length,
    0
  );
  const totalCount = FEATURE_GROUPS.reduce((sum, g) => sum + g.keys.length, 0);

  const visibleGroups = showAllFeatures ? FEATURE_GROUPS : FEATURE_GROUPS.slice(0, 2);

  return (
    <div
      style={{ animationDelay: `${index * 60}ms` }}
      className={`relative flex flex-col border bg-white dark:bg-[#1D1F27] rounded-none transition-colors ${
        isPro
          ? "border-[#0A52D4] ring-1 ring-[#0A52D4] shadow-sm"
          : isMax
          ? "border-[#191B23] dark:border-[#B4C5FF]/60"
          : "border-[#C3C6D7] dark:border-[#434654]"
      } ${isCurrent ? "ring-2 ring-emerald-600 ring-offset-2 dark:ring-offset-[#11131B]" : ""}`}
    >
      {/* Top Tier Badge Strip */}
      {badge && (
        <div
          className={`px-3 py-1 text-[10px] font-bold tracking-[0.8px] uppercase flex items-center justify-center gap-1.5 ${badge.cls}`}
        >
          {BadgeIcon && <BadgeIcon className="h-3 w-3" />}
          <span>{badge.label}</span>
        </div>
      )}

      <div className="p-5 sm:p-6 flex flex-col flex-1">
        {/* Plan header */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3
              style={{ fontFamily: "'Red Hat Text', sans-serif" }}
              className="text-xl font-bold tracking-[-0.2px] text-[#191B23] dark:text-[#E1E2ED]"
            >
              {plan.name}
            </h3>
            {plan.tagline && (
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5 leading-snug">
                {plan.tagline}
              </p>
            )}
          </div>
          {isCurrent && (
            <span className="shrink-0 px-2 py-0.5 bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-[0.5px] rounded-none">
              Current
            </span>
          )}
        </div>

        {/* Price */}
        <div className="mb-5 pb-5 border-b border-[#C3C6D7] dark:border-[#434654]">
          <div className="flex items-baseline gap-1">
            <span
              style={{ fontFamily: "'Spline Sans Mono', monospace" }}
              className="text-[28px] leading-none font-bold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
            >
              {plan.currency}
              {Number(price).toLocaleString("en-NG")}
            </span>
            <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
              /{billingMode === "annual" ? "year" : "month"}
            </span>
          </div>
          {billingMode === "annual" && plan.price?.monthly && (
            <p className="text-[11px] text-[#15803D] dark:text-emerald-400 font-medium mt-1 tabular-nums">
              Equivalent to {plan.currency}
              {Math.round(price / 12).toLocaleString("en-NG")}/mo — save{" "}
              {plan.currency}
              {(plan.price.monthly * 12 - price).toLocaleString("en-NG")}/yr
            </p>
          )}
        </div>

        {/* CTA Button (above dense specs for instant conversion on mobile) */}
        <button
          type="button"
          onClick={() => onSelect?.(planId)}
          className={`w-full h-11 mb-5 px-4 flex items-center justify-center gap-2 text-[13px] font-bold uppercase tracking-[0.4px] rounded-none transition-colors ${
            isCurrent && status === "active"
              ? "bg-[#E7E7F2] dark:bg-[#2A2D38] text-[#191B23] dark:text-[#E1E2ED] border border-[#C3C6D7] dark:border-[#434654] hover:bg-[#DBE1FF]/60"
              : isPro
              ? "bg-[#0A52D4] hover:bg-[#003CA4] text-white"
              : isMax
              ? "bg-[#191B23] hover:bg-[#2B2F3C] text-white dark:bg-[#B4C5FF] dark:text-[#002D7E] dark:hover:bg-[#DBE1FF]"
              : "bg-white dark:bg-[#191B23] hover:bg-[#F3F3FE] dark:hover:bg-[#2A2D38] text-[#0A52D4] dark:text-[#B4C5FF] border border-[#0A52D4] dark:border-[#B4C5FF]"
          }`}
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </button>

        {/* Plan Limits */}
        <div className="mb-5 pb-5 border-b border-[#C3C6D7] dark:border-[#434654]">
          <p className="text-[10px] font-bold uppercase tracking-[0.7px] text-[#434654] dark:text-[#C3C6D7] mb-2.5">
            Included Capacity
          </p>
          <dl className="space-y-1.5">
            {DISPLAY_LIMIT_KEYS.map((key) => {
              if (!(key in (plan.limits || {}))) return null;
              const rawVal = plan.limits[key];
              const display =
                key === "aiQuestionsMax"
                  ? `Up to ${rawVal}`
                  : key === "jobBoardListings" && rawVal === 0
                  ? "—"
                  : formatLimitValue(key, rawVal);
              return (
                <div key={key} className="flex items-center justify-between gap-2 text-[12px]">
                  <dt className="text-[#434654] dark:text-[#C3C6D7]">
                    {LIMIT_LABELS[key] || key}
                  </dt>
                  <dd
                    style={{ fontFamily: "'Spline Sans Mono', monospace" }}
                    className={`font-semibold tabular-nums ${
                      display === "—"
                        ? "text-muted-foreground"
                        : rawVal === null
                        ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                        : "text-[#191B23] dark:text-[#E1E2ED]"
                    }`}
                  >
                    {display}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        {/* Grouped Features */}
        <div className="flex-1 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.7px] text-[#434654] dark:text-[#C3C6D7]">
              Feature Access
            </p>
            <span
              style={{ fontFamily: "'Spline Sans Mono', monospace" }}
              className="text-[10px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] tabular-nums"
            >
              {includedCount}/{totalCount}
            </span>
          </div>

          {visibleGroups.map((group) => (
            <div key={group.id}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-muted-foreground mb-1.5">
                {group.label}
              </p>
              <ul className="space-y-1.5">
                {group.keys.map((key) => {
                  const allowed = Boolean(plan.features?.[key]);
                  return (
                    <li key={key} className="flex items-start gap-2 text-[12px] leading-snug">
                      {allowed ? (
                        <Check
                          className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${
                            isPro
                              ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        />
                      ) : (
                        <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground/60" />
                      )}
                      <span
                        className={
                          allowed
                            ? "text-[#191B23] dark:text-[#E1E2ED]"
                            : "text-muted-foreground/75 line-through decoration-muted-foreground/30"
                        }
                      >
                        {FEATURE_LABELS[key] || key}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Toggle Full Feature List */}
        {FEATURE_GROUPS.length > 2 && (
          <button
            type="button"
            onClick={() => setShowAllFeatures((v) => !v)}
            className="mt-4 pt-3 border-t border-[#C3C6D7] dark:border-[#434654] w-full flex items-center justify-center gap-1 text-[11px] font-semibold uppercase tracking-[0.5px] text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
          >
            {showAllFeatures ? (
              <>
                <span>Show fewer features</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <span>Compare all {totalCount} features</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
