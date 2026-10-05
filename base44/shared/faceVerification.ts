// Shared face-verification helpers used by verifyTeacherFace and submitTeacherPhoto.
// Now uses embedding comparison (cosine similarity) instead of Gemini InvokeLLM.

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

// Conservative cosine similarity threshold (0–1 scale).
const MATCH_THRESHOLD = 0.5;

// Returns cosine similarity between two equal-length numeric arrays (-1 to 1).
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return dot / denom;
}

// Compares two embeddings and returns { matched, similarity }.
// No AI API call — pure math on two float arrays.
export function compareEmbeddings(reference: number[], candidate: number[], threshold: number = MATCH_THRESHOLD) {
  const sim = cosineSimilarity(reference, candidate);
  return { matched: sim >= threshold, similarity: Math.round(sim * 100) };
}