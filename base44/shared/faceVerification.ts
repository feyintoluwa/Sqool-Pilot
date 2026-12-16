// Shared face-matching helpers.
//
// A descriptor computed in a browser is only ever a supporting signal: on its own it
// can be replayed by whoever holds it. clockInWithFace therefore requires three
// things the caller cannot manufacture alone — the teacher is resolved from the
// signed-in account, the request must carry a single-use challenge this server issued
// for that teacher moments earlier, and the captured frame itself is uploaded and
// compared on the server against the photo the school approved. The stored template
// is never sent to the client, so one teacher can never compare against, or submit,
// another teacher's face.

// These 128-value descriptors are compared by Euclidean distance, the metric the
// model is built for: the same person lands below ~0.6, different people above it.
// Cosine similarity must not be used here — the descriptors carry a large shared
// component, so two different teachers still score 0.83–0.98 cosine, and any
// cosine threshold accepts every face. (Measured on this app's own templates.)
export const MATCH_DISTANCE = 0.6;

export function isValidDescriptor(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === 128 &&
    value.every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

// Returns { matched, distance }. Closer is more similar; below the threshold is a match.
export function compareDescriptor(
  reference: number[],
  candidate: number[],
  threshold = MATCH_DISTANCE,
) {
  const distance = euclideanDistance(reference, candidate);
  return { matched: distance <= threshold, distance: Math.round(distance * 1000) / 1000 };
}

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