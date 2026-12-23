import { useState } from "react";
import Icon from "@/components/ui/icon";
import {
  PLANS,
  PLAN_ORDER,
  LIMIT_LABELS,
  FEATURE_LABELS,
  FEATURE_GROUPS,
  formatLimitValue,
} from "@/lib/subscriptionConfig";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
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

const QUICK_HIGHLIGHTS = {
  basic: [
    "Up to 200 students, 15 staff & 1 sub-admin",
    "1GB R2 storage & 150 monthly AI credits",
    "Attendance, grades, fees & parent/teacher portals",
  ],
  pro: [
    "Up to 800 students, 60 staff & 3 sub-admins",
    "10GB storage, 500 AI credits/mo & Web Push alerts",
    "Clean PDFs, geofence clock-in, timetable & HR careers",
  ],
  max: [
    "Unlimited students & staff · 10 sub-admins",
    "50GB storage & 1,500 monthly AI credits",
    "Bulk term PDFs, substitutions, embeds & CSV exports",
  ],
};

export default function PlanCard({
  planId,
  currentPlan,
  status,
  billingMode = "monthly",
  activeCycle = "monthly",
  remainingDays = null,
  expiryDate = null,
  scheduledPlan = null,
  scheduledBillingMode = null,
  isSuggested = false,
  onSelect,
}) {
  const [expanded, setExpanded] = useState(false);
  const plan = PLANS[planId];
  if (!plan) return null;

  const isSamePlanAndCycle = currentPlan === planId && activeCycle === billingMode;
  const isBillingCycleUpgrade =
    status === "active" &&
    currentPlan === planId &&
    activeCycle === "monthly" &&
    billingMode === "annual";
  const isBillingCycleDowngrade =
    status === "active" &&
    currentPlan === planId &&
    activeCycle === "annual" &&
    billingMode === "monthly";
  const isCurrent =
    (status === "trial" && currentPlan === planId) ||
    (status === "active" && isSamePlanAndCycle);
  const isScheduledTarget = Boolean(
    scheduledPlan &&
      scheduledPlan === planId &&
      (!scheduledBillingMode || scheduledBillingMode === billingMode)
  );
  const isActiveUnexpired =
    isCurrent && status === "active" && (remainingDays === null || remainingDays > 0);
  const isSamePlanDueForRenewal =
    currentPlan === planId &&
    (status === "grace" ||
      status === "expired" ||
      (status === "active" && isSamePlanAndCycle && remainingDays !== null && remainingDays <= 0));
  const isPro = planId === "pro";
  const isMax = planId === "max";
  const price = plan.price?.[billingMode] ?? plan.price?.monthly ?? 0;

  const currentIdx = PLAN_ORDER.indexOf(currentPlan);
  const targetIdx = PLAN_ORDER.indexOf(planId);
  const isUpgrade =
    (status === "active" && currentIdx >= 0 && targetIdx > currentIdx) ||
    isBillingCycleUpgrade ||
    (!isCurrent && status !== "active" && !isSamePlanDueForRenewal && (isPro || isMax));
  const isSwitchDown =
    (status === "active" && currentIdx >= 0 && targetIdx < currentIdx) ||
    isBillingCycleDowngrade;

  let ctaLabel = `Start ${plan.name} trial`;
  if (isScheduledTarget) {
    ctaLabel = "Scheduled for Next Cycle";
  } else if (isActiveUnexpired) {
    ctaLabel = "Current Active Plan";
  } else if (isSamePlanDueForRenewal) {
    ctaLabel = `Renew ${plan.name}`;
  } else if (isCurrent && status === "trial") {
    ctaLabel = `Activate ${plan.name}`;
  } else if (isBillingCycleUpgrade) {
    ctaLabel = `Upgrade to ${plan.name} Annual`;
  } else if (isBillingCycleDowngrade) {
    ctaLabel = `Downgrade to ${plan.name} Monthly`;
  } else if (isUpgrade) {
    ctaLabel = `Upgrade to ${plan.name}`;
  } else if (isSwitchDown) {
    ctaLabel = `Downgrade to ${plan.name}`;
  }

  const highlights = QUICK_HIGHLIGHTS[planId] || [];
  const totalFeatureCount = FEATURE_GROUPS.reduce((sum, g) => sum + g.keys.length, 0);
  const includedCount = FEATURE_GROUPS.reduce(
    (sum, g) => sum + g.keys.filter((k) => plan.features?.[k]).length,
    0
  );

  // Match Stitch button variants:
  // 1) Active unexpired current plan or scheduled target -> disabled container
  // 2) Upgrade / trial activation / due renewal -> solid Royal Blue (#0A52D4)
  // 3) Downgrade -> low surface container (#F3F3FE) with hairline outline
  const isDisabled = isActiveUnexpired || isScheduledTarget;
  const ctaClass = isDisabled
    ? "w-full py-2.5 px-3 border border-[#0A52D4]/50 bg-[#DBE1FF]/70 dark:bg-[#334477]/60 text-[#1B2E5F] dark:text-[#DBE1FF] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none cursor-not-allowed opacity-70"
    : isUpgrade || isSamePlanDueForRenewal || (isCurrent && status === "trial")
    ? "w-full py-2.5 px-3 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100"
    : "w-full py-2.5 px-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100";

  return (
    <div
      style={FONT_BODY}
      className={`p-3.5 sm:p-4 flex flex-col gap-3 rounded-none transition-colors ${
        isCurrent
          ? "border-2 border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23]"
          : "border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]"
      }`}
    >
      {/* Top Row: Plan Title + Tagline (left) | Price + Unit (right) */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p
              style={FONT_HEADLINE}
              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
            >
              {plan.name}
            </p>
            {isCurrent && (
              <span className="px-1.5 py-0.5 bg-[#0A52D4] text-white text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none">
                {status === "trial" ? "Trial" : "Current"}
              </span>
            )}
            {isScheduledTarget && (
              <span className="px-1.5 py-0.5 bg-[#FEF3C7] text-[#78350F] border border-[#D97706] dark:bg-amber-950/70 dark:text-amber-200 text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none">
                Scheduled
              </span>
            )}
            {isSuggested && (
              <span className="px-1.5 py-0.5 border border-[#0A52D4] bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none">
                Chosen at sign-up
              </span>
            )}
            {!isCurrent && !isSuggested && plan.recommended && (
              <span className="px-1.5 py-0.5 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none">
                Recommended
              </span>
            )}
            {!isCurrent && isMax && (
              <span className="px-1.5 py-0.5 bg-[#191B23] dark:bg-[#E1E2ED] text-white dark:text-[#11131B] text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none">
                Flagship
              </span>
            )}
          </div>
          <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
            {plan.tagline}
          </p>
        </div>

        <div className="text-right shrink-0">
          <span
            style={FONT_MONO}
            className={`text-[14px] leading-[18px] font-semibold tabular-nums ${
              isCurrent
                ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                : "text-[#191B23] dark:text-[#E1E2ED]"
            }`}
          >
            {plan.currency}
            {Number(price).toLocaleString("en-NG")}
          </span>
          <span className="block text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
            / {billingMode === "annual" ? "year" : "month"}
          </span>
        </div>
      </div>

      {/* Stitch-style concise checkmark highlights */}
      <ul className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2.5 flex flex-col gap-1.5">
        {highlights.map((item) => (
          <li key={item} className="flex items-start gap-2">
            <Icon
              name="check"
              className="text-[#15803D] dark:text-emerald-400 shrink-0 mt-0.5"
              style={{ fontSize: "16px" }}
            />
            <span className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED]">
              {item}
            </span>
          </li>
        ))}
      </ul>

      {/* Expandable full limits & features comparison */}
      {expanded && (
        <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-3 space-y-3">
          <div>
            <p className="text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-1.5">
              CAPACITY LIMITS
            </p>
            <dl className="space-y-1">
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
                      style={FONT_MONO}
                      className={`text-[12px] font-semibold tabular-nums ${
                        rawVal === null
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

          <div className="space-y-2.5 border-t border-[#C3C6D7]/70 dark:border-[#434654]/70 pt-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                INCLUDED FEATURES
              </p>
              <span
                style={FONT_MONO}
                className="text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] tabular-nums"
              >
                {includedCount}/{totalFeatureCount}
              </span>
            </div>
            {FEATURE_GROUPS.map((group) => (
              <div key={group.id}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#737686] dark:text-[#8D90A0] mb-1">
                  {group.label}
                </p>
                <ul className="space-y-1">
                  {group.keys.map((key) => {
                    const allowed = Boolean(plan.features?.[key]);
                    return (
                      <li key={key} className="flex items-start gap-2 text-[12px] leading-[16px]">
                        <Icon
                          name={allowed ? "check" : "lock"}
                          className={
                            allowed
                              ? "text-[#15803D] dark:text-emerald-400 shrink-0 mt-0.5"
                              : "text-[#737686]/70 shrink-0 mt-0.5"
                          }
                          style={{ fontSize: "14px" }}
                        />
                        <span
                          className={
                            allowed
                              ? "text-[#191B23] dark:text-[#E1E2ED]"
                              : "text-[#737686] dark:text-[#8D90A0] line-through decoration-[#737686]/40"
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
        </div>
      )}

      {/* Subtle expand/collapse link + Stitch full-width action button */}
      <div className="mt-auto flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center justify-center gap-1 py-1 text-[11px] leading-[14px] tracking-[0.5px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
        >
          <span>
            {expanded ? "Hide full specs" : `View all limits & features (${includedCount}/${totalFeatureCount})`}
          </span>
          <Icon
            name={expanded ? "expand_less" : "expand_more"}
            style={{ fontSize: "16px" }}
          />
        </button>

        <button
          type="button"
          disabled={isDisabled}
          onClick={() => !isDisabled && onSelect?.(planId)}
          className={ctaClass}
        >
          {ctaLabel}
        </button>
        {isScheduledTarget && expiryDate && expiryDate !== "—" ? (
          <p className="text-[11px] leading-[14px] text-center text-[#78350F] dark:text-amber-300">
            Takes effect on {expiryDate}
          </p>
        ) : isActiveUnexpired && expiryDate && expiryDate !== "—" ? (
          <p className="text-[11px] leading-[14px] text-center text-[#434654] dark:text-[#C3C6D7]">
            Active until {expiryDate}
          </p>
        ) : null}
      </div>
    </div>
  );
}