/**
 * Sqool Pilot — Subscription Configuration
 * Single source of truth for Basic, Pro, and Max plans, limits, and feature gates.
 * Note: `null` in `limits` represents Unlimited.
 */

export const PLAN_ORDER = ["basic", "pro", "max"];

export const PLANS = {
  basic: {
    id: "basic",
    name: "Basic",
    tagline: "For small schools getting organized",
    price: { monthly: 8000, annual: 75000 },
    currency: "₦",
    color: "blue",
    limits: {
      students: 200,
      staff: 15,
      subAdmins: 1,
      storageGB: 1,
      aiCreditsMonthly: 150,
      jobBoardListings: 0,
      aiQuestionsMax: 10,
      auditLogRetentionDays: 30,
    },
    features: {
      // Legacy / existing keys (preserved for full backward compatibility)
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

      // Core school & records
      autoGraduation: false,
      schoolArchiveFull: false,
      schoolArchiveBulkExport: false,

      // Academics, attendance & results
      attendanceAnalyticsExport: false,
      departmentAllocation: false,
      automatedTeacherComments: false,
      reportCardCustomization: false,
      reportCardBulkExport: false,
      autoTimetable: false,
      timetableSubstitutions: false,

      // Staff attendance & access
      perLevelClockInSchedules: false,
      faceVerificationClockIn: false,
      tempTeacherInviteLinks: false,

      // School HR, recruitment & onboarding
      staffCredentialsVault: false,
      teacherOnboardingDocs: false,
      publicCareersPage: false,
      embeddableCareersWidget: false,
      jobBoardListing: false,
      applicantPipeline: false,
      recruitmentRetentionAudit: false,

      // Fees & communication
      parentPaymentApprovals: false,
      webPushNotifications: false,
      parentInviteCodesAutoMatch: false,

      // AI Teaching Assistant & credits
      aiUsageDashboard: false,
      aiUsageExport: false,
      aiTeacherAllowances: false,
      aiTopUps: true,

      // Support
      prioritySupport: false,
      dedicatedOnboarding: false,
    },
  },

  pro: {
    id: "pro",
    name: "Pro",
    tagline: "For growing schools automating daily operations",
    price: { monthly: 20000, annual: 190000 },
    currency: "₦",
    color: "violet",
    recommended: true,
    limits: {
      students: 800,
      staff: 60,
      subAdmins: 3,
      storageGB: 10,
      aiCreditsMonthly: 500,
      jobBoardListings: 2,
      aiQuestionsMax: 50,
      auditLogRetentionDays: 365,
    },
    features: {
      // Legacy / existing keys (preserved)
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

      // Core school & records
      autoGraduation: true,
      schoolArchiveFull: true,
      schoolArchiveBulkExport: false,

      // Academics, attendance & results
      attendanceAnalyticsExport: true,
      departmentAllocation: true,
      automatedTeacherComments: true,
      reportCardCustomization: true,
      reportCardBulkExport: false,
      autoTimetable: true,
      timetableSubstitutions: false,

      // Staff attendance & access
      perLevelClockInSchedules: true,
      faceVerificationClockIn: true,
      tempTeacherInviteLinks: true,

      // School HR, recruitment & onboarding
      staffCredentialsVault: true,
      teacherOnboardingDocs: true,
      publicCareersPage: true,
      embeddableCareersWidget: false,
      jobBoardListing: true,
      applicantPipeline: true,
      recruitmentRetentionAudit: true,

      // Fees & communication
      parentPaymentApprovals: true,
      webPushNotifications: true,
      parentInviteCodesAutoMatch: true,

      // AI Teaching Assistant & credits
      aiUsageDashboard: true,
      aiUsageExport: false,
      aiTeacherAllowances: true,
      aiTopUps: true,

      // Support
      prioritySupport: true,
      dedicatedOnboarding: false,
    },
  },

  max: {
    id: "max",
    name: "Max",
    tagline: "For large and flagship schools needing unlimited scale",
    price: { monthly: 45000, annual: 420000 },
    currency: "₦",
    color: "slate",
    limits: {
      students: null,
      staff: null,
      subAdmins: 10,
      storageGB: 50,
      aiCreditsMonthly: 1500,
      jobBoardListings: null,
      aiQuestionsMax: 50,
      auditLogRetentionDays: null,
    },
    features: {
      // Legacy / existing keys (preserved)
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

      // Core school & records
      autoGraduation: true,
      schoolArchiveFull: true,
      schoolArchiveBulkExport: true,

      // Academics, attendance & results
      attendanceAnalyticsExport: true,
      departmentAllocation: true,
      automatedTeacherComments: true,
      reportCardCustomization: true,
      reportCardBulkExport: true,
      autoTimetable: true,
      timetableSubstitutions: true,

      // Staff attendance & access
      perLevelClockInSchedules: true,
      faceVerificationClockIn: true,
      tempTeacherInviteLinks: true,

      // School HR, recruitment & onboarding
      staffCredentialsVault: true,
      teacherOnboardingDocs: true,
      publicCareersPage: true,
      embeddableCareersWidget: true,
      jobBoardListing: true,
      applicantPipeline: true,
      recruitmentRetentionAudit: true,

      // Fees & communication
      parentPaymentApprovals: true,
      webPushNotifications: true,
      parentInviteCodesAutoMatch: true,

      // AI Teaching Assistant & credits
      aiUsageDashboard: true,
      aiUsageExport: true,
      aiTeacherAllowances: true,
      aiTopUps: true,

      // Support
      prioritySupport: true,
      dedicatedOnboarding: true,
    },
  },
};

export const LIMIT_LABELS = {
  students: "Students",
  staff: "Staff Accounts",
  subAdmins: "Sub-Admin Accounts",
  storageGB: "File Storage",
  aiCreditsMonthly: "AI Credits / mo",
  jobBoardListings: "Job Board Listings",
  aiQuestionsMax: "Max AI Questions / Set",
  auditLogRetentionDays: "Audit Log History",
};

export const FEATURE_LABELS = {
  // Core & legacy
  studentAttendance: "Student Attendance",
  gradesAndReports: "Grades & Report Cards",
  reportCardPdfExport: "Clean Report Card PDF Export",
  reportCardCustomization: "Custom Report Card Template & Settings",
  reportCardBulkExport: "Bulk Term Report Card Export",
  feePdfExport: "Fee PDF Reports & Statements",
  feeInstallmentTracking: "Fee Installment Tracking",
  parentPaymentApprovals: "Parent Payment Proof & Approval Queue",
  pdfReportExport: "PDF Report Export",
  schoolCalendar: "School Calendar & Closure Exclusion",
  autoGraduation: "Auto-Graduation & Archiving",
  schoolArchiveFull: "School Archive & Restore",
  schoolArchiveBulkExport: "Bulk Archive & CSV Export",

  // Academics & attendance
  attendanceAnalyticsExport: "Attendance Analytics, Alerts & Export",
  departmentAllocation: "SS Department Subject Allocation",
  automatedTeacherComments: "Automated Teacher Comment Suggestions",
  autoTimetable: "Automatic Timetable Solver (AI Rules)",
  timetableSubstitutions: "Timetable Substitutions & Multi-Version",

  // Staff attendance & security
  geofencingClockIn: "Staff Geofencing Clock-In",
  perLevelClockInSchedules: "Per-Level Clock-In Schedules (Primary / Secondary)",
  faceVerificationClockIn: "Face Verification & Photo Approvals",
  tempTeacherInviteLinks: "Temporary One-Time Teacher Invite Links",

  // School HR & recruitment
  staffCredentialsVault: "Staff Records & Credentials Vault",
  teacherOnboardingDocs: "Teacher Self-Service Onboarding Docs",
  publicCareersPage: "Public School Careers Page",
  embeddableCareersWidget: "Embeddable Careers Website Widget",
  jobBoardListing: "Sqool Pilot Job Board Listings",
  applicantPipeline: "Applicant Pipeline & 1-Click Hire",
  recruitmentRetentionAudit: "Recruitment Data Retention & Audit Logs",

  // Communication & parent linking
  emailNotifications: "Email Notifications",
  inAppNotifications: "In-App Notifications & Admin Alerts",
  webPushNotifications: "High-Urgency Web Push Notifications",
  parentInviteCodesAutoMatch: "Parent Invite Codes & Auto-Matching",

  // AI Teaching Assistant
  pilotAI: "AI Teaching Assistant (Gemini Flash)",
  aiUsageDashboard: "AI Usage Dashboard & Transaction Ledger",
  aiUsageExport: "AI Transaction Ledger CSV Export",
  aiTeacherAllowances: "Per-Teacher AI Credit Allowances",
  aiTopUps: "AI Credit Top-Up Packs",

  // Support
  support247: "Email & WhatsApp Support",
  prioritySupport: "Priority WhatsApp Support",
  dedicatedOnboarding: "Dedicated Onboarding & Priority Support",
};

export const FEATURE_GROUPS = [
  {
    id: "core",
    label: "Core School & Archive",
    keys: [
      "studentAttendance",
      "gradesAndReports",
      "schoolCalendar",
      "autoGraduation",
      "schoolArchiveFull",
      "schoolArchiveBulkExport",
    ],
  },
  {
    id: "academics",
    label: "Academics, Results & Timetable",
    keys: [
      "attendanceAnalyticsExport",
      "departmentAllocation",
      "automatedTeacherComments",
      "reportCardCustomization",
      "reportCardPdfExport",
      "reportCardBulkExport",
      "autoTimetable",
      "timetableSubstitutions",
    ],
  },
  {
    id: "hr",
    label: "Staff Attendance & School HR",
    keys: [
      "geofencingClockIn",
      "perLevelClockInSchedules",
      "faceVerificationClockIn",
      "tempTeacherInviteLinks",
      "staffCredentialsVault",
      "teacherOnboardingDocs",
      "publicCareersPage",
      "embeddableCareersWidget",
      "jobBoardListing",
      "applicantPipeline",
      "recruitmentRetentionAudit",
    ],
  },
  {
    id: "finance",
    label: "Fees & Communication",
    keys: [
      "feeInstallmentTracking",
      "parentPaymentApprovals",
      "feePdfExport",
      "emailNotifications",
      "inAppNotifications",
      "webPushNotifications",
      "parentInviteCodesAutoMatch",
    ],
  },
  {
    id: "ai",
    label: "AI Teaching Assistant & Support",
    keys: [
      "pilotAI",
      "aiUsageDashboard",
      "aiUsageExport",
      "aiTeacherAllowances",
      "aiTopUps",
      "support247",
      "prioritySupport",
      "dedicatedOnboarding",
    ],
  },
];

export const PAYMENT_INFO = {
  accountName: "Sqool Pilot Technologies",
  accountNumber: "0123456789",
  bankName: "First Bank Nigeria",
};

/** Format a limit value cleanly for UI display */
export function formatLimitValue(limitKey, val) {
  if (val === null || val === undefined || val === Infinity) return "Unlimited";
  if (limitKey === "storageGB") return `${val}GB`;
  if (limitKey === "auditLogRetentionDays") {
    if (val >= 365) return `${Math.round(val / 365)} year${val >= 730 ? "s" : ""}`;
    return `${val} days`;
  }
  return Number(val).toLocaleString();
}

/** Get minimum plan required for a feature */
export function getRequiredPlan(featureKey) {
  for (const planId of PLAN_ORDER) {
    if (PLANS[planId]?.features?.[featureKey]) return planId;
  }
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

/** Check if school is within a usage limit (null/Infinity = unlimited) */
export function isWithinLimit(subscription, limitKey, currentCount) {
  if (!subscription) return false;
  const plan = PLANS[subscription.current_plan];
  if (!plan) return false;
  const limit = plan.limits[limitKey];
  if (limit === null || limit === undefined || limit === Infinity) return true;
  return currentCount < limit;
}

/** Get limit value for plan (null = unlimited) */
export function getPlanLimit(subscription, limitKey) {
  if (!subscription) return 0;
  const plan = PLANS[subscription.current_plan];
  if (!plan) return 0;
  return plan.limits[limitKey];
}
