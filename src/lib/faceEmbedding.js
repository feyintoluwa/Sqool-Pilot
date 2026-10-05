// Embedding comparison utilities for browser-side face matching.
// Mirrors the logic in base44/shared/faceVerification.ts (which runs in Deno).

// Conservative cosine similarity threshold (0–1 scale).
// 0.50 is the standard FaceNet threshold; we use 0.50 to reject uncertain matches.
export const SIMILARITY_THRESHOLD = 0.5;

// Returns cosine similarity between two equal-length numeric arrays (-1 to 1).
export function cosineSimilarity(a, b) {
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
export function compareEmbeddings(reference, candidate, threshold = SIMILARITY_THRESHOLD) {
  const similarity = cosineSimilarity(reference, candidate);
  return { matched: similarity >= threshold, similarity: Math.round(similarity * 100) };
}