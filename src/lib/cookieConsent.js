const STORAGE_KEY = "sqoolpilot_cookie_consent";
export const OPEN_COOKIE_SETTINGS_EVENT = "sqoolpilot:open-cookie-settings";

export function readCookieChoice() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.accepted === "boolean" ? parsed : null;
  } catch {
    return null;
  }
}

export function applyConsent(accepted) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  const gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  const state = accepted ? "granted" : "denied";
  gtag("consent", "update", {
    analytics_storage: state,
    ad_storage: state,
    ad_user_data: state,
    ad_personalization: state,
  });
}

export function saveCookieChoice(accepted) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ accepted, saved_at: new Date().toISOString() })
    );
  } catch {
    /* storage unavailable — nothing to persist */
  }
  applyConsent(accepted);
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT));
}