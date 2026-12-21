// Only these document references may ever be opened by a staff member:
//   - an `r2/...` key, resolved to a short-lived presigned URL by the server
//   - an absolute https:// URL
// Anything else (javascript:, data:, blob:, http:, protocol-relative) is refused,
// so a stored document reference cannot run script or phish in the admin's session.
export function isSafeFileUrl(value) {
  const url = String(value || "").trim();
  if (!url) return false;
  if (url.startsWith("r2/") && !url.includes("..")) return true;
  return /^https:\/\/[^\s]+$/i.test(url);
}