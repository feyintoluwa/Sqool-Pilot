import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { base44 } from "@/api/base44Client";
import { PLANS } from "@/lib/subscriptionConfig";
import Icon from "@/components/ui/icon";
import { Clock, AlertTriangle, Loader2 } from "@/lib/icons";
import { Button } from "@/components/ui/button";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

export default function PaymentCallback() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const reference = urlParams.get("reference") || urlParams.get("trxref") || "";

  const [phase, setPhase] = useState("verifying"); // verifying | success | pending | test | error
  const [message, setMessage] = useState("Verifying your Paystack payment…");
  const [planId, setPlanId] = useState("");
  const [billingMode, setBillingMode] = useState("");
  const [webhookProcessed, setWebhookProcessed] = useState(false);
  const pollCount = useRef(0);
  const stopped = useRef(false);

  const check = useCallback(async () => {
    if (!reference) {
      setPhase("error");
      setMessage(
        "No payment reference was found in the return URL. Go to your subscription page to check your payment."
      );
      return;
    }
    try {
      const { data } = await base44.functions.invoke("checkSubscriptionPayment", { reference });
      if (stopped.current) return;
      if (data.plan_id) setPlanId(data.plan_id);
      if (data.billing_mode) setBillingMode(data.billing_mode);

      if (data.status === "success" && data.webhook_processed) {
        setPhase("success");
        setWebhookProcessed(true);
        setMessage("Your subscription is now active and all plan features are unlocked.");
      } else if (data.status === "success") {
        setPhase("success");
        setWebhookProcessed(false);
        setMessage("Payment confirmed! Activating your plan features right now.");
        if (pollCount.current < 4) {
          pollCount.current += 1;
          setTimeout(check, 4000);
        }
      } else if (data.status === "test") {
        setPhase("test");
        setMessage("Test payment verified successfully via Paystack (test mode does not change live billing).");
      } else {
        setPhase("pending");
        setMessage(
          "Paystack has not confirmed this payment yet. If you completed checkout, check again in a moment."
        );
        if (pollCount.current < 2) {
          pollCount.current += 1;
          setTimeout(check, 5000);
        }
      }
    } catch (err) {
      if (stopped.current) return;
      setPhase("error");
      setMessage(
        err.data?.error ||
          err.response?.data?.error ||
          "Payment could not be verified. Try again from your subscription page."
      );
    }
  }, [reference]);

  useEffect(() => {
    stopped.current = false;
    check();
    return () => {
      stopped.current = true;
    };
  }, [check]);

  const planObj = PLANS[planId] || null;
  const planName = planObj?.name || (planId ? planId.charAt(0).toUpperCase() + planId.slice(1) : "");
  const isCelebration = phase === "success" || phase === "test";

  return (
    <div
      style={FONT_BODY}
      className="min-h-screen flex flex-col items-center justify-center bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] px-4 py-10"
    >
      <div className="w-full max-w-md border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none overflow-hidden">
        {/* Top Royal Blue Strip */}
        <div className="bg-[#0A52D4] px-6 py-3 flex items-center justify-between text-white">
          <span style={FONT_MONO} className="text-[11px] uppercase tracking-[0.8px] font-semibold">
            Sqool Pilot Billing
          </span>
          {phase === "test" && (
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-amber-400 text-[#191B23]">
              Test Mode
            </span>
          )}
        </div>

        <div className="p-6 sm:p-8">
          {/* CELEBRATION STATE (LIVE SUCCESS OR TEST SUCCESS) */}
          {isCelebration && (
            <div className="text-center space-y-5">
              {/* Animated Thumbs-Up Badge */}
              <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
                <motion.div
                  initial={{ scale: 0.6, opacity: 0.8 }}
                  animate={{ scale: [0.9, 1.3, 1.15], opacity: [0.55, 0.15, 0] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
                  className="absolute inset-0 bg-[#0A52D4]/25"
                />
                <motion.div
                  initial={{ scale: 0, rotate: -22 }}
                  animate={{ scale: 1, rotate: [0, -10, 8, 0] }}
                  transition={{
                    scale: { type: "spring", stiffness: 260, damping: 16 },
                    rotate: { delay: 0.25, duration: 0.6, ease: "easeInOut" },
                  }}
                  className="relative w-20 h-20 bg-[#0A52D4] text-white flex items-center justify-center shadow-sm"
                >
                  <Icon name="thumb_up" style={{ fontSize: "40px" }} />
                </motion.div>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.35 }}
                className="space-y-2"
              >
                <p className="text-[11px] uppercase tracking-[0.8px] font-bold text-emerald-700 dark:text-emerald-400">
                  Payment Confirmed
                </p>
                <h1
                  style={FONT_HEADLINE}
                  className="text-[22px] sm:text-[25px] font-bold leading-tight text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Thanks for subscribing to Sqool Pilot{planName ? ` ${planName}` : ""}!
                </h1>
                <p className="text-[13.5px] text-[#434654] dark:text-[#C3C6D7] leading-relaxed">
                  {message}
                </p>
              </motion.div>

              {(planName || reference) && (
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 text-left space-y-1.5 text-[12.5px]">
                  {planName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#434654] dark:text-[#C3C6D7]">Plan</span>
                      <span className="font-bold text-[#191B23] dark:text-[#E1E2ED]">
                        Sqool Pilot {planName}
                        {billingMode ? ` (${billingMode})` : ""}
                      </span>
                    </div>
                  )}
                  {reference && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#434654] dark:text-[#C3C6D7]">Reference</span>
                      <span style={FONT_MONO} className="text-[11px] text-[#191B23] dark:text-[#E1E2ED] truncate max-w-[200px]">
                        {reference}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {phase === "success" && !webhookProcessed && (
                <div className="flex items-center justify-center gap-2 text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Finalizing plan activation…</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                <Button
                  onClick={() => navigate("/admin", { replace: true })}
                  className="w-full h-11 rounded-none bg-[#0A52D4] hover:bg-[#0842AE] text-white font-semibold"
                >
                  <Icon name="dashboard" style={{ fontSize: "18px" }} />
                  Go to Dashboard
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("/admin/subscription", { replace: true })}
                  className="w-full h-10 rounded-none border-[#C3C6D7] dark:border-[#434654]"
                >
                  View Subscription Details
                </Button>
              </div>
            </div>
          )}

          {/* VERIFYING STATE */}
          {phase === "verifying" && (
            <div className="text-center py-6 space-y-3">
              <Loader2 className="h-9 w-9 mx-auto animate-spin text-[#0A52D4]" />
              <h1 style={FONT_HEADLINE} className="text-[19px] font-bold">
                Verifying your payment…
              </h1>
              <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">{message}</p>
            </div>
          )}

          {/* PENDING OR ERROR STATE */}
          {(phase === "pending" || phase === "error") && (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                {phase === "error" ? (
                  <AlertTriangle className="h-6 w-6 shrink-0 text-red-600" />
                ) : (
                  <Clock className="h-6 w-6 shrink-0 text-[#0A52D4]" />
                )}
                <div className="min-w-0">
                  <h1 style={FONT_HEADLINE} className="text-[18px] font-bold">
                    {phase === "pending" ? "Awaiting confirmation" : "Verification issue"}
                  </h1>
                  <p role={phase === "error" ? "alert" : "status"} className="mt-1 text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                    {message}
                  </p>
                </div>
              </div>

              {reference && (
                <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-3">
                  <p className="text-[11px] uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]">
                    Reference
                  </p>
                  <p style={FONT_MONO} className="text-[12px] mt-0.5 break-all">
                    {reference}
                  </p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <Button onClick={check} className="w-full rounded-none bg-[#0A52D4] hover:bg-[#0842AE] text-white">
                  Check Again
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("/admin")}
                  className="w-full rounded-none border-[#C3C6D7] dark:border-[#434654]"
                >
                  Go to Dashboard
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
