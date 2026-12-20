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

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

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

const TIERS = {
  basic: { label: "Standard", icon: null, bar: "#C3C6D7" },
  pro: { label: "Recommended", icon: Sparkles, bar: "var(--brand-accent)" },
  max: { label: "Flagship", icon: Crown, bar: "var(--brand-primary)" },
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
  const price = plan.price?.[billingMode] ?? plan.price?.monthly ?? 0;
  const tier = TIERS[planId] || TIERS.basic;
  const TierIcon = tier.icon;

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
    <article
      style={{ animationDelay: `${index * 60}ms`, borderTop: `3px solid ${tier.bar}` }}
      className={`flex flex-col bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] border-t-0 rounded-none ${
        isCurrent ? "outline outline-2 outline-[#15803D] dark:outline-emerald-500" : ""
      }`}
    >
      <div className="flex flex-col flex-1 p-4 gap-4">
        {/* Tier + current marker */}
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
            {TierIcon && <TierIcon className="h-3.5 w-3.5" />}
            {tier.label}
          </span>
          {isCurrent && (
            <span className="sp-badge-dot">
              <i aria-hidden="true" />
              Current
            </span>
          )}
        </div>

        {/* Plan header */}
        <div>
          <h3
            style={FONT_HEADLINE}
            className="text-[20px] leading-[26px] tracking-[-0.25px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
          >
            {plan.name}
          </h3>
          {plan.tagline && (
            <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              {plan.tagline}
            </p>
          )}
        </div>

        {/* Price */}
        <div className="pb-4 border-b border-[#C3C6D7] dark:border-[#434654]">
          <div className="flex items-baseline gap-1">
            <span
              style={FONT_MONO}
              className="text-[28px] leading-[30px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
            >
              {plan.currency}
              {Number(price).toLocaleString("en-NG")}
            </span>
            <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
              /{billingMode === "annual" ? "year" : "month"}
            </span>
          </div>
          {billingMode === "annual" && plan.price?.monthly && (
            <p
              style={FONT_MONO}
              className="text-[11px] leading-[16px] text-[#15803D] dark:text-emerald-400 mt-1 tabular-nums"
            >
              {plan.currency}
              {Math.round(price / 12).toLocaleString("en-NG")}/mo · saves {plan.currency}
              {(plan.price.monthly * 12 - price).toLocaleString("en-NG")}/yr
            </p>
          )}
        </div>

        {/* CTA */}
        <button
          type="button"
          onClick={() => onSelect?.(planId)}
          className={`w-full ${isCurrent && status === "active" ? "sp-btn-outline" : "sp-btn-primary"}`}
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </button>

        {/* Included capacity */}
        <div>
          <p className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
            Included capacity
          </p>
          <dl className="mt-1">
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
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-[#C3C6D7]/70 dark:border-[#434654]/70 text-[12px] leading-[16px]"
                >
                  <dt className="text-[#434654] dark:text-[#C3C6D7]">{LIMIT_LABELS[key] || key}</dt>
                  <dd
                    style={FONT_MONO}
                    className={`font-semibold tabular-nums ${
                      display === "—"
                        ? "text-[#737686] dark:text-[#8E93A3]"
                        : rawVal === null
                        ? "text-[#003CA4] dark:text-[#B4C5FF]"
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

        {/* Feature access */}
        <div className="flex-1 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
              Feature access
            </p>
            <span
              style={FONT_MONO}
              className="text-[11px] font-semibold tabular-nums text-[#003CA4] dark:text-[#B4C5FF]"
            >
              {includedCount} of {totalCount}
            </span>
          </div>

          {visibleGroups.map((group) => (
            <div key={group.id}>
              <p className="text-[10px] leading-[14px] font-semibold uppercase tracking-[0.5px] text-[#737686] dark:text-[#8E93A3] mb-1">
                {group.label}
              </p>
              <ul>
                {group.keys.map((key) => {
                  const allowed = Boolean(plan.features?.[key]);
                  return (
                    <li
                      key={key}
                      className="flex items-start gap-2 py-1 text-[12px] leading-[16px]"
                    >
                      {allowed ? (
                        <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#15803D] dark:text-emerald-400" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#737686]/70" />
                      )}
                      <span
                        className={
                          allowed
                            ? "text-[#191B23] dark:text-[#E1E2ED]"
                            : "text-[#737686] line-through decoration-[#C3C6D7]"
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

        {/* Full list toggle */}
        {FEATURE_GROUPS.length > 2 && (
          <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllFeatures((v) => !v)}
              className="sp-btn-text"
            >
              <span>
                {showAllFeatures ? "Show fewer features" : `Compare all ${totalCount} features`}
              </span>
              {showAllFeatures ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}