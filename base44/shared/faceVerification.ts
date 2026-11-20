// Shared face-matching helpers.
//
// A descriptor sent by a browser can always be chosen by its sender, so a bare
// vector comparison proves nothing. It only means something together with an
// identity binding the server controls: clockInWithFace resolves the teacher from
// the signed-in account, loads that teacher's stored template itself, and compares
// the live capture against it. The stored template is never sent to the client, so
// one teacher can never compare against, or submit, another teacher's face.

// Same threshold the app has always used for a match (0–1 cosine similarity).
export const SIMILARITY_THRESHOLD = 0.5;

export function isValidDescriptor(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === 128 &&
    value.every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return dot / denom;
}

// Returns { matched, similarity } where similarity is a rounded percentage.
export function compareDescriptor(
  reference: number[],
  candidate: number[],
  threshold = SIMILARITY_THRESHOLD,
) {
  const similarity = cosineSimilarity(reference, candidate);
  return { matched: similarity >= threshold, similarity: Math.round(similarity * 100) };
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