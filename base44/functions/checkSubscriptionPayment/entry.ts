import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { PaymentError, paymentFailure, validateTransaction, paystackApiCall, verifyAndApplyPayment, asItems } from "../../shared/subscriptionPayments.ts";

export default async function(req) {
  try {
    if (req.method !== "POST") return Response.json({ error: "Use the payment callback page to check a payment." }, { status: 405 });
    const { reference } = await req.json();
    if (typeof reference !== "string" || !/^[a-zA-Z0-9.=-]{1,120}$/.test(reference)) {
      throw new PaymentError(400, "The payment reference is not valid. Return to your subscription page.");
    }
    const base44 = createClientFromRequest(req);
    // Do NOT throw when cross-site return from checkout.paystack.com omits the auth token;
    // the 128-bit `sqool-<uuid>` reference + Paystack server-to-server verification authenticates the transaction.
    const user = await base44.auth.me().catch(() => null);
    const items = asItems(await base44.asServiceRole.entities.SubscriptionPayment.filter({ reference }));
    const payment = items[0];
    if (!payment) throw new PaymentError(404, "This payment reference was not found. Return to your subscription page.");
    if (user?.email && payment.customer_email && payment.customer_email.toLowerCase() !== user.email.toLowerCase()) {
      throw new PaymentError(403, "This payment belongs to a different account.");
    }

    const planMeta = {
      plan_id: payment.plan_id || "",
      billing_mode: payment.billing_mode || "monthly",
      amount_kobo: payment.amount_kobo || 0,
    };

    // If the webhook already processed this payment, report the final state.
    if (payment.status === "paid") {
      return Response.json({ success: true, status: "success", webhook_processed: true, ...planMeta });
    }
    if (payment.status === "test_paid") {
      return Response.json({ success: false, status: "test", test_payment: true, webhook_processed: false, ...planMeta });
    }

    // Verify with Paystack using direct PAYSTACK_SECRET_KEY (or fallback integration).
    const result = await paystackApiCall(base44, "GET", `/transaction/verify/${encodeURIComponent(payment.reference)}`);
    if (!result.success || result.data?.status !== true) {
      throw new PaymentError(502, "Paystack could not verify the payment. Try again shortly.");
    }
    const transaction = result.data.data;
    if (transaction.status !== "success") {
      return Response.json({ success: false, status: "pending", webhook_processed: false, ...planMeta });
    }
    validateTransaction(payment, transaction);
    if (transaction.domain === "test") {
      const paidAt = transaction.paid_at || transaction.paidAt || new Date().toISOString();
      await base44.asServiceRole.entities.SubscriptionPayment.update(payment.id, {
        status: "test_paid",
        provider_mode: "test",
        paid_at: paidAt,
      }).catch(() => {});
      return Response.json({ success: false, status: "test", test_payment: true, webhook_processed: false, ...planMeta });
    }
    if (transaction.domain !== "live") throw new PaymentError(409, "Paystack did not confirm a live payment.");
    // Apply live payment immediately so the user doesn't have to wait on webhook latency (includes referral conversion & banked rewards).
    const applied = await verifyAndApplyPayment(base44, payment).catch(() => null);
    return Response.json({
      success: true,
      status: "success",
      webhook_processed: Boolean(applied?.success),
      ...planMeta,
    });
  } catch (error) {
    return paymentFailure(error);
  }
}