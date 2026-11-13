// Shared image helpers used by the teacher photo functions.
//
// There is deliberately no server-side embedding comparison here: a descriptor
// sent by a browser can always be chosen by its sender, so comparing two
// client-supplied vectors proves nothing. The stored descriptor is derived from
// an admin-approved reference photo (see reviewTeacherPhoto) and clock-in
// matching stays on the device.

// Validates an image URL to prevent SSRF: must be https, host on a trusted
// storage domain, and not resolve to private/internal or metadata addresses.
export function validateImageUrl(url: string): void {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Invalid image URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Image URL must use https');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === '169.254.169.254' || host === 'metadata.google.internal' ||
      host === '127.0.0.1' || host === 'localhost' || host === '0.0.0.0') {
    throw new Error('Blocked image URL host');
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)) {
    throw new Error('Blocked image URL host');
  }
  const trusted = host === 'media.base44.com' ||
                   host.endsWith('.base44.com') ||
                   host === 'base44.app' ||
                   host.endsWith('.base44.app');
  if (!trusted) {
    throw new Error('Image URL host not allowed');
  }
}