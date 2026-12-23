import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { PaymentError, paymentFailure, requireSchoolBillingAccess, verifyAndApplyPayment, asItems } from "../../shared/subscriptionPayments.ts";

export default async function(req) {
  try {
    if (req.method !== "POST") return Response.json({ error: "Use the subscription page to check a payment." }, { status: 405 });
    const { school_id, reference } = await req.json();
    if (typeof reference !== "string" || !/^[a-zA-Z0-9.=-]{1,120}$/.test(reference)) throw new PaymentError(400, "The payment reference is not valid. Return to your subscription page.");
    const base44 = createClientFromRequest(req);
    await requireSchoolBillingAccess(base44, school_id);
    const items = asItems(await base44.asServiceRole.entities.SubscriptionPayment.filter({ reference, school_id }));
    const payment = items[0];
    if (!payment) throw new PaymentError(404, "This payment reference does not belong to your school.");
    if (payment.status === "paid") return Response.json({ success: true, applied: false });
    if (payment.status === "test_paid") return Response.json({ success: false, test_payment: true });
    // Triggers payment application, clears scheduled downgrade, referral conversion & banked rewards.
    const result = await verifyAndApplyPayment(base44, payment);
    return Response.json(result);
  } catch (error) {
    return paymentFailure(error);
  }
}