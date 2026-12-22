// Server-side Subscription Feature & Limit Gate Helpers.
// Mirrors src/lib/subscriptionConfig.js 1:1 so backend functions cannot be bypassed by direct API calls.

export const PLAN_ORDER = ['basic', 'pro', 'max'] as const;
export type PlanId = (typeof PLAN_ORDER)[number];
export const TRIAL_DURATION_DAYS = 7;
export const PAID_GRACE_DAYS = 3;

export const PLAN_LIMITS: Record<PlanId, Record<string, number | null>> = {
  basic: {
    students: 200,
    staff: 15,
    subAdmins: 1,
    storageGB: 1,
    aiCreditsMonthly: 150,
    jobBoardListings: 0,
    aiQuestionsMax: 10,
    auditLogRetentionDays: 30,
  },
  pro: {
    students: 800,
    staff: 60,
    subAdmins: 3,
    storageGB: 10,
    aiCreditsMonthly: 500,
    jobBoardListings: 2,
    aiQuestionsMax: 50,
    auditLogRetentionDays: 365,
  },
  max: {
    students: null,
    staff: null,
    subAdmins: 10,
    storageGB: 50,
    aiCreditsMonthly: 1500,
    jobBoardListings: null,
    aiQuestionsMax: 50,
    auditLogRetentionDays: null,
  },
};

export const PLAN_FEATURES: Record<PlanId, Record<string, boolean>> = {
  basic: {
    reportCardPdfExport: false,
    feePdfExport: false,
    feeInstallmentTracking: false,
    pdfReportExport: false,
    schoolCalendar: false,
    geofencingClockIn: false,
    autoGraduation: false,
    schoolArchiveFull: false,
    schoolArchiveBulkExport: false,
    attendanceAnalyticsExport: false,
    departmentAllocation: false,
    automatedTeacherComments: false,
    reportCardCustomization: false,
    reportCardBulkExport: false,
    autoTimetable: false,
    timetableSubstitutions: false,
    perLevelClockInSchedules: false,
    faceVerificationClockIn: false,
    tempTeacherInviteLinks: false,
    staffCredentialsVault: false,
    teacherOnboardingDocs: false,
    publicCareersPage: false,
    embeddableCareersWidget: false,
    jobBoardListing: false,
    applicantPipeline: false,
    recruitmentRetentionAudit: false,
    parentPaymentApprovals: false,
    webPushNotifications: false,
    parentInviteCodesAutoMatch: false,
    whatsappShare: true,
    smartFeeClearanceGate: false,
    publicAdmissions: false,
    digitalIdCards: false,
    bulkIdCardsExport: false,
    aiCbtQuizzes: false,
    safePickupPass: false,
    ownerExecutiveBrief: false,
    ownerExecutiveBriefExtended: false,
    aiUsageDashboard: false,
    aiUsageExport: false,
    aiTeacherAllowances: false,
    aiTopUps: true,
  },
  pro: {
    reportCardPdfExport: true,
    feePdfExport: true,
    feeInstallmentTracking: true,
    pdfReportExport: true,
    schoolCalendar: true,
    geofencingClockIn: true,
    autoGraduation: true,
    schoolArchiveFull: true,
    schoolArchiveBulkExport: false,
    attendanceAnalyticsExport: true,
    departmentAllocation: true,
    automatedTeacherComments: true,
    reportCardCustomization: true,
    reportCardBulkExport: false,
    autoTimetable: true,
    timetableSubstitutions: false,
    perLevelClockInSchedules: true,
    faceVerificationClockIn: true,
    tempTeacherInviteLinks: true,
    staffCredentialsVault: true,
    teacherOnboardingDocs: true,
    publicCareersPage: true,
    embeddableCareersWidget: false,
    jobBoardListing: true,
    applicantPipeline: true,
    recruitmentRetentionAudit: true,
    parentPaymentApprovals: true,
    webPushNotifications: true,
    parentInviteCodesAutoMatch: true,
    whatsappShare: true,
    smartFeeClearanceGate: true,
    publicAdmissions: true,
    digitalIdCards: true,
    bulkIdCardsExport: false,
    aiCbtQuizzes: true,
    safePickupPass: false,
    ownerExecutiveBrief: true,
    ownerExecutiveBriefExtended: false,
    aiUsageDashboard: true,
    aiUsageExport: false,
    aiTeacherAllowances: true,
    aiTopUps: true,
  },
  max: {
    reportCardPdfExport: true,
    feePdfExport: true,
    feeInstallmentTracking: true,
    pdfReportExport: true,
    schoolCalendar: true,
    geofencingClockIn: true,
    autoGraduation: true,
    schoolArchiveFull: true,
    schoolArchiveBulkExport: true,
    attendanceAnalyticsExport: true,
    departmentAllocation: true,
    automatedTeacherComments: true,
    reportCardCustomization: true,
    reportCardBulkExport: true,
    autoTimetable: true,
    timetableSubstitutions: true,
    perLevelClockInSchedules: true,
    faceVerificationClockIn: true,
    tempTeacherInviteLinks: true,
    staffCredentialsVault: true,
    teacherOnboardingDocs: true,
    publicCareersPage: true,
    embeddableCareersWidget: true,
    jobBoardListing: true,
    applicantPipeline: true,
    recruitmentRetentionAudit: true,
    parentPaymentApprovals: true,
    webPushNotifications: true,
    parentInviteCodesAutoMatch: true,
    whatsappShare: true,
    smartFeeClearanceGate: true,
    publicAdmissions: true,
    digitalIdCards: true,
    bulkIdCardsExport: true,
    aiCbtQuizzes: true,
    safePickupPass: true,
    ownerExecutiveBrief: true,
    ownerExecutiveBriefExtended: true,
    aiUsageDashboard: true,
    aiUsageExport: true,
    aiTeacherAllowances: true,
    aiTopUps: true,
  },
};

function asList(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}

export async function getSchoolSubscription(svc: any, schoolId: string): Promise<any | null> {
  if (!schoolId) return null;
  const rows = asList(await svc.entities.Subscription.filter({ school_id: schoolId }).catch(() => []));
  return rows[0] || null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDateOnlyUtc(value: any): Date | null {
  if (!value) return null;
  const iso = String(value).slice(0, 10);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function addDaysIso(baseIso: any, days: number): string {
  const dt = parseDateOnlyUtc(baseIso) || new Date();
  const next = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() + days));
  return next.toISOString().slice(0, 10);
}

export function computeEffectiveExpiryDate(subscription: any): string | null {
  if (!subscription) return null;
  if (subscription.expiry_date) return String(subscription.expiry_date).slice(0, 10);
  if (subscription.subscription_status === 'trial') {
    const anchor = subscription.start_date || subscription.created_date;
    if (anchor) return addDaysIso(anchor, TRIAL_DURATION_DAYS);
  }
  return null;
}

export function getEffectiveSubStatus(subscription: any, nowDate: Date = new Date()): string {
  if (!subscription) return 'none';
  const raw = String(subscription.subscription_status || 'trial');
  if (raw === 'suspended' || raw === 'expired' || raw === 'pending_payment') return raw;

  const expiryDate = computeEffectiveExpiryDate(subscription);
  const expiryUtc = parseDateOnlyUtc(expiryDate);
  if (!expiryUtc) return raw;

  const todayUtc = new Date(
    Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate())
  );
  const daysRemaining = Math.round((expiryUtc.getTime() - todayUtc.getTime()) / DAY_MS);

  if (raw === 'trial') {
    return daysRemaining < 0 ? 'expired' : 'trial';
  }
  if (raw === 'active') {
    if (daysRemaining >= 0) return 'active';
    const daysPast = Math.abs(daysRemaining);
    return daysPast <= PAID_GRACE_DAYS ? 'grace' : 'expired';
  }
  return raw;
}

export function isSubActive(subscription: any): boolean {
  if (!subscription) return false;
  const effective = getEffectiveSubStatus(subscription);
  return ['trial', 'active', 'grace'].includes(effective);
}

export function resolvePlanId(subscription: any): PlanId {
  const raw = String(subscription?.current_plan || 'basic').toLowerCase();
  if (raw === 'max') return 'max';
  if (raw === 'pro') return 'pro';
  return 'basic';
}

export function requiredPlanForFeature(featureKey: string): PlanId {
  for (const planId of PLAN_ORDER) {
    if (PLAN_FEATURES[planId]?.[featureKey]) return planId;
  }
  return 'pro';
}

export function canSchoolUseFeature(subscription: any, featureKey: string): boolean {
  if (!subscription || !isSubActive(subscription)) return false;
  const planId = resolvePlanId(subscription);
  return Boolean(PLAN_FEATURES[planId]?.[featureKey]);
}

export function getSchoolPlanLimit(subscription: any, limitKey: string): number | null {
  if (!subscription) return 0;
  const planId = resolvePlanId(subscription);
  const val = PLAN_LIMITS[planId]?.[limitKey];
  return val === undefined ? 0 : val;
}

export function isSchoolWithinLimit(subscription: any, limitKey: string, currentCount: number): boolean {
  if (!subscription || !isSubActive(subscription)) return false;
  const limit = getSchoolPlanLimit(subscription, limitKey);
  if (limit === null) return true; // Unlimited
  return currentCount < limit;
}

/**
 * Checks a feature gate on the server.
 * Returns null if allowed, or a 403 Response if blocked.
 */
export async function requireSchoolFeature(
  svc: any,
  schoolId: string,
  featureKey: string,
  humanLabel?: string
): Promise<Response | null> {
  const subscription = await getSchoolSubscription(svc, schoolId);
  if (canSchoolUseFeature(subscription, featureKey)) return null;
  const reqPlan = requiredPlanForFeature(featureKey);
  const planName = reqPlan.charAt(0).toUpperCase() + reqPlan.slice(1);
  return Response.json(
    {
      error: `${humanLabel || 'This feature'} requires the ${planName} plan. Please upgrade your school subscription to unlock it.`,
      code: 'feature_locked',
      feature_key: featureKey,
      required_plan: reqPlan,
      current_plan: subscription ? resolvePlanId(subscription) : null,
    },
    { status: 403 }
  );
}

/**
 * Checks a numeric capacity limit on the server.
 * Returns null if allowed, or a 403 Response if the limit has been reached.
 */
export async function requireSchoolLimit(
  svc: any,
  schoolId: string,
  limitKey: string,
  currentCount: number,
  humanLabel?: string
): Promise<Response | null> {
  const subscription = await getSchoolSubscription(svc, schoolId);
  if (isSchoolWithinLimit(subscription, limitKey, currentCount)) return null;
  const limit = getSchoolPlanLimit(subscription, limitKey);
  const planId = resolvePlanId(subscription);
  const planName = planId.charAt(0).toUpperCase() + planId.slice(1);
  const nextPlan = planId === 'basic' ? 'Pro' : planId === 'pro' ? 'Max' : null;
  return Response.json(
    {
      error: !isSubActive(subscription)
        ? `Your school subscription is not active. Please renew to continue.`
        : `${humanLabel || 'Limit'} reached (${limit} max on ${planName} plan).${nextPlan ? ` Upgrade to ${nextPlan} for more capacity.` : ''}`,
      code: 'limit_reached',
      limit_key: limitKey,
      limit,
      current: currentCount,
      current_plan: planId,
    },
    { status: 403 }
  );
}

const BYTES_PER_GB = 1024 * 1024 * 1024;

/**
 * Checks whether uploading `incomingBytes` would exceed the school's plan storageGB quota.
 * Returns null if within quota, or a 403 Response if storage quota would be exceeded.
 */
export async function requireSchoolStorageQuota(
  svc: any,
  schoolId: string,
  incomingBytes: number
): Promise<Response | null> {
  if (!schoolId || incomingBytes <= 0) return null;
  const [subscription, schools] = await Promise.all([
    getSchoolSubscription(svc, schoolId),
    svc.entities.School.filter({ id: schoolId }).catch(() => []),
  ]);
  const school = asList(schools)[0] || null;
  const usedBytes = Math.max(0, Number(school?.storage_used_bytes) || 0);
  const limitGB = getSchoolPlanLimit(subscription, 'storageGB');
  if (limitGB === null) return null; // Unlimited
  const effectiveGB = limitGB > 0 ? limitGB : 1; // Safe floor for basic
  const limitBytes = effectiveGB * BYTES_PER_GB;

  if (usedBytes + incomingBytes <= limitBytes) return null;

  const planId = resolvePlanId(subscription);
  const planName = planId.charAt(0).toUpperCase() + planId.slice(1);
  const nextPlan = planId === 'basic' ? 'Pro' : planId === 'pro' ? 'Max' : null;
  const usedMB = Math.round(usedBytes / (1024 * 1024));
  return Response.json(
    {
      error: `School file storage limit reached (${usedMB} MB used of ${effectiveGB} GB on ${planName} plan).${nextPlan ? ` Upgrade to ${nextPlan} for more storage.` : ''}`,
      code: 'limit_reached',
      limit_key: 'storageGB',
      limit_gb: effectiveGB,
      used_bytes: usedBytes,
      current_plan: planId,
    },
    { status: 403 }
  );
}

/**
 * Best-effort update to School.storage_used_bytes after an R2 upload (+bytes) or delete (-bytes).
 */
export async function recordSchoolStorageDelta(
  svc: any,
  schoolId: string,
  deltaBytes: number
): Promise<void> {
  if (!schoolId || !Number.isFinite(deltaBytes) || deltaBytes === 0) return;
  try {
    const schools = asList(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
    const school = schools[0];
    if (!school?.id) return;
    const prev = Math.max(0, Number(school.storage_used_bytes) || 0);
    const next = Math.max(0, Math.round(prev + deltaBytes));
    await svc.entities.School.update(school.id, { storage_used_bytes: next });
  } catch {
    // Non-fatal: never block a completed upload if metering update fails
  }
}
