import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { PaymentError, paymentFailure, validateTransaction } from "../../shared/subscriptionPayments.ts";

export default async function(req) {
  try {
    if (req.method !== "POST") return Response.json({ error: "Use the payment callback page to check a payment." }, { status: 405 });
    const { reference } = await req.json();
    if (typeof reference !== "string" || !/^[a-zA-Z0-9.=-]{1,120}$/.test(reference)) {
      throw new PaymentError(400, "The payment reference is not valid. Return to your subscription page.");
    }
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) throw new PaymentError(401, "Sign in to check your payment.");
    const { items } = await base44.asServiceRole.entities.SubscriptionPayment.filter({ reference }, { limit: 1 });
    const payment = items[0];
    if (!payment) throw new PaymentError(404, "This payment reference was not found. Return to your subscription page.");
    if (payment.customer_email.toLowerCase() !== user.email.toLowerCase()) {
      throw new PaymentError(403, "This payment belongs to a different account.");
    }

    // If the webhook already processed this payment, report the final state.
    if (payment.status === "paid") {
      return Response.json({ success: true, status: "success", webhook_processed: true });
    }
    if (payment.status === "test_paid") {
      return Response.json({ success: false, status: "test", test_payment: true, webhook_processed: false });
    }

    // Verify with Paystack (read-only — the webhook activates the subscription, not this call).
    const result = await base44.asServiceRole.integrations.custom.call("sqool-pilot", "get:/transaction/verify/{reference}", { pathParams: { reference: payment.reference } });
    if (!result.success || result.data?.status !== true) {
      throw new PaymentError(502, "Paystack could not verify the payment. Try again shortly.");
    }
    const transaction = result.data.data;
    if (transaction.status !== "success") {
      return Response.json({ success: false, status: "pending", webhook_processed: false });
    }
    validateTransaction(payment, transaction);
    if (transaction.domain === "test") {
      return Response.json({ success: false, status: "test", test_payment: true, webhook_processed: false });
    }
    if (transaction.domain !== "live") throw new PaymentError(409, "Paystack did not confirm a live payment.");
    // Paystack confirmed the payment; the webhook will activate the subscription.
    return Response.json({ success: true, status: "success", webhook_processed: false });
  } catch (error) {
    return paymentFailure(error);
  }
}