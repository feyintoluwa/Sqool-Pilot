import { useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import Icon from "@/components/ui/icon";
import { PLANS, getSubscriptionLifecycle } from "@/lib/subscriptionConfig";

const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function fmtDate(iso) {
  if (!iso) return "";
  try {
    return format(parseISO(String(iso).slice(0, 10)), "dd MMM yyyy");
  } catch {
    return String(iso).slice(0, 10);
  }
}

/**
 * SubscriptionBanner — portal-wide sharp-edge Stitch banner showing:
 * - 7-day Free Trial countdown
 * - Paid plan expiring soon (<= 7 days)
 * - 3-day Paid Grace Period urgent renewal warning
 * - Pending payment verification
 * - Expired / Suspended notice
 */
export default function SubscriptionBanner({ subscription, isOwner = true }) {
  const navigate = useNavigate();
  if (!subscription) return null;

  const lc = getSubscriptionLifecycle(subscription);
  const planName = PLANS[subscription.current_plan]?.name || "Basic";
  const { effectiveStatus, daysRemaining, graceDaysRemaining, expiryDate, graceEndDate, isExpiringSoon } = lc;

  // Hide for healthy paid plans with > 7 days remaining
  if (effectiveStatus === "active" && !isExpiringSoon) return null;
  if (effectiveStatus === "none") return null;

  let tone = "blue"; // "blue" | "amber" | "red"
  let iconName = "info";
  let badge = "";
  let title = "";
  let desc = "";
  let cta = null;

  if (effectiveStatus === "trial") {
    const left = daysRemaining ?? 7;
    tone = left <= 2 ? "amber" : "blue";
    iconName = left <= 2 ? "schedule" : "bolt";
    badge = "7-DAY FREE TRIAL";
    title =
      left <= 0
        ? "Your free trial ends today"
        : `${left} day${left === 1 ? "" : "s"} left in your free trial`;
    desc = expiryDate
      ? `Trial ends ${fmtDate(expiryDate)}. Choose a plan before it ends to avoid losing access.`
      : "Choose a plan before your 7-day trial ends to keep uninterrupted access.";
    cta = isOwner ? "Choose a Plan" : null;
  } else if (effectiveStatus === "active" && isExpiringSoon) {
    const left = Math.max(0, daysRemaining ?? 0);
    tone = "amber";
    iconName = "event_upcoming";
    badge = "RENEWAL DUE";
    title =
      left === 0
        ? `Your ${planName} plan expires today`
        : `Your ${planName} plan expires in ${left} day${left === 1 ? "" : "s"}`;
    desc = `Expiry date: ${fmtDate(expiryDate)}. Renew early — any remaining days are added to your next billing cycle.`;
    cta = isOwner ? "Renew Now" : null;
  } else if (effectiveStatus === "grace") {
    const gLeft = Math.max(1, graceDaysRemaining ?? 1);
    tone = "red";
    iconName = "warning";
    badge = "GRACE PERIOD";
    title = `Your ${planName} plan has expired · ${gLeft} grace day${gLeft === 1 ? "" : "s"} left`;
    desc = `Renew before ${fmtDate(graceEndDate)} to prevent your school portal from being locked.`;
    cta = isOwner ? "Renew Now" : null;
  } else if (effectiveStatus === "pending_payment") {
    tone = "amber";
    iconName = "hourglass_top";
    badge = "VERIFICATION";
    title = "Payment Verification Pending";
    desc = "Your payment proof is under review. Your plan will activate as soon as it is confirmed.";
    cta = null;
  } else if (effectiveStatus === "expired") {
    tone = "red";
    iconName = "lock";
    badge = "EXPIRED";
    title = lc.wasTrial ? "Your 7-day free trial has ended" : `Your ${planName} subscription has expired`;
    desc = isOwner
      ? "Renew your plan to restore full access for your admins, teachers, and parents."
      : "Please ask your school owner to renew the subscription.";
    cta = isOwner ? "Renew Now" : null;
  } else if (effectiveStatus === "suspended") {
    tone = "red";
    iconName = "block";
    badge = "SUSPENDED";
    title = "Subscription Suspended";
    desc = "Your school account has been suspended. Please contact Sqool Pilot support.";
    cta = isOwner ? "View Plans" : null;
  } else {
    return null;
  }

  const toneStyles = {
    blue: {
      wrap: "border-[#0A52D4]/30 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 text-[#191B23] dark:text-[#ECEEF6]",
      badge: "bg-[#0A52D4] text-white",
      icon: "text-[#0A52D4] dark:text-[#7AA7FF]",
      btn: "bg-[#0A52D4] hover:bg-[#0844B3] text-white",
    },
    amber: {
      wrap: "border-amber-400/70 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 text-[#191B23] dark:text-[#ECEEF6]",
      badge: "bg-amber-600 text-white",
      icon: "text-amber-700 dark:text-amber-400",
      btn: "bg-amber-700 hover:bg-amber-800 text-white",
    },
    red: {
      wrap: "border-red-400/80 dark:border-red-800/80 bg-red-50 dark:bg-red-950/45 text-[#191B23] dark:text-[#ECEEF6]",
      badge: "bg-red-600 text-white",
      icon: "text-red-600 dark:text-red-400",
      btn: "bg-red-600 hover:bg-red-700 text-white",
    },
  }[tone];

  return (
    <div
      role="status"
      className={`border-b ${toneStyles.wrap} px-4 lg:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <Icon name={iconName} className={`h-5 w-5 shrink-0 mt-0.5 sm:mt-0 ${toneStyles.icon}`} />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              style={FONT_MONO}
              className={`px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] ${toneStyles.badge}`}
            >
              {badge}
            </span>
            <p className="text-[13px] font-bold leading-snug">{title}</p>
          </div>
          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5 leading-snug">
            {desc}
          </p>
        </div>
      </div>

      {cta && (
        <button
          type="button"
          onClick={() => navigate("/admin/subscription")}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold rounded-none shrink-0 transition-colors ${toneStyles.btn}`}
        >
          <span>{cta}</span>
          <Icon name="arrow_forward" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
