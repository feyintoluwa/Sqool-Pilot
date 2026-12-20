/**
 * LimitGuard — helper to enforce usage limits.
 * Call checkLimit() before adding a new record.
 * Returns { allowed, message, limitKey } or null if allowed.
 */

import { isWithinLimit, getPlanLimit, PLANS } from "@/lib/subscriptionConfig";

function nextPlanLabel(plan) {
  if (plan === "basic") return "Pro";
  if (plan === "pro") return "Max";
  return null;
}

export function checkStudentLimit(subscription, currentCount) {
  if (isWithinLimit(subscription, "students", currentCount)) return null;
  const limit = getPlanLimit(subscription, "students");
  const plan = subscription?.current_plan || "basic";
  const nextPlan = nextPlanLabel(plan);
  return {
    allowed: false,
    limitKey: "students",
    featureKey: "studentCapacity",
    message: `Student limit reached (${limit ?? "plan"} max on ${PLANS[plan]?.name || plan} plan).${nextPlan ? ` Upgrade to ${nextPlan} to add more students.` : ""}`,
  };
}

export function checkStaffLimit(subscription, currentCount) {
  if (isWithinLimit(subscription, "staff", currentCount)) return null;
  const limit = getPlanLimit(subscription, "staff");
  const plan = subscription?.current_plan || "basic";
  const nextPlan = nextPlanLabel(plan);
  return {
    allowed: false,
    limitKey: "staff",
    featureKey: "staffAccounts",
    message: `Staff limit reached (${limit ?? "plan"} max on ${PLANS[plan]?.name || plan} plan).${nextPlan ? ` Upgrade to ${nextPlan} to add more staff.` : ""}`,
  };
}

export function checkSubAdminLimit(subscription, currentCount) {
  if (isWithinLimit(subscription, "subAdmins", currentCount)) return null;
  const limit = getPlanLimit(subscription, "subAdmins");
  const plan = subscription?.current_plan || "basic";
  const nextPlan = nextPlanLabel(plan);
  return {
    allowed: false,
    limitKey: "subAdmins",
    featureKey: "subAdminAccounts",
    message: `Sub-admin limit reached (${limit ?? "plan"} max on ${PLANS[plan]?.name || plan} plan).${nextPlan ? ` Upgrade to ${nextPlan} to add more admins.` : ""}`,
  };
}