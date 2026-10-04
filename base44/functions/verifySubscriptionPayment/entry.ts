import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { PaymentError, paymentFailure, requireSchoolBillingAccess, findSchoolSubscription, subscriptionDates } from "../../shared/subscriptionPayments.ts";

export default async function(req) {
  try {
    if (req.method !== "POST") return Response.json({ error: "Use the subscription page to check a payment." }, { status: 405 });
    const { school_id, reference } = await req.json();
    if (typeof reference !== "string" || !/^[a-zA-Z0-9.=-]{1,120}$/.test(reference)) throw new PaymentError(400, "The payment reference is not valid. Return to your subscription page.");
    const base44 = createClientFromRequest(req);
    await requireSchoolBillingAccess(base44, school_id);
    const { items } = await base44.asServiceRole.entities.SubscriptionPayment.filter({ reference, school_id }, { limit: 1 });
    const payment = items[0];
    if (!payment) throw new PaymentError(404, "This payment reference does not belong to your school.");
    if (payment.status === "paid") return Response.json({ success: true, applied: false });
    if (payment.status === "test_paid") return Response.json({ success: false, test_payment: true });
    const result = await base44.asServiceRole.integrations.custom.call("sqool-pilot", "get:/transaction/verify/{reference}", { pathParams: { reference } });
    if (!result.success || result.data?.status !== true) throw new PaymentError(502, "Paystack could not verify payment. Check the Paystack connection and try again.");
    const transaction = result.data.data;
    if (transaction.status !== "success") return Response.json({ success: false, payment_status: "pending" });
    const metadata = typeof transaction.metadata === "string" ? JSON.parse(transaction.metadata) : transaction.metadata;
    if (transaction.reference !== payment.reference || transaction.amount !== payment.amount_kobo || transaction.currency !== "NGN" || transaction.customer?.email?.toLowerCase() !== payment.customer_email.toLowerCase() || metadata?.school_id !== payment.school_id || metadata?.plan_id !== payment.plan_id || metadata?.billing_mode !== payment.billing_mode || metadata?.payment_token !== payment.payment_token) {
      throw new PaymentError(409, "Payment details do not match this subscription. Contact Sqool Pilot support.");
    }
    const paidAt = transaction.paid_at || transaction.paidAt;
    if (!paidAt || !Number.isFinite(Date.parse(paidAt))) throw new PaymentError(502, "Paystack did not return a valid payment date. Try checking again.");
    if (transaction.domain === "test") {
      await base44.asServiceRole.entities.SubscriptionPayment.update(payment.id, { status: "test_paid", provider_mode: "test", paid_at: paidAt });
      return Response.json({ success: false, test_payment: true });
    }
    if (transaction.domain !== "live") throw new PaymentError(409, "Paystack did not confirm a live payment.");
    const subscription = await findSchoolSubscription(base44, school_id);
    if (subscription?.subscription_status === "suspended") throw new PaymentError(403, "Payment is confirmed, but this subscription is suspended. Contact Sqool Pilot support.");
    const alreadyApplied = subscription?.payment_reference === reference;
    const newerPayment = subscription?.last_paystack_paid_at && Date.parse(subscription.last_paystack_paid_at) >= Date.parse(paidAt);
    if (!alreadyApplied && !newerPayment) {
      const dates = subscriptionDates(paidAt, payment.billing_mode, payment.renewal_base_date || "");
      await base44.asServiceRole.entities.Subscription.upsert([{
        school_id,
        current_plan: payment.plan_id,
        requested_plan: payment.plan_id,
        billing_mode: payment.billing_mode,
        subscription_status: "active",
        payment_reference: reference,
        approved_by: "Paystack",
        last_paystack_paid_at: paidAt,
        ...dates
      }], { key: "school_id" });
    }
    await base44.asServiceRole.entities.SubscriptionPayment.update(payment.id, { status: "paid", provider_mode: "live", paid_at: paidAt });
    return Response.json({ success: true, applied: !newerPayment || alreadyApplied });
  } catch (error) {
    return paymentFailure(error);
  }
}