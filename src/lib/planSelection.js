const STORAGE_KEY = "sqool_selected_plan";
const VALID_PLANS = new Set(["basic", "pro", "max"]);
const VALID_BILLING = new Set(["monthly", "annual"]);

export function normalizePlanId(planId) {
  const val = String(planId || "").trim().toLowerCase();
  return VALID_PLANS.has(val) ? val : null;
}

export function normalizeBillingMode(billingMode) {
  const val = String(billingMode || "").trim().toLowerCase();
  return VALID_BILLING.has(val) ? val : null;
}

export function saveSelectedPlan(planId, billingMode) {
  const plan = normalizePlanId(planId);
  if (!plan || typeof window === "undefined") return null;
  const billing = normalizeBillingMode(billingMode) || "monthly";
  const payload = { plan, billing };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
  return payload;
}

export function readSelectedPlan() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const plan = normalizePlanId(parsed?.plan);
    if (!plan) return null;
    return {
      plan,
      billing: normalizeBillingMode(parsed?.billing) || "monthly",
    };
  } catch {
    return null;
  }
}

export function clearSelectedPlan() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function captureSelectedPlanFromUrl(search) {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(search ?? window.location.search);
  const plan = normalizePlanId(params.get("plan"));
  const billing = normalizeBillingMode(params.get("billing"));
  if (plan) {
    return saveSelectedPlan(plan, billing || "monthly");
  }
  return readSelectedPlan();
}