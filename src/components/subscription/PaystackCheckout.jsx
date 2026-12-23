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
  onBack,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const plan = PLANS[selectedPlan];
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
        {isDowngrade && (
          <div className="border border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
            <p className="font-semibold">Before you downgrade from {currentPlanName || "your current plan"}:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Switching to {plan.name} takes effect immediately once payment is confirmed and starts a new billing period from today
                {currentExpiry && currentExpiry !== "—" ? ` (unused days until ${currentExpiry} are not carried over)` : ""}.
              </li>
              <li>
                Your existing students, staff, and files are never deleted, but higher-tier features will lock and adding new records above {plan.name} limits will be paused.
              </li>
            </ul>
          </div>
        )}
        <p className="text-sm text-muted-foreground">Complete payment on Paystack. Your plan activates after Paystack confirms payment. This payment does not set up automatic renewal.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button onClick={pay} loading={loading} disabled={!schoolId} className="w-full h-11 rounded-none bg-[#0A52D4] hover:bg-[#0842AE] text-white"><CreditCard className="h-4 w-4" />{loading ? "Opening checkout…" : isDowngrade ? "Confirm Downgrade & Pay" : "Pay with Paystack"}</Button>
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