/**
 * Sqool Pilot — Shared referral reward logic.
 * Used by manageReferral, manageSubscription, approveSubscription, and subscriptionPayments
 * to convert referrals and apply free-month rewards automatically.
 */

function unwrap(result) {
  if (Array.isArray(result)) return result;
  return result?.items || [];
}

function normEmail(value) {
  return (value || '').trim().toLowerCase();
}

/**
 * True when two schools are controlled by the same owner — the same user account
 * or the same admin email. Such a pair can never earn a referral reward.
 */
export function schoolsShareOwner(referrer, referred, user) {
  if (!referrer || !referred) return false;
  const referrerIds = [referrer.created_by_id, referrer.admin_user_id].filter(Boolean);
  const referredIds = [referred.created_by_id, referred.admin_user_id].filter(Boolean);
  if (referrerIds.some((id) => referredIds.includes(id))) return true;

  const emails = [referrer.admin_email, user?.email].map(normEmail).filter(Boolean);
  const referredEmails = [referred.admin_email].map(normEmail).filter(Boolean);
  return emails.some((email) => referredEmails.includes(email));
}

/**
 * When a school gets its first active subscription, check if it was referred.
 * If so, mark the referral as successful and automatically apply the reward
 * (add 1 free month to the referrer's subscription).
 */
export async function checkReferralConversion(base44, schoolId) {
  try {
    const referrals = unwrap(
      await base44.asServiceRole.entities.Referral.filter({ referred_school_id: schoolId })
    );
    for (const ref of referrals) {
      if (ref.status === "pending") {
        // Guard against forged referrals: a referrer and a referred school
        // controlled by the same owner never earn a free month.
        const schools = unwrap(
          await base44.asServiceRole.entities.School.filter({
            id: { $in: [ref.referrer_school_id, schoolId] },
          })
        );
        const referrerSchool = schools.find((s) => s.id === ref.referrer_school_id);
        const referredSchool = schools.find((s) => s.id === schoolId);
        if (!referrerSchool || !referredSchool || schoolsShareOwner(referrerSchool, referredSchool)) {
          await base44.asServiceRole.entities.Referral.update(ref.id, {
            status: "rejected",
            reward_status: "rejected",
            notes: "Rejected automatically: referring and referred schools are not independent.",
          });
          continue;
        }

        await base44.asServiceRole.entities.Referral.update(ref.id, {
          status: "successful",
          date_converted: new Date().toISOString().split("T")[0],
          reward_status: "pending",
        });
        // Auto-apply the free-month reward
        await applyReferralReward(base44, ref.id, "system");
      }
    }
  } catch (e) {
    console.error("Referral conversion check failed:", e.message);
  }
}

/**
 * Apply a referral reward: add 1 free month to the referrer's subscription.
 * If the referrer has an active subscription, the month is added immediately
 * and the reward is marked 'applied'. Otherwise, the reward is marked 'approved'
 * for later application via manageReferral's apply_reward action.
 */
export async function applyReferralReward(base44, referralId, approverEmail, notes) {
  try {
    const referral = unwrap(
      await base44.asServiceRole.entities.Referral.filter({ id: referralId })
    )[0];
    if (!referral) return { error: "Referral not found" };
    if (referral.reward_status === "applied") return { error: "Reward already applied" };

    const referrerSub = unwrap(
      await base44.asServiceRole.entities.Subscription.filter({ school_id: referral.referrer_school_id })
    )[0];

    let appliedDate = null;
    let rewardStatus = "approved";

    if (referrerSub && referrerSub.subscription_status === "active" && referrerSub.expiry_date) {
      const expiry = new Date(referrerSub.expiry_date);
      const today = new Date();
      const base = expiry > today ? expiry : today;
      base.setMonth(base.getMonth() + 1);
      await base44.asServiceRole.entities.Subscription.update(referrerSub.id, {
        expiry_date: base.toISOString().split("T")[0],
      });
      appliedDate = new Date().toISOString().split("T")[0];
      rewardStatus = "applied";
    }

    const updateData = {
      reward_status: rewardStatus,
      reward_approved_by: approverEmail,
      reward_approved_at: new Date().toISOString(),
      reward_applied_date: appliedDate,
      free_months_earned: 1,
    };
    if (notes !== undefined) updateData.notes = notes;

    await base44.asServiceRole.entities.Referral.update(referralId, updateData);
    return { success: true, reward_status: rewardStatus };
  } catch (e) {
    console.error("Referral reward application failed:", e.message);
    return { error: e.message };
  }
}