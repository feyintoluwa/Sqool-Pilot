import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { CheckCircle, Clock, AlertTriangle, CreditCard } from "@/lib/icons";
import { Button } from "@/components/ui/button";

export default function PaymentCallback() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const reference = urlParams.get("reference") || urlParams.get("trxref") || "";

  const [phase, setPhase] = useState("verifying"); // verifying | success | pending | test | error
  const [message, setMessage] = useState("Verifying your Paystack payment…");
  const [webhookProcessed, setWebhookProcessed] = useState(false);
  const pollCount = useRef(0);
  const stopped = useRef(false);

  const check = useCallback(async () => {
    if (!reference) {
      setPhase("error");
      setMessage("No payment reference was found in the return URL. Go to your subscription page to check your payment.");
      return;
    }
    try {
      const { data } = await base44.functions.invoke("checkSubscriptionPayment", { reference });
      if (stopped.current) return;
      if (data.status === "success" && data.webhook_processed) {
        setPhase("success");
        setWebhookProcessed(true);
        setMessage("Payment confirmed. Your subscription is active.");
      } else if (data.status === "success") {
        // Paystack confirmed, but the webhook has not activated the subscription yet.
        setPhase("success");
        setWebhookProcessed(false);
        setMessage("Payment received. We are activating your subscription — this usually completes within a minute.");
        if (pollCount.current < 4) {
          pollCount.current += 1;
          setTimeout(check, 4000);
        }
      } else if (data.status === "test") {
        setPhase("test");
        setMessage("This was a test payment. Your subscription has not changed.");
      } else {
        setPhase("pending");
        setMessage("Paystack has not confirmed this payment yet. If you completed checkout, check again in a moment.");
        if (pollCount.current < 2) {
          pollCount.current += 1;
          setTimeout(check, 5000);
        }
      }
    } catch (err) {
      if (stopped.current) return;
      setPhase("error");
      setMessage(err.data?.error || err.response?.data?.error || "Payment could not be verified. Try again from your subscription page.");
    }
  }, [reference]);

  useEffect(() => {
    stopped.current = false;
    check();
    return () => { stopped.current = true; };
  }, [check]);

  const icon = phase === "success" ? CheckCircle : phase === "test" ? AlertTriangle : phase === "error" ? AlertTriangle : phase === "pending" ? Clock : CreditCard;
  const Icon = icon;
  const accent = phase === "success" ? "text-success" : phase === "error" || phase === "test" ? "text-destructive" : "text-primary";

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="border border-border bg-card p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <Icon className={`h-6 w-6 shrink-0 ${phase === "verifying" ? "animate-pulse" : ""} ${accent}`} />
            <div className="min-w-0">
              <h1 className="text-lg font-semibold">
                {phase === "verifying" ? "Verifying payment" : phase === "success" ? "Payment received" : phase === "test" ? "Test payment" : phase === "pending" ? "Awaiting confirmation" : "Verification failed"}
              </h1>
              <p role={phase === "error" ? "alert" : "status"} className="mt-1 text-sm text-muted-foreground">{message}</p>
            </div>
          </div>

          {reference && (
            <div className="border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">Reference</p>
              <p className="font-mono text-sm mt-0.5 break-all">{reference}</p>
            </div>
          )}

          {phase === "success" && !webhookProcessed && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-3">
              <Clock className="h-3.5 w-3.5" />
              <span>Subscription activation is handled securely by our payment processor and will complete shortly.</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 border-t border-border pt-4">
            <Button variant="outline" onClick={() => navigate("/admin/subscription")} className="w-full sm:w-auto">Go to subscription</Button>
            {(phase === "pending" || phase === "error") && (
              <Button onClick={check} className="w-full sm:w-auto">Check again</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}