import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { PaymentError, verifyAndApplyPayment, findSubscriptionByCustomerEmail, applyRecurringEvent, asItems } from "../../shared/subscriptionPayments.ts";

async function validateSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (expected.length !== signatureHeader.length) return false;
  let diff = 0;
  for (let i = 0; i < signatureHeader.length; i++) {
    diff |= expected.charCodeAt(i) ^ signatureHeader.charCodeAt(i);
  }
  return diff === 0;
}

function buildEventId(eventType, data) {
  const seed = data?.id || data?.reference || data?.subscription_code || JSON.stringify(data || {});
  return `${eventType}:${seed}`;
}

function customerEmail(data) {
  if (!data) return null;
  if (typeof data.customer === "object" && data.customer?.email) return data.customer.email;
  if (typeof data.customer_email === "string") return data.customer_email;
  return null;
}

export default async function(req) {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "This endpoint only accepts Paystack webhook events." }, { status: 405 });
    }

    const secret = (
      (typeof Deno !== "undefined" ? Deno.env?.get?.("PAYSTACK_SECRET_KEY") : "") ||
      (typeof process !== "undefined" ? process.env?.PAYSTACK_SECRET_KEY : "") ||
      ""
    ).trim();
    const signatureHeader = req.headers.get("x-paystack-signature");
    const rawBody = await req.text();

    const valid = await validateSignature(rawBody, signatureHeader, secret);
    if (!valid) {
      return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const eventType = event?.event;
    const data = event?.data || {};
    const base44 = createClientFromRequest(req);

    // charge.success — one-time and first recurring payment. Idempotent via SubscriptionPayment.status.
    if (eventType === "charge.success") {
      const reference = data?.reference;
      if (typeof reference !== "string" || !/^[a-zA-Z0-9.=-]{1,120}$/.test(reference)) {
        return Response.json({ received: true });
      }
      const items = asItems(
        await base44.asServiceRole.entities.SubscriptionPayment.filter({ reference })
      );
      const payment = items[0];
      if (!payment) {
        return Response.json({ received: true });
      }
      if (payment.status === "paid" || payment.status === "test_paid") {
        return Response.json({ received: true, duplicate: true });
      }
      // Verifies payment, clears scheduled downgrade, runs anti-fraud referral conversion & applies banked rewards.
      const result = await verifyAndApplyPayment(base44, payment);
      return Response.json({ received: true, applied: result.success });
    }

    // Recurring subscription events — idempotent via Subscription.last_paystack_event_id.
    const recurring = {
      "invoice.payment_failed": "pending_payment",
      "subscription.disable": "suspended",
      "subscription.not_renew": "expired",
    };
    const newStatus = recurring[eventType];
    if (newStatus) {
      const email = customerEmail(data);
      const subscription = await findSubscriptionByCustomerEmail(base44, email);
      const eventId = buildEventId(eventType, data);
      const result = await applyRecurringEvent(base44, subscription, eventId, newStatus);
      return Response.json({ received: true, ...result });
    }

    return Response.json({ received: true });
  } catch (error) {
    if (error instanceof PaymentError && (error.status === 403 || error.status === 409)) {
      console.error("Webhook skipped:", error.message);
      return Response.json({ received: true, skipped: error.message });
    }
    console.error("Paystack webhook failed:", error.message);
    return Response.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}