import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { PaymentError, verifyAndApplyPayment } from "../../shared/subscriptionPayments.ts";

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

export default async function(req) {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "This endpoint only accepts Paystack webhook events." }, { status: 405 });
    }

    const secret = process.env.PAYSTACK_SECRET_KEY;
    const signatureHeader = req.headers.get("x-paystack-signature");
    const rawBody = await req.text();

    const valid = await validateSignature(rawBody, signatureHeader, secret);
    if (!valid) {
      return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    if (event?.event !== "charge.success") {
      return Response.json({ received: true });
    }

    const reference = event?.data?.reference;
    if (typeof reference !== "string" || !/^[a-zA-Z0-9.=-]{1,120}$/.test(reference)) {
      return Response.json({ received: true });
    }

    const base44 = createClientFromRequest(req);
    const { items } = await base44.asServiceRole.entities.SubscriptionPayment.filter(
      { reference },
      { limit: 1 }
    );
    const payment = items[0];
    if (!payment) {
      return Response.json({ received: true });
    }

    if (payment.status === "paid" || payment.status === "test_paid") {
      return Response.json({ received: true, duplicate: true });
    }

    const result = await verifyAndApplyPayment(base44, payment);
    return Response.json({ received: true, applied: result.success });
  } catch (error) {
    if (error instanceof PaymentError && (error.status === 403 || error.status === 409)) {
      console.error("Webhook skipped:", error.message);
      return Response.json({ received: true, skipped: error.message });
    }
    console.error("Paystack webhook failed:", error.message);
    return Response.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}