/**
 * Sqool Pilot — Subscription Configuration
 * Single source of truth for plan features and limits.
 */

export const PLANS = {
  basic: {
    id: "basic",
    name: "Basic",
    price: { monthly: 15000, termly: 40000, annual: 150000 },
    currency: "₦",
    color: "blue",
    limits: {
      students: 200,
      staff: 15,
      subAdmins: 1,
      storageGB: 0.5,
    },
    features: {
      studentAttendance: true,
      gradesAndReports: true,
      reportCardPdfExport: false,
      feePdfExport: false,
      feeInstallmentTracking: false,
      pdfReportExport: false,
      schoolCalendar: false,
      emailNotifications: true,
      inAppNotifications: true,
      pilotAI: true,
      geofencingClockIn: false,
      support247: true,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: { monthly: 35000, termly: 95000, annual: 350000 },
    currency: "₦",
    color: "violet",
    recommended: true,
    limits: {
      students: 800,
      staff: 60,
      subAdmins: 2,
      storageGB: 5,
    },
    features: {
      studentAttendance: true,
      gradesAndReports: true,
      reportCardPdfExport: true,
      feePdfExport: true,
      feeInstallmentTracking: true,
      pdfReportExport: true,
      schoolCalendar: true,
      emailNotifications: true,
      inAppNotifications: true,
      pilotAI: true,
      geofencingClockIn: true,
      support247: true,
    },
  },
};

export const FEATURE_LABELS = {
  studentAttendance: "Student Attendance",
  gradesAndReports: "Grades & Report Cards",
  reportCardPdfExport: "Report Card PDF Export",
  feePdfExport: "Fee PDF Export",
  feeInstallmentTracking: "Fee Installment Tracking",
  pdfReportExport: "PDF Report Export",
  schoolCalendar: "School Calendar",
  emailNotifications: "Email Notifications",
  inAppNotifications: "In-App Notifications",
  pilotAI: "Pilot AI Assistant",
  geofencingClockIn: "Geofencing Clock-In",
  support247: "24/7 Support",
};

export const PAYMENT_INFO = {
  accountName: "Sqool Pilot Technologies",
  accountNumber: "0123456789",
  bankName: "First Bank Nigeria",
};

/** Get minimum plan required for a feature */
export function getRequiredPlan(featureKey) {
  if (PLANS.basic.features[featureKey]) return "basic";
  if (PLANS.pro.features[featureKey]) return "pro";
  return "pro";
}

/** Check if a subscription is considered active/usable */
export function isSubscriptionActive(subscription) {
  if (!subscription) return false;
  const { subscription_status } = subscription;
  return ["trial", "active"].includes(subscription_status);
}

/** Check if school can use a specific feature */
export function canUseFeature(subscription, featureKey) {
  if (!subscription) return false;
  if (!isSubscriptionActive(subscription)) return false;
  const plan = PLANS[subscription.current_plan];
  if (!plan) return false;
  return !!plan.features[featureKey];
}

/** Check if school is within a usage limit */
export function isWithinLimit(subscription, limitKey, currentCount) {
  if (!subscription) return false;
  const plan = PLANS[subscription.current_plan];
  if (!plan) return false;
  return currentCount < plan.limits[limitKey];
}

/** Get limit value for plan */
export function getPlanLimit(subscription, limitKey) {
  if (!subscription) return 0;
  const plan = PLANS[subscription.current_plan];
  if (!plan) return 0;
  return plan.limits[limitKey];
}