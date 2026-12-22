import { useState } from "react";
import { getRequiredPlan, FEATURE_LABELS, PLANS } from "@/lib/subscriptionConfig";
import UpgradeModal from "./UpgradeModal";
import Icon from "@/components/ui/icon";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

export default function PageFeatureLocked({
  featureKey,
  subscription,
  title,
  description,
  userRole = "admin",
}) {
  const [open, setOpen] = useState(false);
  const reqPlanId = getRequiredPlan(featureKey);
  const reqPlan = PLANS[reqPlanId];
  const label = title || FEATURE_LABELS[featureKey] || "Premium Feature";

  return (
    <div style={FONT_BODY} className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] pb-24">
      <div className="bg-[#0A52D4] text-white px-4 sm:px-6 pt-5 pb-6 border-b border-[#0842AE]">
        <div className="max-w-4xl mx-auto">
          <p className="text-[11px] tracking-[0.8px] uppercase font-semibold text-white/75 mb-1">
            {reqPlan?.name || "Pro"} Plan Feature
          </p>
          <h1 style={FONT_HEADLINE} className="text-[24px] sm:text-[28px] font-bold leading-tight">
            {label}
          </h1>
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto bg-[#F3F3FE] dark:bg-[#191B23] border border-[#0A52D4]/30 flex items-center justify-center">
            <Icon name="lock" style={{ fontSize: "24px" }} className="text-[#0A52D4] dark:text-[#B4C5FF]" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]">
              Requires {reqPlan?.name || "Pro"} Plan
            </span>
            <h2 style={FONT_HEADLINE} className="text-[20px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              Unlock {label}
            </h2>
            <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] leading-relaxed">
              {description ||
                `Upgrade your school subscription to the ${reqPlan?.name || "Pro"} plan to access ${label} and automate more of your daily school operations.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] rounded-none"
          >
            <Icon name="workspace_premium" style={{ fontSize: "18px" }} />
            View {reqPlan?.name || "Pro"} Plan & Upgrade
          </button>
        </div>
      </div>

      <UpgradeModal
        open={open}
        onClose={() => setOpen(false)}
        featureKey={featureKey}
        currentPlan={subscription?.current_plan || "basic"}
        userRole={userRole}
      />
    </div>
  );
}
