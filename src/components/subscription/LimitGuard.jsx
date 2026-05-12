/**
 * LimitGuard — helper to enforce usage limits.
 * Call checkLimit() before adding a new record.
 * Returns { allowed, message, limitKey } or null if allowed.
 */

import { isWithinLimit, getPlanLimit, PLANS } from "@/lib/subscriptionConfig";

export function checkStudentLimit(subscription, currentCount) {
  if (isWithinLimit(subscription, "students", currentCount)) return null;
  const limit = getPlanLimit(subscription, "students");
  const plan = subscription?.current_plan || "basic";
  const nextPlan = plan === "basic" ? "Pro" : null;
  return {
    allowed: false,
    limitKey: "students",
    featureKey: "studentCapacity",
    message: `Student limit reached (${limit} max on ${PLANS[plan]?.name} plan).${nextPlan ? ` Upgrade to ${nextPlan} to add more students.` : ""}`,
  };
}

export function checkStaffLimit(subscription, currentCount) {
  if (isWithinLimit(subscription, "staff", currentCount)) return null;
  const limit = getPlanLimit(subscription, "staff");
  const plan = subscription?.current_plan || "basic";
  return {
    allowed: false,
    limitKey: "staff",
    featureKey: "staffAccounts",
    message: `Staff limit reached (${limit} max on ${PLANS[plan]?.name} plan). Upgrade to add more staff.`,
  };
}

export function checkSubAdminLimit(subscription, currentCount) {
  if (isWithinLimit(subscription, "subAdmins", currentCount)) return null;
  const limit = getPlanLimit(subscription, "subAdmins");
  const plan = subscription?.current_plan || "basic";
  return {
    allowed: false,
    limitKey: "subAdmins",
    featureKey: "subAdminAccounts",
    message: `Sub-admin limit reached (${limit} max on ${PLANS[plan]?.name} plan). Upgrade to add more admins.`,
  };
}