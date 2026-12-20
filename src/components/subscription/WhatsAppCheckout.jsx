import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, MessageCircle } from "@/lib/icons";
import { PLANS } from "@/lib/subscriptionConfig";
import { buildSubscriptionWhatsAppUrl } from "@/lib/referral";
import { toast } from "sonner";

export default function WhatsAppCheckout({ selectedPlan, billingMode, schoolName, schoolUsername, onBack }) {
  const plan = PLANS[selectedPlan];
  if (!plan) return null;

  const handleContact = () => {
    const url = buildSubscriptionWhatsAppUrl(plan.name, schoolName, schoolUsername);
    window.open(url, "_blank");
    toast.success("Opening WhatsApp with your subscription request…");
  };

  return (
    <section className="max-w-lg mx-auto">
      <Button variant="ghost" onClick={onBack} className="mb-4 text-muted-foreground">
        <ArrowLeft className="h-4 w-4" />Back to plans
      </Button>
      <div className="border border-border bg-card p-5 sm:p-6 space-y-5">
        <div>
          <p className="text-xs text-muted-foreground">{plan.name} plan · {billingMode}</p>
          <h2 className="text-xl font-semibold mt-1">Request your subscription</h2>
        </div>
        <div className="border-y border-border py-4 flex items-center justify-between gap-3">
          <span className="text-sm">Amount</span>
          <strong className="font-mono text-xl">{plan.currency}{plan.price[billingMode].toLocaleString("en-NG")}</strong>
        </div>
        <p className="text-sm text-muted-foreground">
          Click below to send us a WhatsApp message with your plan details. Our team will share payment instructions and activate your subscription manually once payment is confirmed.
        </p>
        {(schoolName || schoolUsername) && (
          <div className="rounded-lg bg-muted/50 p-3 text-sm space-y-0.5">
            {schoolName && <div><span className="text-muted-foreground">School:</span> <span className="font-medium">{schoolName}</span></div>}
            {schoolUsername && <div><span className="text-muted-foreground">Username:</span> <span className="font-mono">{schoolUsername}</span></div>}
          </div>
        )}
        <Button onClick={handleContact} className="w-full h-11 bg-emerald-600 hover:bg-emerald-700 text-white">
          <MessageCircle className="h-4 w-4" />Request via WhatsApp
        </Button>
        <p className="text-xs text-muted-foreground text-center">Your subscription will be activated after payment is confirmed.</p>
      </div>
    </section>
  );
}