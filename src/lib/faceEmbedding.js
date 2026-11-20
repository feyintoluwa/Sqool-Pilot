// Embedding comparison utility for browser-side face matching.
// Mirrors the logic in base44/shared/faceVerification.ts (which runs in Deno).

// Descriptors are compared by Euclidean distance, the metric the face model is
// built for: the same person lands below ~0.6, different people above it.
// Cosine similarity must not be used — these descriptors share a large common
// component, so different people still score 0.83–0.98 cosine.
export const MATCH_DISTANCE = 0.6;

export function euclideanDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

// Compares two embeddings and returns { matched, distance }.
export function compareEmbeddings(reference, candidate, threshold = MATCH_DISTANCE) {
  const distance = euclideanDistance(reference, candidate);
  return { matched: distance <= threshold, distance: Math.round(distance * 1000) / 1000 };
}