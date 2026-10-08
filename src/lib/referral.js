/**
 * Sqool Pilot — Referral utilities
 * Referral code generation, link building, and WhatsApp share helpers.
 */

const WHATSAPP_NUMBER = "2349120363518";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Generate a unique referral code like SQP-7K4M2 */
export function generateReferralCode() {
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `SQP-${code}`;
}

/** Build the referral link for a school's code, using the app origin */
export function buildReferralLink(code) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.base44.app";
  return `${origin}/signup?ref=${code}`;
}

/** Build a WhatsApp subscription request URL for a plan */
export function buildSubscriptionWhatsAppUrl(planName, schoolName, schoolUsername) {
  let message = `Hello Sqool Pilot 👋\nI want to subscribe to the ${planName} Plan.\n`;
  if (schoolName || schoolUsername) {
    message += "\n";
    if (schoolName) message += `School: ${schoolName}\n`;
    if (schoolUsername) message += `School username: ${schoolUsername}\n`;
  }
  message += "\nPlease send me the payment details.";
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/** Build a WhatsApp referral share URL */
export function buildReferralWhatsAppUrl(referralLink, schoolName) {
  const school = schoolName ? schoolName : "my school";
  const message = `Hi! 👋\n\nI'm using Sqool Pilot to manage ${school} and I think you'll love it too. It handles attendance, grades, fees, and parent communication all in one place.\n\nSign up using my referral link: ${referralLink}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** Read and clear the stored referral code from localStorage / URL */
export function captureReferralCode() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get("ref");
  if (fromUrl) {
    localStorage.setItem("sqool-referral-code", fromUrl);
    return fromUrl;
  }
  return localStorage.getItem("sqool-referral-code") || null;
}

/** Get the stored referral code without clearing it */
export function getStoredReferralCode() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("sqool-referral-code") || null;
}

/** Clear the stored referral code after it has been used */
export function clearStoredReferralCode() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("sqool-referral-code");
}

/**
 * Attribute a referral after a new school is created.
 * Reads the stored referral code, validates it, and creates a Referral record.
 * Prevents self-referrals, duplicate referrers, and rewards for existing schools.
 */
export async function attributeReferral(base44, newSchoolId, newSchoolName) {
  const refCode = getStoredReferralCode();
  if (!refCode) return;

  try {
    // Look up the referrer school by referral code
    const referrerRes = await base44.entities.School.filter({ referral_code: refCode });
    const referrer = referrerRes?.items?.[0] || referrerRes?.[0];
    if (!referrer) {
      clearStoredReferralCode();
      return;
    }

    // Prevent self-referral
    if (referrer.id === newSchoolId) {
      clearStoredReferralCode();
      return;
    }

    // Prevent multiple referrers for the same school
    const existingRes = await base44.entities.Referral.filter({ referred_school_id: newSchoolId });
    const existing = existingRes?.items || existingRes || [];
    if (existing.length > 0) {
      clearStoredReferralCode();
      return;
    }

    // Create the pending referral record
    await base44.entities.Referral.create({
      referrer_school_id: referrer.id,
      referrer_school_name: referrer.name,
      referred_school_id: newSchoolId,
      referred_school_name: newSchoolName,
      referral_code: refCode,
      status: "pending",
      date_referred: new Date().toISOString().split("T")[0],
      reward_status: "none",
      free_months_earned: 0,
    });
  } catch (err) {
    console.error("Referral attribution failed:", err);
    // Don't clear the code on error — allow retry on resume
    return;
  }

  clearStoredReferralCode();
}