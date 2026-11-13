// Guards any post-login destination that arrives from the URL.
// Only an in-app absolute path is ever allowed through: scheme-prefixed
// values (javascript:, data:, https://), protocol-relative URLs ("//host")
// and backslash variants all fall back to the given route.
export function sanitizeReturnTo(value, fallback = "/") {
  if (typeof value !== "string") return fallback;
  const candidate = value.trim();
  if (!candidate) return fallback;
  if (candidate[0] !== "/" || candidate[1] === "/" || candidate.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(candidate)) return fallback;

  try {
    const resolved = new URL(candidate, window.location.origin);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return fallback;
    if (resolved.origin !== window.location.origin) return fallback;
    return resolved.pathname + resolved.search + resolved.hash;
  } catch {
    return fallback;
  }
}