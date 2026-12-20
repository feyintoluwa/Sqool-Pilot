import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { PLAN_ORDER, PLANS, formatLimitValue } from "@/lib/subscriptionConfig";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PlanCard from "@/components/subscription/PlanCard";
import WhatsAppCheckout from "@/components/subscription/WhatsAppCheckout";
import PaystackPaymentStatus from "@/components/subscription/PaystackPaymentStatus";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const STATUS_LABELS = {
  trial: "Free trial",
  active: "Active",
  pending_payment: "Pending verification",
  expired: "Expired",
  suspended: "Suspended",
};

function BandHeader({ schoolName, eyebrow, title, meta, onMenu }) {
  return (
    <header
      className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5"
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0">
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95 truncate">
            {schoolName || "SQOOL PILOT"}
          </span>
          <span className="text-[14px] leading-[20px] text-white/90">{eyebrow}</span>
        </div>
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation menu"
          className="sp-icon-btn-header lg:hidden shrink-0"
        >
          <Icon name="menu" style={{ fontSize: "20px" }} />
        </button>
      </div>

      <div className="flex flex-col gap-1">
        {meta && (
          <span className="text-[12px] leading-[16px] text-white/90 tabular-nums">{meta}</span>
        )}
        <h1
          style={FONT_HEADLINE}
          className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white"
        >
          {title}
        </h1>
      </div>
    </header>
  );
}

export default function Subscription() {
  const outletCtx = useOutletContext() || {};
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, loading: subLoading, refresh, currentPlan, status } = useSubscription(school?.id);

  const [billingMode, setBillingMode] = useState("monthly");
  const [selectedPlan, setSelectedPlan] = useState(null);

  const prevStatusRef = useRef(status);
  useEffect(() => {
    if (prevStatusRef.current !== "active" && status === "active") {
      base44.analytics.track({ eventName: "subscription_activated" });
    }
    prevStatusRef.current = status;
  }, [status]);

  if (schoolLoading || subLoading)
    return <PageSkeleton variant="plain" rows={4} label="Loading subscription" />;

  const handleSelectPlan = (planId) => {
    setSelectedPlan(planId);
  };

  const handlePaymentConfirmed = async () => {
    setSelectedPlan(null);
    await refresh();
  };

  if (selectedPlan) {
    return (
      <div
        style={FONT_BODY}
        className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
      >
        <BandHeader
          schoolName={school?.name}
          eyebrow="Billing & plan"
          title="Subscribe"
          meta={`${PLANS[selectedPlan]?.name || "Plan"} · ${billingMode === "annual" ? "Annual" : "Monthly"}`}
          onMenu={outletCtx.toggleSidebar}
        />
        <div className="px-4 lg:px-6 pt-4 lg:pt-6 w-full max-w-lg mx-auto">
          <WhatsAppCheckout
            selectedPlan={selectedPlan}
            billingMode={billingMode}
            schoolName={school?.name}
            schoolUsername={school?.username}
            onBack={() => setSelectedPlan(null)}
          />
        </div>
      </div>
    );
  }

  const planName = PLANS[currentPlan]?.name || "Basic";
  const storageLimitGB = PLANS[currentPlan]?.limits?.storageGB ?? 1;
  const storageUsedBytes = Math.max(0, Number(school?.storage_used_bytes) || 0);
  const storageUsedMB = (storageUsedBytes / (1024 * 1024)).toFixed(
    storageUsedBytes >= 100 * 1024 * 1024 ? 0 : 1
  );
  const storagePct = Math.min(
    100,
    Math.round((storageUsedBytes / (storageLimitGB * 1024 * 1024 * 1024)) * 100)
  );

  const expiry = subscription?.expiry_date ? new Date(subscription.expiry_date) : null;
  const daysLeft =
    expiry && !Number.isNaN(expiry.getTime())
      ? Math.ceil((expiry.getTime() - Date.now()) / 86_400_000)
      : null;

  const statusLabel = STATUS_LABELS[status] || "Free trial";
  const billingLabel = subscription?.billing_mode
    ? subscription.billing_mode.charAt(0).toUpperCase() + subscription.billing_mode.slice(1)
    : null;
  const requestedPlanName =
    PLANS[subscription?.requested_plan]?.name || subscription?.requested_plan || "Pro";

  return (
    <div
      style={FONT_BODY}
      className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
    >
      <BandHeader
        schoolName={school?.name}
        eyebrow="Billing & plan"
        title="Subscription"
        meta={`${planName} plan · ${statusLabel}`}
        onMenu={outletCtx.toggleSidebar}
      />

      <div className="px-4 lg:px-6 pt-4 lg:pt-6 w-full max-w-6xl mx-auto flex flex-col gap-4">
        <PaystackPaymentStatus schoolId={school?.id} onConfirmed={handlePaymentConfirmed} />

        {/* Live plan status */}
        <div className="sp-metric">
          <div className="sp-metric-h">
            <span>Plan status</span>
            <span style={FONT_MONO}>
              {subscription?.expiry_date
                ? `${status === "active" ? "Renews" : "Ends"} ${subscription.expiry_date}`
                : "No expiry set"}
            </span>
          </div>
          <div className="sp-metric-g">
            <div className="sp-metric-c">
              <div className="sp-metric-n">{planName}</div>
              <div className="sp-metric-l">
                current plan{billingLabel ? ` · ${billingLabel}` : ""}
              </div>
            </div>
            <div className="sp-metric-c">
              <div className={`sp-metric-n ${storagePct >= 90 ? "sp-er" : ""}`}>{storageUsedMB}</div>
              <div className="sp-metric-l">
                MB of {formatLimitValue("storageGB", storageLimitGB)}
              </div>
            </div>
            <div className="sp-metric-c">
              <div className={`sp-metric-n ${daysLeft !== null && daysLeft <= 7 ? "sp-wr" : ""}`}>
                {daysLeft === null ? "—" : String(Math.max(0, daysLeft)).padStart(2, "0")}
              </div>
              <div className="sp-metric-l">days left</div>
            </div>
          </div>
        </div>

        {/* Pending request */}
        {status === "pending_payment" && (
          <div className="sp-alert">
            <div className="flex-1 min-w-0">
              <div className="sp-alert-t">Action required</div>
              <div className="sp-alert-ti">Subscription request pending</div>
              <div className="sp-alert-b">
                Your request for the {requestedPlanName} plan is being reviewed. Your subscription is
                activated once payment is confirmed.
              </div>
            </div>
            {subscription?.payment_reference && (
              <div className="sp-alert-tm">{subscription.payment_reference}</div>
            )}
          </div>
        )}

        {/* Lapsed access */}
        {["expired", "suspended"].includes(status) && (
          <div className="sp-alert sp-danger">
            <div className="flex-1 min-w-0">
              <div className="sp-alert-t">{statusLabel}</div>
              <div className="sp-alert-ti">Your plan is no longer active</div>
              <div className="sp-alert-b">
                Renew below to restore full access to your school records and staff tools.
              </div>
            </div>
          </div>
        )}

        {/* Billing cycle */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="sp-seg" role="group" aria-label="Billing cycle">
            {["monthly", "annual"].map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={billingMode === mode}
                onClick={() => setBillingMode(mode)}
              >
                {mode === "monthly" ? "Monthly" : "Annual"}
                {mode === "annual" && (
                  <span className="text-[10px] font-bold tracking-[0.4px]">SAVE 21%</span>
                )}
              </button>
            ))}
          </div>
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            All prices in Nigerian Naira
          </span>
        </div>

        {/* Plans */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {PLAN_ORDER.map((planId, idx) => (
            <PlanCard
              key={planId}
              planId={planId}
              currentPlan={currentPlan}
              status={status}
              billingMode={billingMode}
              onSelect={handleSelectPlan}
              index={idx}
            />
          ))}
        </div>
      </div>
    </div>
  );
}