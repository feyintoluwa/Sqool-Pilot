import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, differenceInCalendarDays, parseISO } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { PLAN_ORDER, PLANS, formatLimitValue } from "@/lib/subscriptionConfig";
import {
  readSelectedPlan,
  clearSelectedPlan,
  normalizePlanId,
  normalizeBillingMode,
} from "@/lib/planSelection";
import { syncSchoolR2Storage } from "@/lib/r2Client";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PlanCard from "@/components/subscription/PlanCard";
import PaystackCheckout from "@/components/subscription/PaystackCheckout";
import PaystackPaymentStatus from "@/components/subscription/PaystackPaymentStatus";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const STATUS_BADGE = {
  trial: {
    label: "Free Trial",
    cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
  },
  active: {
    label: "Active",
    cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/70 dark:text-emerald-200",
  },
  grace: {
    label: "Grace Period",
    cls: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6]",
  },
  pending_payment: {
    label: "Pending",
    cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/70 dark:text-amber-200",
  },
  expired: {
    label: "Expired",
    cls: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6]",
  },
  suspended: {
    label: "Suspended",
    cls: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6]",
  },
};

const HISTORY_STATUS_BADGE = {
  paid: {
    label: "Paid",
    cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/70 dark:text-emerald-200",
  },
  active: {
    label: "Active",
    cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/70 dark:text-emerald-200",
  },
  applied: {
    label: "Applied",
    cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
  },
  scheduled: {
    label: "Scheduled",
    cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/70 dark:text-amber-200",
  },
  pending: {
    label: "Pending",
    cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/70 dark:text-amber-200",
  },
  cancelled: {
    label: "Cancelled",
    cls: "bg-[#EDEDF8] text-[#434654] dark:bg-[#282A32] dark:text-[#C3C6D7]",
  },
  test: {
    label: "Test",
    cls: "bg-[#EDEDF8] text-[#434654] dark:bg-[#282A32] dark:text-[#C3C6D7]",
  },
};

function formatExpiry(dateStr) {
  if (!dateStr) return "—";
  try {
    const parsed = dateStr.length <= 10 ? parseISO(dateStr) : new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return String(dateStr);
    return format(parsed, "MMM d, yyyy");
  } catch {
    return String(dateStr);
  }
}

function getRemainingDays(dateStr) {
  if (!dateStr) return null;
  try {
    const parsed = dateStr.length <= 10 ? parseISO(dateStr) : new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    return differenceInCalendarDays(parsed, new Date());
  } catch {
    return null;
  }
}

export default function Subscription() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { user } = useAuth();
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, loading: subLoading, refresh, currentPlan, status } = useSubscription(
    school?.id
  );

  const localChoice = readSelectedPlan();
  const userPlan = normalizePlanId(user?.preferred_plan);
  const rememberedPlan = localChoice?.plan
    ? localChoice
    : userPlan
    ? {
        plan: userPlan,
        billing: normalizeBillingMode(user?.preferred_billing_mode) || "monthly",
      }
    : null;

  const [billingMode, setBillingMode] = useState(rememberedPlan?.billing || "annual");
  const [dismissedSuggestion, setDismissedSuggestion] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [liveStorage, setLiveStorage] = useState(null); // { storage_used_bytes, object_count }
  const [syncingStorage, setSyncingStorage] = useState(false);
  const [cancellingDowngrade, setCancellingDowngrade] = useState(false);
  const storageSyncedRef = useRef(false);
  const hasToggledBillingRef = useRef(false);
  const qc = useQueryClient();

  const {
    data: history = [],
    isLoading: historyLoading,
    refetch: refetchHistory,
    isFetching: historyFetching,
  } = useQuery({
    queryKey: ["subscription-history", school?.id],
    enabled: !!school?.id,
    queryFn: async () => {
      const res = await base44.functions.invoke("syncSubscriptionStatus", {
        action: "get_history",
        school_id: school.id,
      });
      const payload = res?.data ?? res;
      return Array.isArray(payload?.history) ? payload.history : [];
    },
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!hasToggledBillingRef.current && rememberedPlan?.billing) {
      setBillingMode(rememberedPlan.billing);
    }
  }, [rememberedPlan?.billing]);

  const handleSyncStorage = async () => {
    if (!school?.id || syncingStorage) return;
    setSyncingStorage(true);
    try {
      const res = await syncSchoolR2Storage(school.id);
      setLiveStorage({
        storage_used_bytes: Number(res?.storage_used_bytes) || 0,
        object_count: Number(res?.object_count) || 0,
      });
    } catch {
      // keep existing School.storage_used_bytes fallback
    } finally {
      setSyncingStorage(false);
    }
  };

  useEffect(() => {
    if (!school?.id || storageSyncedRef.current) return;
    storageSyncedRef.current = true;
    handleSyncStorage();
  }, [school?.id]);

  const prevStatusRef = useRef(status);
  useEffect(() => {
    if (prevStatusRef.current !== "active" && status === "active") {
      base44.analytics.track({ eventName: "subscription_activated" });
    }
    prevStatusRef.current = status;
  }, [status]);

  if (schoolLoading || subLoading) {
    return <PageSkeleton variant="band" rows={4} label="Loading subscription" />;
  }

  const remainingDays = getRemainingDays(subscription?.expiry_date);
  const formattedExpiry = formatExpiry(subscription?.expiry_date);

  const activePlanObj = PLANS[currentPlan] || PLANS.basic;
  const activeCycle = subscription?.billing_mode === "annual" ? "annual" : "monthly";
  const activePrice = activePlanObj?.price?.[activeCycle] ?? activePlanObj?.price?.monthly ?? 0;
  const statusBadge = STATUS_BADGE[status] || STATUS_BADGE.trial;

  const handleSelectPlan = (planId) => {
    const isActiveUnexpired =
      status === "active" &&
      currentPlan === planId &&
      activeCycle === billingMode &&
      (remainingDays === null || remainingDays > 0);
    if (isActiveUnexpired) return;
    setSelectedPlan(planId);
  };

  const handleDismissSuggestion = () => {
    setDismissedSuggestion(true);
    clearSelectedPlan();
    if (user?.preferred_plan) {
      base44.auth
        .updateMe({ preferred_plan: null, preferred_billing_mode: null })
        .catch(() => {});
    }
  };

  const handlePaymentConfirmed = async () => {
    setSelectedPlan(null);
    clearSelectedPlan();
    await refresh();
    qc.invalidateQueries({ queryKey: ["subscription-history", school?.id] });
  };

  const handleDowngradeScheduled = async (targetPlan) => {
    setSelectedPlan(null);
    toast.success(`Downgrade to ${PLANS[targetPlan]?.name || targetPlan} scheduled for ${formattedExpiry}.`);
    await refresh();
    qc.invalidateQueries({ queryKey: ["subscription-history", school?.id] });
  };

  const handleCancelScheduledDowngrade = async () => {
    if (!school?.id || cancellingDowngrade) return;
    setCancellingDowngrade(true);
    try {
      const res = await base44.functions.invoke("syncSubscriptionStatus", {
        action: "cancel_scheduled_downgrade",
        school_id: school.id,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success("Scheduled downgrade cancelled.");
      await refresh();
      qc.invalidateQueries({ queryKey: ["subscription-history", school?.id] });
    } catch (err) {
      toast.error(err?.data?.error || err?.message || "Could not cancel scheduled downgrade.");
    } finally {
      setCancellingDowngrade(false);
    }
  };

  const storageLimitGB = activePlanObj?.limits?.storageGB ?? 1;
  const storageUsedBytes = Math.max(
    0,
    Number(liveStorage?.storage_used_bytes ?? school?.storage_used_bytes) || 0
  );
  const storageUsedMB = (storageUsedBytes / (1024 * 1024)).toFixed(
    storageUsedBytes >= 100 * 1024 * 1024 ? 0 : 1
  );
  const storagePct = Math.min(
    100,
    Math.round((storageUsedBytes / (storageLimitGB * 1024 * 1024 * 1024)) * 100)
  );

  // Header shared between main view and WhatsApp checkout view (exact Stitch Royal Blue band)
  const renderHeader = (subtitle, title) => (
    <header
      className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5 shrink-0"
      style={{
        paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0">
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
            {school?.name || "SQOOL PILOT"}
          </span>
          <span className="text-[14px] leading-[20px] font-normal text-white/95 truncate">
            Administration
          </span>
        </div>
        <button
          type="button"
          onClick={() => outletCtx.toggleSidebar?.()}
          aria-label="Open admin menu"
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors shrink-0"
        >
          <Icon name="menu" style={{ fontSize: "20px" }} />
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-[12px] leading-[16px] text-white/90">{subtitle}</span>
        <h1
          style={FONT_HEADLINE}
          className="text-[28px] lg:text-[32px] leading-[34px] lg:leading-[38px] tracking-[-0.25px] font-bold text-white"
        >
          {title}
        </h1>
      </div>
    </header>
  );

  if (selectedPlan) {
    const isSelectedDowngrade =
      status === "active" &&
      (PLAN_ORDER.indexOf(currentPlan) > PLAN_ORDER.indexOf(selectedPlan) ||
        (currentPlan === selectedPlan && activeCycle === "annual" && billingMode === "monthly"));
    return (
      <div
        style={FONT_BODY}
        className="min-h-screen w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col"
      >
        {renderHeader("Billing & portal license", "Complete Payment")}
        <main className="flex-1 px-4 lg:px-6 py-5 max-w-3xl w-full mx-auto">
          <PaystackCheckout
            selectedPlan={selectedPlan}
            billingMode={billingMode}
            schoolId={school?.id}
            schoolName={school?.name}
            schoolUsername={school?.username}
            isDowngrade={isSelectedDowngrade}
            currentPlanName={activePlanObj?.name}
            currentExpiry={formattedExpiry}
            onDowngradeScheduled={handleDowngradeScheduled}
            onBack={() => setSelectedPlan(null)}
          />
        </main>
      </div>
    );
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-screen w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col"
    >
      {renderHeader("Billing & portal license", "Subscription")}

      <main className="flex-1 flex flex-col gap-3 pb-10 lg:px-6 lg:pt-5 max-w-6xl w-full lg:mx-auto">
        <PaystackPaymentStatus schoolId={school?.id} onConfirmed={handlePaymentConfirmed} />

        {/* Pending Payment Notice */}
        {status === "pending_payment" && (
          <section className="bg-[#FEF3C7] dark:bg-amber-950/40 border-b lg:border border-[#D97706] px-4 py-3.5 flex items-start gap-3 rounded-none">
            <Icon
              name="schedule"
              className="text-[#78350F] dark:text-amber-300 shrink-0 mt-0.5"
              style={{ fontSize: "20px" }}
            />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-[#78350F] dark:text-amber-200">
                Subscription Request Pending
              </p>
              <p className="text-[12px] text-[#78350F]/90 dark:text-amber-300/90 mt-0.5 leading-snug">
                Your request for the{" "}
                <strong className="capitalize">
                  {PLANS[subscription?.requested_plan]?.name ||
                    subscription?.requested_plan ||
                    "Pro"}
                </strong>{" "}
                plan is being reviewed. Our team will activate your plan once payment is confirmed.
              </p>
            </div>
            {subscription?.payment_reference && (
              <span
                style={FONT_MONO}
                className="px-2 py-1 border border-[#D97706] text-[11px] font-semibold text-[#78350F] dark:text-amber-200 shrink-0 rounded-none"
              >
                {subscription.payment_reference}
              </span>
            )}
          </section>
        )}

        {/* Section 1: Current Subscription Status Card (Exact Stitch Layout) */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              CURRENT SUBSCRIPTION
            </span>
            <span
              className={`px-2 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none ${statusBadge.cls}`}
            >
              {statusBadge.label}
            </span>
          </div>

          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  {activePlanObj?.name || "Basic"} Plan
                </p>
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                  {activeCycle === "annual" ? "Annual billing" : "Monthly billing"} ·{" "}
                  {formatLimitValue("aiCreditsMonthly", activePlanObj?.limits?.aiCreditsMonthly)} AI
                  credits/mo
                </p>
              </div>
              <span
                style={FONT_MONO}
                className="text-[13px] leading-[18px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 tabular-nums"
              >
                {activePlanObj?.currency}
                {Number(activePrice).toLocaleString("en-NG")}/
                {activeCycle === "annual" ? "yr" : "mo"}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-[#C3C6D7] dark:border-[#434654] pt-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  EXPIRES ON
                </span>
                <span
                  style={FONT_MONO}
                  className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                >
                  {formatExpiry(subscription?.expiry_date)}
                </span>
              </div>

              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  REMAINING
                </span>
                <span
                  style={FONT_MONO}
                  className={`text-[13px] leading-[18px] font-semibold tabular-nums ${
                    remainingDays === null
                      ? "text-[#434654] dark:text-[#C3C6D7]"
                      : remainingDays <= 0
                      ? "text-[#BA1A1A] dark:text-[#FFB4AB]"
                      : remainingDays <= 7
                      ? "text-[#D97706] dark:text-amber-300"
                      : "text-[#15803D] dark:text-emerald-400"
                  }`}
                >
                  {remainingDays === null
                    ? "—"
                    : remainingDays <= 0
                    ? "Expired"
                    : `${remainingDays} ${remainingDays === 1 ? "day" : "days"}`}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-1 flex flex-col gap-1 border-t sm:border-t-0 pt-2 sm:pt-0 border-[#C3C6D7]/70 dark:border-[#434654]/70">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      R2 STORAGE
                    </span>
                    <button
                      type="button"
                      onClick={handleSyncStorage}
                      disabled={syncingStorage}
                      title="Recalculate live Cloudflare R2 storage"
                      aria-label="Sync R2 storage"
                      className="inline-flex items-center justify-center text-[#0A52D4] dark:text-[#B4C5FF] hover:opacity-80 disabled:opacity-40"
                    >
                      <Icon
                        name="sync"
                        className={syncingStorage ? "animate-spin" : ""}
                        style={{ fontSize: "14px" }}
                      />
                    </button>
                  </div>
                  <span
                    style={FONT_MONO}
                    className="text-[11px] leading-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                  >
                    {syncingStorage && liveStorage === null
                      ? "Syncing…"
                      : `${storageUsedMB} MB / ${formatLimitValue("storageGB", storageLimitGB)}`}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#E1E2ED] dark:bg-[#282A32] overflow-hidden">
                  <div
                    className={`h-full ${storagePct >= 90 ? "bg-[#BA1A1A]" : "bg-[#0A52D4]"}`}
                    style={{ width: `${Math.max(storagePct, storageUsedBytes > 0 ? 4 : 0)}%` }}
                  />
                </div>
                {liveStorage && (
                  <span className="text-[10px] leading-[14px] text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                    {liveStorage.object_count} {liveStorage.object_count === 1 ? "file" : "files"} in Cloudflare R2
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Scheduled Downgrade Notice */}
        {subscription?.scheduled_plan && (
          <section className="bg-[#EEF3FF] dark:bg-[#0A52D4]/15 border-b lg:border border-[#0A52D4]/50 px-4 lg:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-none">
            <div className="flex items-start gap-3 min-w-0">
              <Icon
                name="schedule"
                className="text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 mt-0.5"
                style={{ fontSize: "20px" }}
              />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  Downgrade scheduled to {PLANS[subscription.scheduled_plan]?.name || subscription.scheduled_plan}
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5 leading-snug">
                  You&apos;ll keep all <strong>{activePlanObj?.name}</strong> features until{" "}
                  <strong>{formattedExpiry}</strong>, then your plan will switch to{" "}
                  <strong>{PLANS[subscription.scheduled_plan]?.name || subscription.scheduled_plan}</strong>{" "}
                  ({subscription.scheduled_billing_mode === "annual" ? "Annual" : "Monthly"}).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelScheduledDowngrade}
              disabled={cancellingDowngrade}
              className="px-3 py-2 border border-[#0A52D4] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#DBE1FF]/40 disabled:opacity-50 shrink-0"
            >
              {cancellingDowngrade ? "Cancelling…" : "Cancel downgrade"}
            </button>
          </section>
        )}

        {/* Section 2: Billing Cycle Toggle + Plans (Exact Stitch Layout) */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              PLANS &amp; FEATURES
            </span>
            <span className="text-[11px] leading-[14px] text-[#434654] dark:text-[#C3C6D7]">
              Flat price per school
            </span>
          </div>

          {/* Monthly / Annual Full-Width Segmented Toggle */}
          <div
            className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] max-w-md"
            role="tablist"
            aria-label="Billing cycle"
          >
            <button
              type="button"
              role="tab"
              aria-selected={billingMode === "monthly"}
              onClick={() => {
                hasToggledBillingRef.current = true;
                setBillingMode("monthly");
              }}
              className={`py-2.5 px-3 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none transition-colors duration-100 ${
                billingMode === "monthly"
                  ? "bg-[#0A52D4] text-white"
                  : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={billingMode === "annual"}
              onClick={() => {
                hasToggledBillingRef.current = true;
                setBillingMode("annual");
              }}
              className={`py-2.5 px-3 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase border-l border-[#C3C6D7] dark:border-[#434654] rounded-none transition-colors duration-100 ${
                billingMode === "annual"
                  ? "bg-[#0A52D4] text-white"
                  : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white"
              }`}
            >
              Annual · Save 21%
            </button>
          </div>

          {status === "trial" && rememberedPlan?.plan && !dismissedSuggestion && PLANS[rememberedPlan.plan] && (
            <div className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                  CHOSEN AT SIGN-UP
                </p>
                <p className="text-[13px] leading-[18px] text-[#191B23] dark:text-[#E1E2ED] mt-0.5">
                  You picked the{" "}
                  <strong>{PLANS[rememberedPlan.plan].name}</strong> plan (
                  {rememberedPlan.billing === "annual" ? "annual" : "monthly"}) when registering your school.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectPlan(rememberedPlan.plan)}
                  className="px-3 py-2 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[12px] leading-[16px] font-semibold rounded-none transition-colors"
                >
                  Continue with {PLANS[rememberedPlan.plan].name}
                </button>
                <button
                  type="button"
                  onClick={handleDismissSuggestion}
                  aria-label="Dismiss suggested plan"
                  className="p-2 border border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white rounded-none"
                >
                  <Icon name="close" style={{ fontSize: "16px" }} />
                </button>
              </div>
            </div>
          )}

          {/* 3-Tier Plan Cards: stacked on mobile like Stitch, 3-column on desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
            {PLAN_ORDER.map((planId) => (
              <PlanCard
                key={planId}
                planId={planId}
                currentPlan={currentPlan}
                status={status}
                billingMode={billingMode}
                activeCycle={activeCycle}
                remainingDays={remainingDays}
                expiryDate={formattedExpiry}
                scheduledPlan={subscription?.scheduled_plan || null}
                scheduledBillingMode={subscription?.scheduled_billing_mode || null}
                isSuggested={status === "trial" && !dismissedSuggestion && rememberedPlan?.plan === planId}
                onSelect={handleSelectPlan}
              />
            ))}
          </div>
        </section>

        {/* Section 3: Subscription History */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                BILLING &amp; PLAN LOG
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[18px] leading-[24px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Subscription history
              </h2>
            </div>
            <button
              type="button"
              onClick={() => refetchHistory()}
              disabled={historyFetching}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[11px] font-semibold uppercase tracking-[0.5px] text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#DBE1FF]/40 disabled:opacity-50 rounded-none"
            >
              <Icon
                name="refresh"
                className={historyFetching ? "animate-spin" : ""}
                style={{ fontSize: "15px" }}
              />
              <span>Refresh</span>
            </button>
          </div>

          {historyLoading ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {[0, 1, 2].map((i) => (
                <div key={i} className="p-3 flex items-center justify-between gap-3 animate-pulse">
                  <div className="space-y-1.5 flex-1">
                    <div className="h-4 bg-[#E7E7F2] dark:bg-[#282A32] w-48" />
                    <div className="h-3 bg-[#EDEDF8] dark:bg-[#282A32] w-32" />
                  </div>
                  <div className="h-6 bg-[#EDEDF8] dark:bg-[#282A32] w-16" />
                </div>
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-6 text-center rounded-none">
              <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                No subscription payments or plan changes recorded yet.
              </p>
            </div>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654] rounded-none">
              {history.map((item) => {
                const badge = HISTORY_STATUS_BADGE[item.status] || HISTORY_STATUS_BADGE.applied;
                return (
                  <div
                    key={item.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p
                        style={FONT_HEADLINE}
                        className="text-[14px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                      >
                        {item.summary}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                        <span>{formatExpiry(item.date)}</span>
                        <span>·</span>
                        <span>{item.method || "System"}</span>
                        {item.reference && (
                          <>
                            <span>·</span>
                            <span style={FONT_MONO} className="text-[11px] truncate max-w-[200px]">
                              {item.reference}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        style={FONT_MONO}
                        className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                      >
                        {typeof item.amount_ngn === "number" && item.amount_ngn > 0
                          ? `₦${item.amount_ngn.toLocaleString("en-NG")}`
                          : item.method === "Referral Reward"
                          ? "Free"
                          : "—"}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}