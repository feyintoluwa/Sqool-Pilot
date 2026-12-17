import { readCookieChoice } from "@/lib/cookieConsent";

// Authentication lives on the app subdomain. The marketing domain keeps the
// landing and information pages, and hands Log in / Create an account over to
// app.sqoolpilot.com.
const APP_ORIGIN = "https://app.sqoolpilot.com";

const MARKETING_HOSTS = [
  "sqoolpilot.com",
  "www.sqoolpilot.com",
  "sqoolpilot.com.ng",
  "www.sqoolpilot.com.ng",
];

/** True only on the public marketing domains. Preview and base44 URLs stay local. */
export function isMarketingHost() {
  if (typeof window === "undefined") return false;
  return MARKETING_HOSTS.includes(window.location.hostname);
}

/** App route URL — absolute on the marketing domain, a normal path everywhere else. */
export function appAuthUrl(path) {
  if (!isMarketingHost()) return path;
  const base = `${APP_ORIGIN}${path}`;
  const choice = readCookieChoice();
  if (!choice) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}cc=${choice.accepted ? "1" : "0"}`;
}

/** Spread into a button/link: react-router `to` in-app, plain `href` across domains. */
export function authLinkProps(path) {
  const url = appAuthUrl(path);
  return url.startsWith("/") ? { to: url } : { href: url };
}