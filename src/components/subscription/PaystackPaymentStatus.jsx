import { Button } from "@/components/ui/button";
import { CheckCircle, CreditCard } from "@/lib/icons";
import usePaystackConfirmation from "@/components/subscription/usePaystackConfirmation";

export default function PaystackPaymentStatus({ schoolId, onConfirmed }) {
  const { reference, state, check } = usePaystackConfirmation(schoolId, onConfirmed);
  if (!reference && !state.message) return null;
  const confirmed = state.type === "paid" || state.type === "test";
  return (
    <section className="border border-border bg-card p-4 mb-6 space-y-3" aria-live="polite">
      <div className="flex items-start gap-3">
        {confirmed ? <CheckCircle className="h-5 w-5 text-success shrink-0" /> : <CreditCard className="h-5 w-5 text-primary shrink-0" />}
        <div className="min-w-0"><h2 className="text-sm font-semibold">{confirmed ? "Payment checked" : "Check your Paystack payment"}</h2><p role={state.type === "error" ? "alert" : "status"} className={`mt-1 text-sm ${state.type === "error" ? "text-destructive" : "text-muted-foreground"}`}>{state.message || "If you have completed checkout, check your payment to activate the plan."}</p></div>
      </div>
      {!confirmed && <Button variant="outline" onClick={check} loading={state.type === "loading"} disabled={!schoolId} className="w-full sm:w-auto">Check payment</Button>}
    </section>
  );
}