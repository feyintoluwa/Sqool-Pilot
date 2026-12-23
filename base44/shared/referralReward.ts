/**
 * Sqool Pilot — Shared referral reward & anti-fraud logic.
 * Used by manageReferral, manageSubscription, approveSubscription, attributeReferral,
 * and subscriptionPayments to convert referrals, detect fraud signals, notify
 * referrer admins, and apply proportional free-day rewards automatically.
 */
import { notifySchoolAdmins } from "./webPush.ts";

export const PLAN_MONTHLY_PRICES: Record<string, number> = {
  basic: 8000,
  pro: 20000,
  max: 45000,
};

const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "protonmail.com",
  "proton.me",
  "aol.com",
]);

const ATTRIBUTION_EXPIRY_DAYS = 90;
const ANNUAL_REWARD_CAP_DAYS = 360;

function unwrap(result: any): any[] {
  if (Array.isArray(result)) return result;
  return result?.items || [];
}

export function normEmail(value: any): string {
  return String(value || "").trim().toLowerCase();
}

export function normPhone(phone: any): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 7) return "";
  return digits.slice(-10);
}

export function customEmailDomain(email: any): string {
  const cleaned = normEmail(email);
  const at = cleaned.indexOf("@");
  if (at === -1) return "";
  const domain = cleaned.slice(at + 1).trim();
  if (!domain || PUBLIC_EMAIL_DOMAINS.has(domain)) return "";
  return domain;
}

/**
 * Compute proportional free subscription days for a referral.
 * - Same or higher referred plan -> full 30 days.
 * - Lower referred plan -> proportional days: round(30 * referredPrice / referrerPrice).
 */
export function computeRewardDays(referredPlan?: string, referrerPlan?: string): number {
  const refKey = String(referredPlan || "").trim().toLowerCase();
  const rfrKey = String(referrerPlan || "").trim().toLowerCase();
  const referredPrice = PLAN_MONTHLY_PRICES[refKey];
  const referrerPrice = PLAN_MONTHLY_PRICES[rfrKey];
  if (!referredPrice || !referrerPrice || referredPrice >= referrerPrice) {
    return 30;
  }
  return Math.max(1, Math.min(30, Math.round((30 * referredPrice) / referrerPrice)));
}

/**
 * Add days safely in UTC without month-end rollover drift (e.g. Jan 31 + 30d).
 */
export function addDaysIso(baseDateStr: any, days: number): string {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let base = todayUtc;
  if (typeof baseDateStr === "string" && /^\d{4}-\d{2}-\d{2}/.test(baseDateStr)) {
    const [y, m, d] = baseDateStr.slice(0, 10).split("-").map(Number);
    if (y && m && d) {
      const candidate = new Date(Date.UTC(y, m - 1, d));
      if (candidate > todayUtc) base = candidate;
    }
  }
  const result = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + Math.max(0, Math.round(days)))
  );
  return result.toISOString().slice(0, 10);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const a = Date.parse(String(earlierIso || "").slice(0, 10));
  const b = Date.parse(String(laterIso || "").slice(0, 10));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((b - a) / 86400000);
}

/**
 * True when two schools are controlled by the same owner — the same user account
 * or the same admin email. Such a pair can never earn a referral reward.
 */
export function schoolsShareOwner(referrer: any, referred: any, user?: any): boolean {
  if (!referrer || !referred) return false;
  const referrerIds = [referrer.created_by_id, referrer.admin_user_id].filter(Boolean);
  const referredIds = [referred.created_by_id, referred.admin_user_id].filter(Boolean);
  if (referrerIds.some((id) => referredIds.includes(id))) return true;

  const emails = [referrer.admin_email, user?.email].map(normEmail).filter(Boolean);
  const referredEmails = [referred.admin_email].map(normEmail).filter(Boolean);
  return emails.some((email) => referredEmails.includes(email));
}

async function detectFraudSignals(
  base44: any,
  referrerSchool: any,
  referredSchool: any,
  paymentContext: { cardSignature?: string; customerEmail?: string } = {}
): Promise<{ hardRejectReason: string | null; flags: string[] }> {
  const flags: string[] = [];
  if (schoolsShareOwner(referrerSchool, referredSchool)) {
    return { hardRejectReason: "same_owner", flags: ["same_owner"] };
  }

  const svc = base44.asServiceRole;

  // Mutual / circular referral check (A refers B and B refers A)
  const reverseRefs = unwrap(
    await svc.entities.Referral.filter({
      referrer_school_id: referredSchool.id,
      referred_school_id: referrerSchool.id,
    }).catch(() => [])
  );
  if (reverseRefs.some((r: any) => r.status !== "rejected")) {
    flags.push("mutual_referral");
    return { hardRejectReason: "mutual_referral", flags };
  }

  // Same normalized admin phone
  const refPhone = normPhone(referrerSchool.admin_phone);
  const newPhone = normPhone(referredSchool.admin_phone);
  if (refPhone && newPhone && refPhone === newPhone) {
    flags.push("same_phone");
  }

  // Same custom school email domain (ignores Gmail/Yahoo/Outlook etc.)
  const refDomain = customEmailDomain(referrerSchool.admin_email);
  const newDomain = customEmailDomain(referredSchool.admin_email);
  if (refDomain && newDomain && refDomain === newDomain) {
    flags.push("same_custom_domain");
  }

  // Same Paystack card signature or payer email
  const cardSig = String(paymentContext.cardSignature || "").trim();
  const payerEmail = normEmail(paymentContext.customerEmail);
  if (cardSig || payerEmail) {
    const referrerPayments = unwrap(
      await svc.entities.SubscriptionPayment.filter({
        school_id: referrerSchool.id,
        status: "paid",
      }).catch(() => [])
    );
    const sameCardOrPayer = referrerPayments.some(
      (p: any) =>
        (cardSig && p.card_signature && String(p.card_signature).trim() === cardSig) ||
        (payerEmail && normEmail(p.customer_email) === payerEmail)
    );
    if (sameCardOrPayer) {
      flags.push("same_payment_card");
    }
  }

  // Rolling 365-day cap (max 360 free days earned per year)
  const referrerRefs = unwrap(
    await svc.entities.Referral.filter({
      referrer_school_id: referrerSchool.id,
    }).catch(() => [])
  );
  const today = todayIso();
  const earnedLastYear = referrerRefs.reduce((sum: number, r: any) => {
    if (r.reward_status !== "applied") return sum;
    if (!r.reward_applied_date) return sum;
    if (daysBetweenIso(r.reward_applied_date, today) > 365) return sum;
    const days =
      Number(r.reward_days_earned) > 0
        ? Number(r.reward_days_earned)
        : Number(r.free_months_earned) > 0
          ? Math.round(Number(r.free_months_earned) * 30)
          : 0;
    return sum + days;
  }, 0);
  if (earnedLastYear >= ANNUAL_REWARD_CAP_DAYS) {
    flags.push("annual_cap_reached");
  }

  return { hardRejectReason: null, flags };
}

/**
 * When a school activates a paid subscription, check if it was referred.
 * Runs 90-day attribution expiry and anti-fraud checks; holds flagged referrals
 * for Platform Admin review and auto-applies clean proportional free-day rewards.
 */
export async function checkReferralConversion(
  base44: any,
  schoolId: string,
  options: { referredPlan?: string; cardSignature?: string; customerEmail?: string } = {}
) {
  try {
    const svc = base44.asServiceRole;
    const referrals = unwrap(
      await svc.entities.Referral.filter({ referred_school_id: schoolId })
    );
    const today = todayIso();

    for (const ref of referrals) {
      if (ref.status !== "pending") continue;

      // 90-day attribution expiry
      if (ref.date_referred && daysBetweenIso(ref.date_referred, today) > ATTRIBUTION_EXPIRY_DAYS) {
        await svc.entities.Referral.update(ref.id, {
          status: "rejected",
          reward_status: "rejected",
          notes: `Expired: referred school did not subscribe within ${ATTRIBUTION_EXPIRY_DAYS} days.`,
        });
        continue;
      }

      const [schoolsRaw, referredSubsRaw, referrerSubsRaw] = await Promise.all([
        svc.entities.School.filter({
          id: { $in: [ref.referrer_school_id, schoolId] },
        }).catch(() => []),
        svc.entities.Subscription.filter({ school_id: schoolId }).catch(() => []),
        svc.entities.Subscription.filter({ school_id: ref.referrer_school_id }).catch(() => []),
      ]);

      const schools = unwrap(schoolsRaw);
      const referrerSchool = schools.find((s: any) => s.id === ref.referrer_school_id);
      const referredSchool = schools.find((s: any) => s.id === schoolId);
      if (!referrerSchool || !referredSchool) {
        await svc.entities.Referral.update(ref.id, {
          status: "rejected",
          reward_status: "rejected",
          notes: "Rejected automatically: referring or referred school record not found.",
        });
        continue;
      }

      const { hardRejectReason, flags } = await detectFraudSignals(
        base44,
        referrerSchool,
        referredSchool,
        {
          cardSignature: options.cardSignature,
          customerEmail: options.customerEmail,
        }
      );

      if (hardRejectReason) {
        await svc.entities.Referral.update(ref.id, {
          status: "rejected",
          reward_status: "rejected",
          fraud_flags: flags,
          notes:
            hardRejectReason === "mutual_referral"
              ? "Rejected automatically: mutual referral between these two schools."
              : "Rejected automatically: referring and referred schools are not independent.",
        });
        continue;
      }

      const referredSub = unwrap(referredSubsRaw)[0];
      const referrerSub = unwrap(referrerSubsRaw)[0];
      const referredPlan = String(options.referredPlan || referredSub?.current_plan || "basic").toLowerCase();
      const referrerPlan = String(referrerSub?.current_plan || "basic").toLowerCase();
      const rewardDays = computeRewardDays(referredPlan, referrerPlan);
      const freeMonths = Math.round((rewardDays / 30) * 100) / 100;

      if (flags.length > 0) {
        await svc.entities.Referral.update(ref.id, {
          status: "successful",
          date_converted: today,
          reward_status: "pending",
          referred_plan: referredPlan,
          referrer_plan: referrerPlan,
          reward_days_earned: rewardDays,
          free_months_earned: freeMonths,
          fraud_flags: flags,
          notes: `Held for platform admin review: ${flags.join(", ")}`,
        });
        continue;
      }

      await svc.entities.Referral.update(ref.id, {
        status: "successful",
        date_converted: today,
        reward_status: "pending",
        referred_plan: referredPlan,
        referrer_plan: referrerPlan,
        reward_days_earned: rewardDays,
        free_months_earned: freeMonths,
        fraud_flags: [],
      });

      // Auto-apply clean reward immediately (or bank as 'approved' if referrer is on trial/expired)
      await applyReferralReward(base44, ref.id, "system", undefined, { referredPlan });
    }
  } catch (e: any) {
    console.error("Referral conversion check failed:", e?.message || e);
  }
}

/**
 * Apply a referral reward using proportional free days (30 for same/higher tier,
 * proportional for lower tier) and UTC-safe date addition.
 * If the referrer's subscription is active, days are added immediately ('applied').
 * Otherwise, the reward is banked as 'approved' and auto-applied when they subscribe.
 */
export async function applyReferralReward(
  base44: any,
  referralId: string,
  approverEmail: string,
  notes?: string,
  options: { referredPlan?: string } = {}
) {
  try {
    const svc = base44.asServiceRole;
    const referral = unwrap(await svc.entities.Referral.filter({ id: referralId }))[0];
    if (!referral) return { error: "Referral not found" };
    if (referral.reward_status === "applied") return { error: "Reward already applied" };

    const referrerSub = unwrap(
      await svc.entities.Subscription.filter({ school_id: referral.referrer_school_id })
    )[0];

    const referredPlan = String(options.referredPlan || referral.referred_plan || "").toLowerCase();
    const referrerPlan = String(referrerSub?.current_plan || referral.referrer_plan || "").toLowerCase();
    const rewardDays =
      Number(referral.reward_days_earned) > 0
        ? Math.round(Number(referral.reward_days_earned))
        : computeRewardDays(referredPlan, referrerPlan);
    const freeMonths = Math.round((rewardDays / 30) * 100) / 100;

    let appliedDate: string | null = null;
    let newExpiry: string | null = null;
    let rewardStatus = "approved";

    if (referrerSub && referrerSub.subscription_status === "active" && referrerSub.expiry_date) {
      newExpiry = addDaysIso(referrerSub.expiry_date, rewardDays);
      await svc.entities.Subscription.update(referrerSub.id, {
        expiry_date: newExpiry,
      });
      appliedDate = todayIso();
      rewardStatus = "applied";
    }

    const updateData: Record<string, any> = {
      reward_status: rewardStatus,
      reward_approved_by: approverEmail,
      reward_approved_at: new Date().toISOString(),
      reward_applied_date: appliedDate,
      reward_days_earned: rewardDays,
      free_months_earned: freeMonths,
      referrer_plan: referrerPlan || referral.referrer_plan || "",
    };
    if (notes !== undefined) updateData.notes = notes;

    await svc.entities.Referral.update(referralId, updateData);

    // Best-effort referrer admin notification + push alert
    try {
      const refName = referral.referred_school_name || "A referred school";
      const dayLabel = rewardDays === 1 ? "1 free day" : `${rewardDays} free days`;
      await notifySchoolAdmins(svc, {
        schoolId: referral.referrer_school_id,
        type: "general",
        title: rewardStatus === "applied" ? "Referral reward applied!" : "Referral reward banked!",
        message:
          rewardStatus === "applied"
            ? `${refName} subscribed! +${dayLabel} added to your subscription (new expiry: ${newExpiry}).`
            : `${refName} subscribed! +${dayLabel} banked and will auto-apply as soon as you activate a paid plan.`,
        link: "/admin/refer-school",
        refId: referralId,
        tag: `referral-reward-${referralId}`,
      });
    } catch {
      // Never fail reward application if notifications fail
    }

    // Best-effort AuditLog entry
    await svc.entities.AuditLog.create({
      school_id: referral.referrer_school_id,
      actor_id: approverEmail || "system",
      actor_name: approverEmail === "system" ? "Sqool Pilot System" : approverEmail,
      actor_email: approverEmail || "system",
      action: rewardStatus === "applied" ? "REFERRAL_REWARD_APPLIED" : "REFERRAL_REWARD_BANKED",
      target_type: "Referral",
      target_id: referralId,
      target_name: referral.referred_school_name || referral.referral_code || "",
      details: JSON.stringify({
        reward_days_earned: rewardDays,
        referred_plan: referredPlan || null,
        referrer_plan: referrerPlan || null,
        new_expiry: newExpiry,
      }),
    }).catch(() => null);

    return { success: true, reward_status: rewardStatus, reward_days_earned: rewardDays, new_expiry: newExpiry };
  } catch (e: any) {
    console.error("Referral reward application failed:", e?.message || e);
    return { error: e?.message || "Failed to apply referral reward" };
  }
}

/**
 * Automatically apply any banked ('approved') referral rewards as soon as the
 * referring school activates or renews a paid subscription.
 */
export async function applyBankedRewardsForSchool(base44: any, schoolId: string) {
  try {
    if (!schoolId) return;
    const banked = unwrap(
      await base44.asServiceRole.entities.Referral.filter({
        referrer_school_id: schoolId,
        reward_status: "approved",
      }).catch(() => [])
    );
    for (const ref of banked) {
      await applyReferralReward(base44, ref.id, "system");
    }
  } catch (e: any) {
    console.error("Banked referral reward application failed:", e?.message || e);
  }
}
