import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { PLANS } from "@/lib/subscriptionConfig";
import { buildSubscriptionWhatsAppUrl } from "@/lib/referral";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CreditCard, MessageCircle } from "@/lib/icons";

export default function PaystackCheckout({
  selectedPlan,
  billingMode,
  schoolId,
  schoolName,
  schoolUsername,
  isDowngrade = false,
  currentPlanName = "",
  currentExpiry = "",
  onDowngradeScheduled,
  onBack,
}) {
  const [loading, setLoading] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [error, setError] = useState("");
  const plan = PLANS[selectedPlan];

  const handleScheduleDowngrade = async () => {
    setScheduling(true);
    setError("");
    try {
      const res = await base44.functions.invoke("syncSubscriptionStatus", {
        action: "schedule_downgrade",
        school_id: schoolId,
        target_plan: selectedPlan,
        billing_mode: billingMode,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      onDowngradeScheduled?.(selectedPlan);
    } catch (err) {
      setError(err?.data?.error || err?.response?.data?.error || err?.message || "Could not schedule downgrade. Try again.");
      setScheduling(false);
    }
  };
  const pay = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await base44.functions.invoke("startSubscriptionCheckout", {
        school_id: schoolId,
        plan_id: selectedPlan,
        billing_mode: billingMode,
        callback_origin: window.location.origin,
      });
      const checkoutUrl = new URL(data.authorization_url);
      if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.paystack.com") throw new Error("Unexpected checkout address");
      localStorage.setItem(`sqool-paystack-${schoolId}`, data.reference);
      window.location.assign(checkoutUrl.href);
    } catch (err) {
      setError(err.data?.error || err.response?.data?.error || "Paystack could not open checkout. Try again or contact Sqool Pilot support.");
      setLoading(false);
    }
  };
  return (
    <section className="max-w-lg mx-auto">
      <Button variant="ghost" onClick={onBack} disabled={loading} className="mb-4 text-muted-foreground"><ArrowLeft className="h-4 w-4" />Back to plans</Button>
      <div className="border border-border bg-card p-5 sm:p-6 space-y-5">
        <div>
          <p className="text-xs text-muted-foreground">{plan.name} plan · {billingMode}</p>
          <h2 className="text-xl font-semibold mt-1">
            {isDowngrade ? `Downgrade to ${plan.name}` : "Pay for your subscription"}
          </h2>
        </div>
        <div className="border-y border-border py-4 flex items-center justify-between gap-3"><span className="text-sm">Amount to pay</span><strong className="font-mono text-xl">₦{plan.price[billingMode].toLocaleString("en-NG")}</strong></div>
        {isDowngrade ? (
          <div className="space-y-3">
            <div className="border border-[#0A52D4]/40 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 p-3.5 text-xs text-[#191B23] dark:text-[#E1E2ED] space-y-1.5">
              <p className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                Recommended: Schedule for end of billing cycle (No charge today)
              </p>
              <p className="leading-relaxed text-[#434654] dark:text-[#C3C6D7]">
                Keep all <strong>{currentPlanName || "current plan"}</strong> features until{" "}
                <strong>{currentExpiry && currentExpiry !== "—" ? currentExpiry : "your expiry date"}</strong>.
                After that, your plan switches automatically to <strong>{plan.name}</strong>. Existing students, staff, and files are never deleted.
              </p>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button
              onClick={handleScheduleDowngrade}
              loading={scheduling}
              disabled={!schoolId || loading}
              className="w-full h-11 rounded-none bg-[#0A52D4] hover:bg-[#0842AE] text-white"
            >
              {scheduling
                ? "Scheduling…"
                : `Schedule Downgrade${currentExpiry && currentExpiry !== "—" ? ` for ${currentExpiry}` : ""}`}
            </Button>

            <div className="border-t border-border pt-3 space-y-2">
              <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                Or switch immediately — starts a new {plan.name} billing period today (unused days on {currentPlanName || "your current plan"} are not carried over):
              </p>
              <Button
                variant="outline"
                onClick={pay}
                loading={loading}
                disabled={!schoolId || scheduling}
                className="w-full h-10 rounded-none border-amber-500/60 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/30"
              >
                <CreditCard className="h-4 w-4" />
                {loading
                  ? "Opening checkout…"
                  : `Downgrade Immediately & Pay ₦${plan.price[billingMode].toLocaleString("en-NG")}`}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Complete payment on Paystack. Your plan activates after Paystack confirms payment. This payment does not set up automatic renewal.</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button onClick={pay} loading={loading} disabled={!schoolId} className="w-full h-11 rounded-none bg-[#0A52D4] hover:bg-[#0842AE] text-white"><CreditCard className="h-4 w-4" />{loading ? "Opening checkout…" : "Pay with Paystack"}</Button>
          </>
        )}
        {!schoolId && <p role="alert" className="text-sm text-destructive">The school record is missing. Check your school settings before paying.</p>}
        <div className="pt-3 border-t border-border text-center">
          <button
            type="button"
            onClick={() => window.open(buildSubscriptionWhatsAppUrl(plan.name, schoolName, schoolUsername), "_blank")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
            Prefer manual bank transfer? Request via WhatsApp
          </button>
        </div>
      </div>
    </section>
  );
}