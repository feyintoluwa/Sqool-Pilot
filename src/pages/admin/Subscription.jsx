import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { PLAN_ORDER, PLANS, formatLimitValue } from "@/lib/subscriptionConfig";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CheckCircle, Clock, AlertTriangle } from "@/lib/icons";
import PageHeader from "@/components/shared/PageHeader";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PlanCard from "@/components/subscription/PlanCard";
import WhatsAppCheckout from "@/components/subscription/WhatsAppCheckout";
import PaystackPaymentStatus from "@/components/subscription/PaystackPaymentStatus";

const STATUS_CONFIG = {
  trial: { label: "Free Trial", color: "bg-[#DBE1FF] text-[#0A52D4] dark:bg-[#0A52D4]/30 dark:text-[#B4C5FF]", icon: Clock },
  active: { label: "Active", color: "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/60 dark:text-emerald-300", icon: CheckCircle },
  pending_payment: { label: "Pending Verification", color: "bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/60 dark:text-amber-300", icon: Clock },
  expired: { label: "Expired", color: "bg-[#FEE2E2] text-[#991B1B] dark:bg-red-950/60 dark:text-red-300", icon: AlertTriangle },
  suspended: { label: "Suspended", color: "bg-[#FEE2E2] text-[#991B1B] dark:bg-red-950/60 dark:text-red-300", icon: AlertTriangle },
};

export default function Subscription() {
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
      <div>
        <PageHeader title="Subscribe" description="Request your subscription via WhatsApp" />
        <WhatsAppCheckout
          selectedPlan={selectedPlan}
          billingMode={billingMode}
          schoolName={school?.name}
          schoolUsername={school?.username}
          onBack={() => setSelectedPlan(null)}
        />
      </div>
    );
  }

  const statusConf = STATUS_CONFIG[status] || STATUS_CONFIG.trial;
  const StatusIcon = statusConf.icon;
  const currentPlanLabel = PLANS[currentPlan]?.name || currentPlan || "Basic";
  const storageLimitGB = PLANS[currentPlan]?.limits?.storageGB ?? 1;
  const storageUsedBytes = Math.max(0, Number(school?.storage_used_bytes) || 0);
  const storageUsedMB = (storageUsedBytes / (1024 * 1024)).toFixed(storageUsedBytes >= 100 * 1024 * 1024 ? 0 : 1);
  const storagePct = Math.min(100, Math.round((storageUsedBytes / (storageLimitGB * 1024 * 1024 * 1024)) * 100));

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Subscription"
        description="Compare Basic, Pro, and Max plans for your school"
        actions={
          <Badge className={`${statusConf.color} text-xs rounded-none px-2.5 py-1`}>
            <StatusIcon className="h-3 w-3 mr-1" />
            {statusConf.label}
          </Badge>
        }
      />

      <PaystackPaymentStatus schoolId={school?.id} onConfirmed={handlePaymentConfirmed} />

      {/* Current Plan Summary Strip */}
      <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-4 py-3 flex flex-wrap items-center justify-between gap-3 rounded-none">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
            Current Plan:
          </span>
          <span
            style={{ fontFamily: "'Red Hat Text', sans-serif" }}
            className="text-sm font-bold text-[#191B23] dark:text-[#E1E2ED]"
          >
            {currentPlanLabel}
          </span>
          {subscription?.billing_mode && (
            <span className="text-[11px] uppercase tracking-[0.4px] text-muted-foreground">
              · {subscription.billing_mode}
            </span>
          )}
        </div>
        {subscription?.expiry_date && (
          <span
            style={{ fontFamily: "'Spline Sans Mono', monospace" }}
            className="text-[12px] text-[#434654] dark:text-[#C3C6D7] tabular-nums"
          >
            {status === "active" ? "Renews / expires: " : "Ended: "}
            {subscription.expiry_date}
          </span>
        )}
        <div className="w-full sm:w-auto flex items-center gap-2.5 pt-1 sm:pt-0 border-t sm:border-t-0 border-[#C3C6D7]/60 dark:border-[#434654]/60">
          <span className="text-[10px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
            R2 Storage:
          </span>
          <div className="w-24 h-2 bg-[#E7E7F2] dark:bg-[#2A2D38] overflow-hidden">
            <div
              className={`h-full ${storagePct >= 90 ? "bg-[#BA1A1A]" : "bg-[#0A52D4]"}`}
              style={{ width: `${Math.max(storagePct, storageUsedBytes > 0 ? 3 : 0)}%` }}
            />
          </div>
          <span
            style={{ fontFamily: "'Spline Sans Mono', monospace" }}
            className="text-[11px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
          >
            {storageUsedMB} MB / {formatLimitValue("storageGB", storageLimitGB)}
          </span>
        </div>
      </div>

      {/* Pending Payment Banner */}
      {status === "pending_payment" && (
        <Card className="border-[#D97706] bg-[#FEF3C7] dark:bg-amber-950/30 p-4 flex items-center gap-3 rounded-none">
          <Clock className="h-5 w-5 text-[#B45309] shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-[#78350F] dark:text-amber-200">
              Subscription Request Pending
            </p>
            <p className="text-xs text-[#92400E] dark:text-amber-300 mt-0.5">
              Your request for the{" "}
              <strong className="capitalize">
                {PLANS[subscription?.requested_plan]?.name || subscription?.requested_plan || "Pro"}
              </strong>{" "}
              plan is being reviewed. Our team will activate your subscription once payment is confirmed.
            </p>
          </div>
          {subscription?.payment_reference && (
            <Badge variant="outline" className="text-xs text-[#78350F] border-[#D97706] shrink-0 rounded-none">
              Ref: {subscription.payment_reference}
            </Badge>
          )}
        </Card>
      )}

      {/* Billing Cycle Toggle */}
      <div className="flex justify-center">
        <div className="inline-flex border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-1 gap-1 rounded-none">
          {["monthly", "annual"].map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setBillingMode(mode)}
              className={`px-4 py-2 text-xs font-semibold uppercase tracking-[0.5px] rounded-none transition-colors ${
                billingMode === mode
                  ? "bg-[#0A52D4] text-white"
                  : "text-[#434654] dark:text-[#C3C6D7] hover:bg-white/70 dark:hover:bg-[#2A2D38]"
              }`}
            >
              {mode}
              {mode === "annual" && (
                <span
                  className={`ml-1.5 text-[10px] font-bold ${
                    billingMode === "annual" ? "text-[#DCFCE7]" : "text-[#15803D] dark:text-emerald-400"
                  }`}
                >
                  Save ~21%
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* 3-Tier Plan Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 max-w-7xl mx-auto items-stretch">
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
  );
}
