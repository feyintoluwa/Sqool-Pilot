// Shared face-verification helpers used by verifyTeacherFace and submitTeacherPhoto.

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

const MATCH_THRESHOLD = 70;

const RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    is_same_person: { type: 'boolean' },
    confidence: { type: 'number' },
    reason: { type: 'string' },
  },
  required: ['is_same_person', 'confidence'],
};

// Compares two face photos via the vision LLM and returns { matched, similarity }.
export async function verifyFaceMatch(base44, referenceUrl: string, selfieUrl: string) {
  const prompt = [
    'You are a face-matching assistant for a school staff attendance system.',
    'You are given two photos of people.',
    'The FIRST image is the stored reference photo of a teacher.',
    'The SECOND image is a live selfie just captured.',
    'Decide whether the two photos show the SAME person.',
    'Return a confidence score from 0 to 100 indicating how certain you are.',
    'Consider facial structure, features, and overall likeness.',
    'Be lenient about lighting, angle, and minor expression differences — these are selfies taken on a phone.',
    'Respond strictly in the requested JSON shape.',
  ].join(' ');

  const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt,
    file_urls: [referenceUrl, selfieUrl],
    response_json_schema: RESPONSE_JSON_SCHEMA,
  });

  const verdict = typeof result === 'string' ? JSON.parse(result) : result;

  if (!verdict || typeof verdict.is_same_person !== 'boolean' || typeof verdict.confidence !== 'number') {
    throw new Error('Could not verify face from the photos');
  }

  const matched = verdict.is_same_person === true && verdict.confidence >= MATCH_THRESHOLD;
  const similarity = Math.round(verdict.confidence);

  return { matched, similarity };
}