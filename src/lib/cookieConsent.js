const STORAGE_KEY = "sqoolpilot_cookie_consent";
const COOKIE_NAME = "sqoolpilot_cookie_consent";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
export const OPEN_COOKIE_SETTINGS_EVENT = "sqoolpilot:open-cookie-settings";

function getSharedCookieDomain() {
  if (typeof window === "undefined") return "";
  const host = (window.location.hostname || "").toLowerCase();
  if (host === "sqoolpilot.com" || host.endsWith(".sqoolpilot.com")) {
    return ".sqoolpilot.com";
  }
  if (host === "sqoolpilot.com.ng" || host.endsWith(".sqoolpilot.com.ng")) {
    return ".sqoolpilot.com.ng";
  }
  return "";
}

function readBrowserCookie() {
  if (typeof document === "undefined") return null;
  try {
    const parts = String(document.cookie || "").split(";");
    for (const part of parts) {
      const [rawKey, ...rest] = part.trim().split("=");
      if (rawKey === COOKIE_NAME) {
        const val = decodeURIComponent(rest.join("="));
        if (val === "1" || val === "true") return { accepted: true };
        if (val === "0" || val === "false") return { accepted: false };
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

function writeBrowserCookie(accepted) {
  if (typeof document === "undefined") return;
  try {
    const val = accepted ? "1" : "0";
    const domain = getSharedCookieDomain();
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    const domainAttr = domain ? `; Domain=${domain}` : "";
    document.cookie = `${COOKIE_NAME}=${val}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${domainAttr}${secure}`;
  } catch {
    /* ignore */
  }
}

function consumeQueryConsentParam() {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(window.location.href);
    const cc = url.searchParams.get("cc");
    if (cc !== "1" && cc !== "0") return null;
    const accepted = cc === "1";
    url.searchParams.delete("cc");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    saveCookieChoice(accepted);
    return { accepted };
  } catch {
    return null;
  }
}

export function readCookieChoice() {
  const fromQuery = consumeQueryConsentParam();
  if (fromQuery) return fromQuery;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.accepted === "boolean") {
        // Ensure shared subdomain cookie is also set for existing users
        if (!readBrowserCookie()) writeBrowserCookie(parsed.accepted);
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }

  const fromCookie = readBrowserCookie();
  if (fromCookie) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ accepted: fromCookie.accepted, saved_at: new Date().toISOString() })
      );
    } catch {
      /* ignore */
    }
    return fromCookie;
  }

  return null;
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
  writeBrowserCookie(accepted);
  applyConsent(accepted);
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT));
}