import { ArrowLeft, MessageCircle } from "@/lib/icons";
import { PLANS } from "@/lib/subscriptionConfig";
import { buildSubscriptionWhatsAppUrl } from "@/lib/referral";
import { toast } from "sonner";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

export default function WhatsAppCheckout({ selectedPlan, billingMode, schoolName, schoolUsername, onBack }) {
  const plan = PLANS[selectedPlan];
  if (!plan) return null;

  const handleContact = () => {
    const url = buildSubscriptionWhatsAppUrl(plan.name, schoolName, schoolUsername);
    window.open(url, "_blank");
    toast.success("Opening WhatsApp with your subscription request…");
  };

  return (
    <section className="w-full">
      <div className="mb-3">
        <button type="button" onClick={onBack} className="sp-btn-text">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to plans</span>
        </button>
      </div>

      <div
        className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]"
        style={{ borderTop: "3px solid var(--brand-accent)" }}
      >
        <div className="p-4 sm:p-5 flex flex-col gap-4">
          <div>
            <p className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
              {plan.name} plan · {billingMode}
            </p>
            <h2
              style={FONT_HEADLINE}
              className="text-[20px] leading-[26px] tracking-[-0.25px] font-bold mt-1 text-[#191B23] dark:text-[#E1E2ED]"
            >
              Request your subscription
            </h2>
          </div>

          <div className="flex items-center justify-between gap-3 py-3 border-y border-[#C3C6D7] dark:border-[#434654]">
            <span className="text-[13px] leading-[18px] text-[#434654] dark:text-[#C3C6D7]">
              Amount
            </span>
            <strong
              style={FONT_MONO}
              className="text-[20px] leading-[26px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
            >
              {plan.currency}
              {plan.price[billingMode].toLocaleString("en-NG")}
            </strong>
          </div>

          <p className="text-[13px] leading-[18px] text-[#434654] dark:text-[#C3C6D7]">
            Click below to send us a WhatsApp message with your plan details. Our team will share
            payment instructions and activate your subscription once payment is confirmed.
          </p>

          {(schoolName || schoolUsername) && (
            <dl className="bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] p-3 space-y-1">
              {schoolName && (
                <div className="flex items-baseline justify-between gap-3 text-[12px] leading-[16px]">
                  <dt className="text-[#434654] dark:text-[#C3C6D7]">School</dt>
                  <dd className="font-semibold text-right text-[#191B23] dark:text-[#E1E2ED]">
                    {schoolName}
                  </dd>
                </div>
              )}
              {schoolUsername && (
                <div className="flex items-baseline justify-between gap-3 text-[12px] leading-[16px]">
                  <dt className="text-[#434654] dark:text-[#C3C6D7]">Username</dt>
                  <dd
                    style={FONT_MONO}
                    className="font-semibold text-right text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {schoolUsername}
                  </dd>
                </div>
              )}
            </dl>
          )}

          <button type="button" onClick={handleContact} className="sp-btn-primary w-full">
            <MessageCircle className="h-4 w-4" />
            <span>Request via WhatsApp</span>
          </button>

          <p className="text-[11px] leading-[16px] text-center text-[#434654] dark:text-[#C3C6D7]">
            Your subscription will be activated after payment is confirmed.
          </p>
        </div>
      </div>
    </section>
  );
}