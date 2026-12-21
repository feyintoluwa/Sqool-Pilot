import { Dialog, DialogContent } from "@/components/ui/dialog";
import Icon from "@/components/ui/icon";
import {
  PLANS,
  FEATURE_LABELS,
  getRequiredPlan,
  formatLimitValue,
} from "@/lib/subscriptionConfig";
import { useNavigate } from "react-router-dom";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const PLAN_BENEFITS = {
  pro: [
    "Clean report card & fee statement PDFs",
    "Geofenced, per-level & face staff clock-in",
    "Up to 800 students, 60 staff & 10GB storage",
    "Automatic timetable, calendar & HR careers page",
    "500 AI credits/mo, Web Push & priority WhatsApp support",
  ],
  max: [
    "Unlimited students & staff · 10 sub-admins",
    "Bulk term report card PDF export & CSV archive export",
    "Timetable substitutions & multi-version drafts",
    "Embeddable careers widget & unlimited job board listings",
    "1,500 AI credits/mo, 50GB storage & dedicated onboarding",
  ],
};

/**
 * UpgradeModal — shown when user tries to access a locked feature.
 * Matches Stitch "Upgrade to Pro" sharp-edge modal design.
 */
export default function UpgradeModal({
  open,
  onClose,
  featureKey,
  currentPlan = "basic",
  userRole = "admin",
}) {
  const navigate = useNavigate();
  const isAdmin = userRole === "admin";
  const requiredPlan = featureKey ? getRequiredPlan(featureKey) : "pro";
  const featureLabel = featureKey
    ? FEATURE_LABELS[featureKey] || featureKey
    : "this feature";
  const requiredPlanInfo = PLANS[requiredPlan] || PLANS.pro;
  const currentPlanInfo = PLANS[currentPlan] || PLANS.basic;

  const requiredPlanName = requiredPlanInfo?.name || "Pro";
  const currentPlanName = currentPlanInfo?.name || "Basic";
  const monthlyPrice = requiredPlanInfo?.price?.monthly ?? 20000;
  const benefits = PLAN_BENEFITS[requiredPlan] || [
    featureLabel,
    requiredPlanInfo?.limits?.students == null
      ? "Unlimited students & staff"
      : `Up to ${formatLimitValue("students", requiredPlanInfo.limits.students)} students`,
    `${formatLimitValue("storageGB", requiredPlanInfo?.limits?.storageGB)} private file storage`,
    `${formatLimitValue("aiCreditsMonthly", requiredPlanInfo?.limits?.aiCreditsMonthly)} monthly AI credits`,
  ];

  const handleUpgrade = () => {
    onClose?.();
    navigate("/admin/subscription");
  };

  // Non-admins: same sharp-edge Stitch modal language with contact-admin notice
  if (!isAdmin) {
    return (
      <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
        <DialogContent
          style={FONT_BODY}
          className="max-w-[374px] w-[calc(100%-2rem)] p-4 sm:p-5 bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] border border-[#C3C6D7] dark:border-[#434654] border-t-4 border-t-[#0A52D4] rounded-none sm:rounded-none shadow-none [&>button.absolute]:hidden flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-1 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] rounded-none">
              Current plan: {currentPlanName}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white flex items-center justify-center rounded-none"
            >
              <Icon name="close" style={{ fontSize: "18px" }} />
            </button>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-11 h-11 bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] border border-[#0A52D4]/20 flex items-center justify-center shrink-0 rounded-none">
              <Icon name="lock" style={{ fontSize: "22px" }} />
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Feature unavailable
              </h2>
              <p className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
                <strong>{featureLabel}</strong> requires the Sqool Pilot{" "}
                <strong>{requiredPlanName}</strong> plan. Please contact your school administrator to
                unlock it.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full inline-flex items-center justify-center px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
          >
            Close
          </button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent
        style={FONT_BODY}
        className="max-w-[390px] w-[calc(100%-2rem)] p-4 sm:p-5 bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] border border-[#C3C6D7] dark:border-[#434654] border-t-4 border-t-[#0A52D4] rounded-none sm:rounded-none shadow-none [&>button.absolute]:hidden flex flex-col gap-4"
      >
        {/* Top Bar: Current Plan Badge + Dismiss */}
        <div className="flex items-center justify-between gap-2">
          <span className="px-2 py-1 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] rounded-none">
            Current plan: {currentPlanName}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade prompt"
            className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white flex items-center justify-center rounded-none transition-colors"
          >
            <Icon name="close" style={{ fontSize: "18px" }} />
          </button>
        </div>

        {/* Feature Lock Message */}
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] border border-[#0A52D4]/20 flex items-center justify-center shrink-0 rounded-none">
            <Icon name="lock" style={{ fontSize: "22px" }} />
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <h2
              style={FONT_HEADLINE}
              className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED] text-balance"
            >
              Upgrade to {requiredPlanName} to access this feature
            </h2>
            <p className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7] text-pretty">
              You&apos;re on the {currentPlanName} plan. Upgrade to Sqool Pilot {requiredPlanName} to
              unlock <strong className="text-[#191B23] dark:text-[#E1E2ED]">{featureLabel}</strong>{" "}
              and full school operations.
            </p>
          </div>
        </div>

        {/* Required Plan Benefits Box */}
        <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              {requiredPlanName.toUpperCase()} PLAN BENEFITS
            </span>
            <span
              style={FONT_MONO}
              className="text-[11px] leading-[14px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] tabular-nums"
            >
              {requiredPlanInfo?.currency || "₦"}
              {Number(monthlyPrice).toLocaleString("en-NG")}/mo
            </span>
          </div>

          <ul className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2 flex flex-col gap-1.5">
            {benefits.map((item) => (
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
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleUpgrade}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100"
          >
            <Icon name="workspace_premium" style={{ fontSize: "18px" }} />
            <span>Upgrade to {requiredPlanName}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full inline-flex items-center justify-center px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
          >
            Maybe later
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
