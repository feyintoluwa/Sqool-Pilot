import { useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import Icon from "@/components/ui/icon";
import { PLANS, getSubscriptionLifecycle } from "@/lib/subscriptionConfig";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function fmtDate(iso) {
  if (!iso) return "";
  try {
    return format(parseISO(String(iso).slice(0, 10)), "dd MMM yyyy");
  } catch {
    return String(iso).slice(0, 10);
  }
}

export default function SubscriptionLockedScreen({
  subscription,
  role = "admin",
  isOwner = false,
  schoolName = "Your school",
}) {
  const navigate = useNavigate();
  const lc = getSubscriptionLifecycle(subscription);
  const planName = PLANS[subscription?.current_plan]?.name || "Basic";
  const isSuspended = lc.effectiveStatus === "suspended";
  const isPending = lc.effectiveStatus === "pending_payment";
  const isTrialEnded = lc.wasTrial && !isSuspended && !isPending;

  const supportPath =
    role === "teacher"
      ? "/teacher/support"
      : role === "parent"
        ? "/parent/support"
        : "/admin/support";

  const title = isSuspended
    ? "School Account Suspended"
    : isPending
      ? "Payment Verification Pending"
      : isTrialEnded
        ? "Your 7-Day Free Trial Has Ended"
        : `Your ${planName} Subscription Has Expired`;

  const description = isSuspended
    ? "This school account has been suspended by platform administration. Please reach out to Sqool Pilot support for assistance."
    : isPending
      ? "Your subscription has expired and your renewal payment proof is currently being reviewed. Access will unlock automatically once approved."
      : isOwner
        ? isTrialEnded
          ? `Your 7-day free trial for ${schoolName} ended${lc.expiryDate ? ` on ${fmtDate(lc.expiryDate)}` : ""}. Choose a plan to unlock your portal immediately.`
          : `Your ${planName} plan for ${schoolName} expired${lc.expiryDate ? ` on ${fmtDate(lc.expiryDate)}` : ""} and the 3-day grace period has ended. Renew now to restore full access.`
        : `${schoolName}'s Sqool Pilot subscription has expired. Please contact your school owner or administrator to renew access.`;

  return (
    <div
      style={FONT_BODY}
      className="min-h-[70vh] flex items-center justify-center px-4 py-10 bg-[#F4F7FC] dark:bg-[#11131B]"
    >
      <div className="w-full max-w-lg border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none">
        {/* Top Accent Strip */}
        <div
          className={`px-6 py-4 flex items-center justify-between gap-3 ${
            isPending ? "bg-amber-600 text-white" : "bg-[#0A52D4] text-white"
          }`}
        >
          <div className="flex items-center gap-2">
            <Icon name={isPending ? "hourglass_top" : "lock"} className="h-5 w-5" />
            <span style={FONT_MONO} className="text-[11px] font-bold uppercase tracking-[0.12em]">
              {isSuspended
                ? "ACCOUNT SUSPENDED"
                : isPending
                  ? "AWAITING CONFIRMATION"
                  : isTrialEnded
                    ? "TRIAL ENDED"
                    : "SUBSCRIPTION EXPIRED"}
            </span>
          </div>
          {lc.expiryDate && (
            <span style={FONT_MONO} className="text-[11px] text-white/85">
              Ended {fmtDate(lc.expiryDate)}
            </span>
          )}
        </div>

        <div className="p-6 space-y-5">
          <div>
            <h1
              style={FONT_HEADLINE}
              className="text-[22px] font-bold text-[#191B23] dark:text-white leading-tight"
            >
              {title}
            </h1>
            <p className="mt-2 text-[14px] text-[#434654] dark:text-[#C3C6D7] leading-relaxed">
              {description}
            </p>
          </div>

          {/* Data safety reassurance */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] p-3.5 flex items-start gap-2.5">
            <Icon name="verified_user" className="h-5 w-5 text-[#0A52D4] dark:text-[#7AA7FF] shrink-0 mt-0.5" />
            <p className="text-[12.5px] text-[#434654] dark:text-[#C3C6D7] leading-relaxed">
              <span className="font-semibold text-[#191B23] dark:text-white">
                All your school data is safe.
              </span>{" "}
              Students, grades, attendance, fees, and staff records remain intact and unlock instantly upon renewal.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            {isOwner && !isSuspended && (
              <button
                type="button"
                onClick={() => navigate("/admin/subscription")}
                className="flex-1 h-11 px-5 bg-[#0A52D4] hover:bg-[#0844B3] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 rounded-none transition-colors"
              >
                <Icon name="credit_card" className="h-4 w-4" />
                <span>{isTrialEnded ? "Choose a Plan" : "Renew Subscription"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(supportPath)}
              className="h-11 px-5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] hover:border-[#0A52D4] text-[#191B23] dark:text-[#ECEEF6] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 rounded-none transition-colors"
            >
              <Icon name="support_agent" className="h-4 w-4" />
              <span>Contact Support</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
