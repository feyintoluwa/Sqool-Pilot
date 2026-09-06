import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Compares a live selfie with the teacher's reference photo using a vision-capable
// LLM (InvokeLLM, automatic model) instead of AWS Rekognition. Both image URLs are
// passed to the LLM; the verdict is thresholded server-side.

// Validates an image URL to prevent SSRF: must be https, host on a trusted
// storage domain, and not resolve to private/internal or metadata addresses.
function validateImageUrl(url) {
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
  // Block link-local metadata endpoint and loopback
  if (host === '169.254.169.254' || host === 'metadata.google.internal' ||
      host === '127.0.0.1' || host === 'localhost' || host === '0.0.0.0') {
    throw new Error('Blocked image URL host');
  }
  // Block RFC 1918 private ranges
  if (/^10\./.test(host) || /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)) {
    throw new Error('Blocked image URL host');
  }
  // Restrict to trusted Base44 storage domains (file uploads are served
  // from base44.app; generated/public images live on media.base44.com)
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

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_url } = await req.json();

    if (!teacher_id || !selfie_url) {
      return Response.json({ error: 'Missing teacher_id or selfie_url' }, { status: 400 });
    }

    // Validate both image URLs before any work
    validateImageUrl(selfie_url);

    // Fetch teacher record
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];

    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });
    if (!teacher.reference_photo_url) {
      return Response.json({ error: 'No reference photo set for this teacher. Please set up face recognition first.' }, { status: 400 });
    }

    validateImageUrl(teacher.reference_photo_url);

    const prompt = [
      'You are a face-matching assistant for a school staff attendance system.',
      'You are given two photos of people.',
      'The FIRST image is the stored reference photo of a teacher.',
      'The SECOND image is a live selfie just captured at clock-in.',
      'Decide whether the two photos show the SAME person.',
      'Return a confidence score from 0 to 100 indicating how certain you are.',
      'Consider facial structure, features, and overall likeness.',
      'Be lenient about lighting, angle, and minor expression differences — these are selfies taken on a phone.',
      'Respond strictly in the requested JSON shape.',
    ].join(' ');

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [teacher.reference_photo_url, selfie_url],
      response_json_schema: RESPONSE_JSON_SCHEMA,
    });

    const verdict = typeof result === 'string' ? JSON.parse(result) : result;

    if (!verdict || typeof verdict.is_same_person !== 'boolean' || typeof verdict.confidence !== 'number') {
      return Response.json({ error: 'Could not verify face from the photos. Please try again in better lighting.' }, { status: 422 });
    }

    const matched = verdict.is_same_person === true && verdict.confidence >= MATCH_THRESHOLD;
    const similarity = Math.round(verdict.confidence);

    return Response.json({ matched, similarity });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});