import { CheckCircle, CreditCard } from "@/lib/icons";
import usePaystackConfirmation from "@/components/subscription/usePaystackConfirmation";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };

export default function PaystackPaymentStatus({ schoolId, onConfirmed }) {
  const { reference, state, check } = usePaystackConfirmation(schoolId, onConfirmed);
  if (!reference && !state.message) return null;
  const confirmed = state.type === "paid" || state.type === "test";
  const isError = state.type === "error";
  return (
    <section
      className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-4 flex flex-col gap-3"
      style={{ borderLeft: `3px solid ${isError ? "#BA1A1A" : "#0A52D4"}` }}
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        {confirmed ? (
          <CheckCircle className="h-5 w-5 text-[#15803D] dark:text-emerald-400 shrink-0" />
        ) : (
          <CreditCard className="h-5 w-5 text-[#003CA4] dark:text-[#B4C5FF] shrink-0" />
        )}
        <div className="min-w-0">
          <h2
            style={FONT_HEADLINE}
            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
          >
            {confirmed ? "Payment checked" : "Check your Paystack payment"}
          </h2>
          <p
            role={isError ? "alert" : "status"}
            className={`mt-1 text-[13px] leading-[18px] ${
              isError ? "text-[#BA1A1A] dark:text-red-400" : "text-[#434654] dark:text-[#C3C6D7]"
            }`}
          >
            {state.message ||
              "If you have completed checkout, check your payment to activate the plan."}
          </p>
        </div>
      </div>
      {!confirmed && (
        <button
          type="button"
          onClick={check}
          disabled={!schoolId || state.type === "loading"}
          className="sp-btn-outline w-full sm:w-auto sm:self-start"
        >
          {state.type === "loading" ? "Checking…" : "Check payment"}
        </button>
      )}
    </section>
  );
}