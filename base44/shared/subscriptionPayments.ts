import { checkReferralConversion, applyBankedRewardsForSchool } from "./referralReward.ts";

export const subscriptionPrices = {
  basic: { monthly: 8000, annual: 75000 },
  pro: { monthly: 20000, annual: 190000 },
  max: { monthly: 45000, annual: 420000 },
};

export class PaymentError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function asItems(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}

export async function requireSchoolBillingAccess(base44, schoolId) {
  const user = await base44.auth.me();
  if (!user) throw new PaymentError(401, "Sign in before paying for a subscription.");
  if (typeof schoolId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(schoolId)) {
    throw new PaymentError(400, "The school record is missing. Return to your dashboard.");
  }
  if (user.app_role !== "admin") throw new PaymentError(403, "Only a school administrator can manage subscriptions.");
  const schools = asItems(await base44.entities.School.filter({ id: schoolId }, { limit: 1 }));
  const school = schools[0];
  if (!school) throw new PaymentError(404, "The school record could not be found. Check your school settings before paying.");
  if (school.created_by_id !== user.id) {
    const admins = asItems(await base44.entities.SchoolAdmin.filter({ school_id: schoolId, user_id: user.id, status: "active" }, { limit: 1 }));
    if (!admins[0]) throw new PaymentError(403, "You cannot manage this school's subscription.");
  }
  return user;
}

export async function findSchoolSubscription(base44, schoolId) {
  const items = asItems(await base44.asServiceRole.entities.Subscription.filter({ school_id: schoolId }, { limit: 1 }));
  return items[0] || null;
}

export async function findSubscriptionByCustomerEmail(base44, email) {
  if (!email) return null;
  const items = asItems(await base44.asServiceRole.entities.SubscriptionPayment.filter(
    { customer_email: email },
    { sort: "-created_date", limit: 1 }
  ));
  const payment = items[0];
  if (!payment?.school_id) return null;
  return findSchoolSubscription(base44, payment.school_id);
}

export async function applyRecurringEvent(base44, subscription, eventId, newStatus) {
  if (!subscription) return { success: false, reason: "no_subscription" };
  if (subscription.last_paystack_event_id === eventId) {
    return { success: false, duplicate: true };
  }
  await base44.asServiceRole.entities.Subscription.update(subscription.id, {
    subscription_status: newStatus,
    last_paystack_event_id: eventId,
  });
  return { success: true, applied: true };
}

export function paymentFailure(error) {
  console.error("Subscription payment failed:", error.message);
  return Response.json({ error: error instanceof PaymentError ? error.message : "Payment could not be checked. Try again." }, { status: error.status || 500 });
}

export function validateTransaction(payment, transaction) {
  let metadata = transaction.metadata;
  if (typeof metadata === "string") {
    try {
      metadata = JSON.parse(metadata);
    } catch {
      metadata = {};
    }
  }
  const refOk = String(transaction.reference || "") === String(payment.reference || "");
  const expectedKobo = Number(payment.amount_kobo);
  const paidKobo = Number(transaction.amount);
  const requestedKobo = Number(transaction.requested_amount);
  const feesKobo = Number(transaction.fees);
  const netKobo =
    Number.isFinite(paidKobo) && Number.isFinite(feesKobo) ? paidKobo - feesKobo : NaN;
  // Accept exact amount (merchant absorbs fees) OR fee-passed amount where
  // customer paid >= expected and requested_amount or (amount - fees) matches expected.
  const amtOk =
    Number.isFinite(expectedKobo) &&
    expectedKobo > 0 &&
    Number.isFinite(paidKobo) &&
    paidKobo >= expectedKobo &&
    (paidKobo === expectedKobo ||
      requestedKobo === expectedKobo ||
      (Number.isFinite(netKobo) && Math.abs(netKobo - expectedKobo) <= 100));
  const curOk = String(transaction.currency || "NGN").toUpperCase() === "NGN";
  const emailOk =
    String(transaction.customer?.email || "").trim().toLowerCase() ===
    String(payment.customer_email || "").trim().toLowerCase();

  // Only enforce metadata fields when Paystack echoed them back (Paystack often adds { referrer } only)
  const hasAppMeta =
    metadata &&
    typeof metadata === "object" &&
    Boolean(metadata.school_id || metadata.plan_id || metadata.payment_token);
  const metaOk =
    !hasAppMeta ||
    ((!metadata.school_id || String(metadata.school_id) === String(payment.school_id || "")) &&
      (!metadata.plan_id || String(metadata.plan_id) === String(payment.plan_id || "")) &&
      (!metadata.billing_mode || String(metadata.billing_mode) === String(payment.billing_mode || "")) &&
      (!metadata.payment_token || String(metadata.payment_token) === String(payment.payment_token || "")));

  if (!refOk || !amtOk || !curOk || !emailOk || !metaOk) {
    const reasons = [
      !refOk && "reference",
      !amtOk && `amount (${transaction.amount} vs ${payment.amount_kobo})`,
      !curOk && `currency (${transaction.currency})`,
      !emailOk && "email",
      !metaOk && "metadata",
    ].filter(Boolean);
    console.error("validateTransaction mismatch:", reasons.join(", "));
    throw new PaymentError(
      409,
      `Payment details do not match this subscription (${reasons.join(", ")}). Contact Sqool Pilot support.`
    );
  }
}

export async function paystackApiCall(base44, method, path, payload) {
  const secret = (
    (typeof Deno !== "undefined" ? Deno.env?.get?.("PAYSTACK_SECRET_KEY") : "") ||
    (typeof process !== "undefined" ? process.env?.PAYSTACK_SECRET_KEY : "") ||
    ""
  ).trim();
  if (secret) {
    const res = await fetch(`https://api.paystack.co${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const data = await res.json().catch(() => null);
    return { success: res.ok, status_code: res.status, data };
  }
  // Fallback to Base44 custom integration if PAYSTACK_SECRET_KEY is not set
  if (method === "POST") {
    return base44.asServiceRole.integrations.custom.call("sqool-pilot", `post:${path}`, { payload });
  }
  const ref = path.replace("/transaction/verify/", "");
  return base44.asServiceRole.integrations.custom.call("sqool-pilot", "get:/transaction/verify/{reference}", {
    pathParams: { reference: ref },
  });
}

export async function verifyAndApplyPayment(base44, payment) {
  const result = await paystackApiCall(base44, "GET", `/transaction/verify/${encodeURIComponent(payment.reference)}`);
  if (!result.success || result.data?.status !== true) throw new PaymentError(502, "Paystack could not verify payment. Check the Paystack connection and try again.");
  const transaction = result.data.data;
  if (transaction.status !== "success") return { success: false, payment_status: "pending" };
  validateTransaction(payment, transaction);
  const paidAt = transaction.paid_at || transaction.paidAt;
  if (!paidAt || !Number.isFinite(Date.parse(paidAt))) throw new PaymentError(502, "Paystack did not return a valid payment date. Try checking again.");
  if (transaction.domain === "test") {
    await base44.asServiceRole.entities.SubscriptionPayment.update(payment.id, { status: "test_paid", provider_mode: "test", paid_at: paidAt });
    return { success: false, test_payment: true };
  }
  if (transaction.domain !== "live") throw new PaymentError(409, "Paystack did not confirm a live payment.");
  const subscription = await findSchoolSubscription(base44, payment.school_id);
  if (subscription?.subscription_status === "suspended") throw new PaymentError(403, "Payment is confirmed, but this subscription is suspended. Contact Sqool Pilot support.");
  const alreadyApplied = subscription?.payment_reference === payment.reference;
  const newerPayment = subscription?.last_paystack_paid_at && Date.parse(subscription.last_paystack_paid_at) >= Date.parse(paidAt);
  if (!alreadyApplied && !newerPayment) {
    const dates = subscriptionDates(paidAt, payment.billing_mode, payment.renewal_base_date || "");
    await base44.asServiceRole.entities.Subscription.upsert([{
      school_id: payment.school_id,
      current_plan: payment.plan_id,
      requested_plan: payment.plan_id,
      billing_mode: payment.billing_mode,
      subscription_status: "active",
      payment_reference: payment.reference,
      approved_by: "Paystack",
      last_paystack_paid_at: paidAt,
      scheduled_plan: null,
      scheduled_billing_mode: null,
      scheduled_change_at: null,
      ...dates
    }], { key: "school_id" });
  }
  const cardSignature = String(transaction.authorization?.signature || "").trim();
  await base44.asServiceRole.entities.SubscriptionPayment.update(payment.id, {
    status: "paid",
    provider_mode: "live",
    paid_at: paidAt,
    ...(cardSignature ? { card_signature: cardSignature } : {}),
  });
  // Auto-convert referral with proportional free days & anti-fraud checks
  await checkReferralConversion(base44, payment.school_id, {
    referredPlan: payment.plan_id,
    cardSignature,
    customerEmail: transaction.customer?.email || payment.customer_email || "",
  });
  // Auto-apply any banked ('approved') referral rewards for this school
  await applyBankedRewardsForSchool(base44, payment.school_id);
  return { success: true, applied: !newerPayment || alreadyApplied };
}

export function subscriptionDates(paidAt, billingMode, renewalBaseDate) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(paidAt));
  const part = (type) => parts.find((entry) => entry.type === type).value;
  const startDate = `${part("year")}-${part("month")}-${part("day")}`;
  const baseDate = renewalBaseDate > startDate ? renewalBaseDate : startDate;
  const [year, month, day] = baseDate.split("-").map(Number);
  const months = { monthly: 1, annual: 12 }[billingMode];
  const end = new Date(Date.UTC(year, month - 1 + months, 1));
  const finalDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, finalDay));
  return { start_date: startDate, expiry_date: end.toISOString().slice(0, 10) };
}