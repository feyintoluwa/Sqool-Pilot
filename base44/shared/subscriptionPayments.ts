export const subscriptionPrices = {
  basic: { monthly: 8000, termly: 22000, annual: 60000 },
  pro: { monthly: 20000, termly: 55000, annual: 150000 }
};

export class PaymentError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function requireSchoolBillingAccess(base44, schoolId) {
  const user = await base44.auth.me();
  if (!user) throw new PaymentError(401, "Sign in before paying for a subscription.");
  if (typeof schoolId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(schoolId)) {
    throw new PaymentError(400, "The school record is missing. Return to your dashboard.");
  }
  if (user.app_role !== "admin") throw new PaymentError(403, "Only a school administrator can manage subscriptions.");
  const { items: schools } = await base44.entities.School.filter({ id: schoolId }, { limit: 1 });
  const school = schools[0];
  if (!school) throw new PaymentError(404, "The school record could not be found. Check your school settings before paying.");
  if (school.admin_user_id !== user.id) {
    const { items: admins } = await base44.entities.SchoolAdmin.filter({ school_id: schoolId, user_id: user.id, status: "active" }, { limit: 1 });
    if (!admins[0]) throw new PaymentError(403, "You cannot manage this school's subscription.");
  }
  return user;
}

export async function findSchoolSubscription(base44, schoolId) {
  const { items } = await base44.asServiceRole.entities.Subscription.filter({ school_id: schoolId }, { limit: 1 });
  return items[0] || null;
}

export function paymentFailure(error) {
  console.error("Subscription payment failed:", error.message);
  return Response.json({ error: error instanceof PaymentError ? error.message : "Payment could not be checked. Try again." }, { status: error.status || 500 });
}

export function subscriptionDates(paidAt, billingMode, renewalBaseDate) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(paidAt));
  const part = (type) => parts.find((entry) => entry.type === type).value;
  const startDate = `${part("year")}-${part("month")}-${part("day")}`;
  const baseDate = renewalBaseDate > startDate ? renewalBaseDate : startDate;
  const [year, month, day] = baseDate.split("-").map(Number);
  const months = { monthly: 1, termly: 4, annual: 12 }[billingMode];
  const end = new Date(Date.UTC(year, month - 1 + months, 1));
  const finalDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, finalDay));
  return { start_date: startDate, expiry_date: end.toISOString().slice(0, 10) };
}