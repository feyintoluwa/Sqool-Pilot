import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { PaymentError, paymentFailure, requireSchoolBillingAccess, findSchoolSubscription, subscriptionPrices, paystackApiCall } from "../../shared/subscriptionPayments.ts";

export default async function(req) {
  try {
    if (req.method !== "POST") return Response.json({ error: "Use checkout to start a payment." }, { status: 405 });
    const { school_id, plan_id, billing_mode, callback_origin } = await req.json();
    if (!Object.hasOwn(subscriptionPrices, plan_id) || !Object.hasOwn(subscriptionPrices[plan_id], billing_mode)) {
      throw new PaymentError(400, "Choose a valid plan and billing period.");
    }
    let callbackBase = "https://sqoolpilot.com";
    const candidateOrigin = String(callback_origin || req.headers.get("origin") || "").trim();
    if (candidateOrigin) {
      try {
        const parsed = new URL(candidateOrigin);
        if (parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
          callbackBase = parsed.origin;
        }
      } catch {
        // fall back to default
      }
    }
    const base44 = createClientFromRequest(req);
    const user = await requireSchoolBillingAccess(base44, school_id);
    const subscription = await findSchoolSubscription(base44, school_id);
    if (subscription?.subscription_status === "suspended") throw new PaymentError(403, "This subscription is suspended. Contact Sqool Pilot support before paying.");
    if (subscription?.subscription_status === "pending_payment") throw new PaymentError(409, "Your earlier payment is still being reviewed. Wait for confirmation before paying again.");
    const todayStr = new Date().toISOString().slice(0, 10);
    if (
      subscription?.subscription_status === "active" &&
      subscription.current_plan === plan_id &&
      (subscription.billing_mode || "monthly") === billing_mode &&
      subscription.expiry_date &&
      String(subscription.expiry_date).slice(0, 10) > todayStr
    ) {
      throw new PaymentError(
        409,
        `Your ${plan_id.toUpperCase()} (${billing_mode}) plan is still active until ${String(subscription.expiry_date).slice(0, 10)}. You can renew once it expires.`
      );
    }
    const recent = await base44.asServiceRole.entities.SubscriptionPayment.count({ user_id: user.id, created_date: { $gte: new Date(Date.now() - 600000).toISOString() } });
    if (recent >= 5) throw new PaymentError(429, "You have opened several checkouts. Wait a few minutes before trying again.");
    const reference = `sqool-${crypto.randomUUID()}`;
    const paymentToken = crypto.randomUUID();
    const amount = subscriptionPrices[plan_id][billing_mode] * 100;
    const result = await paystackApiCall(base44, "POST", "/transaction/initialize", {
      email: user.email,
      amount,
      currency: "NGN",
      reference,
      callback_url: `${callbackBase}/payment/callback`,
      metadata: { school_id, plan_id, billing_mode, payment_token: paymentToken }
    });
    if (!result.success || result.data?.status !== true) {
      throw new PaymentError(502, result.status_code === 401 ? "Paystack rejected the connection. Check PAYSTACK_SECRET_KEY in your Base44 environment secrets." : "Paystack could not start checkout. Try again shortly.");
    }
    const checkout = result.data.data;
    const url = new URL(checkout.authorization_url);
    if (url.protocol !== "https:" || url.hostname !== "checkout.paystack.com" || checkout.reference !== reference) {
      throw new PaymentError(502, "Paystack returned an unexpected checkout. Try again.");
    }
    await base44.asServiceRole.entities.SubscriptionPayment.create({
      school_id,
      user_id: user.id,
      customer_email: user.email,
      plan_id,
      billing_mode,
      amount_kobo: amount,
      currency: "NGN",
      reference,
      payment_token: paymentToken,
      authorization_url: url.href,
      renewal_base_date: subscription?.subscription_status === "active" && subscription.current_plan === plan_id ? subscription.expiry_date || "" : "",
      status: "pending"
    });
    return Response.json({ authorization_url: url.href, reference });
  } catch (error) {
    return paymentFailure(error);
  }
}