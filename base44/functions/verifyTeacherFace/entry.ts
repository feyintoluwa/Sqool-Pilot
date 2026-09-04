import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Calls AWS Rekognition to compare a live selfie with the teacher's reference photo.
// Both images are fetched as base64 from their URLs and sent to CompareFaces.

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
  // Restrict to trusted Base44 storage domains
  if (host !== 'media.base44.com' && !host.endsWith('.base44.com')) {
    throw new Error('Image URL host not allowed');
  }
}

async function fetchImageAsUint8Array(url) {
  validateImageUrl(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch image: ${url}`);
  const arrayBuffer = await res.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

function uint8ArrayToBase64(bytes) {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function rekognitionCompareFaces(sourceBytes, targetBytes, region, accessKeyId, secretAccessKey) {
  const service = 'rekognition';
  const host = `rekognition.${region}.amazonaws.com`;
  const endpoint = `https://${host}/`;

  const body = JSON.stringify({
    SourceImage: { Bytes: uint8ArrayToBase64(sourceBytes) },
    TargetImage: { Bytes: uint8ArrayToBase64(targetBytes) },
    SimilarityThreshold: 80,
  });

  // AWS Signature V4
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '').slice(0, 15) + 'Z';
  const dateStamp = amzDate.slice(0, 8);

  const canonicalHeaders = `content-type:application/x-amz-json-1.1\nhost:${host}\nx-amz-date:${amzDate}\nx-amz-target:RekognitionService.CompareFaces\n`;
  const signedHeaders = 'content-type;host;x-amz-date;x-amz-target';

  // Hash the body
  const encoder = new TextEncoder();
  const bodyHash = await crypto.subtle.digest('SHA-256', encoder.encode(body));
  const bodyHashHex = Array.from(new Uint8Array(bodyHash)).map(b => b.toString(16).padStart(2, '0')).join('');

  const canonicalRequest = [
    'POST', '/', '',
    canonicalHeaders,
    signedHeaders,
    bodyHashHex,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalRequestHash = await crypto.subtle.digest('SHA-256', encoder.encode(canonicalRequest));
  const canonicalRequestHashHex = Array.from(new Uint8Array(canonicalRequestHash)).map(b => b.toString(16).padStart(2, '0')).join('');

  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, canonicalRequestHashHex].join('\n');

  // HMAC helpers
  const hmac = async (key, data) => {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, encoder.encode(data)));
  };

  const signingKey = await hmac(
    await hmac(
      await hmac(
        await hmac(encoder.encode('AWS4' + secretAccessKey), dateStamp),
        region
      ),
      service
    ),
    'aws4_request'
  );

  const signature = Array.from(await hmac(signingKey, stringToSign)).map(b => b.toString(16).padStart(2, '0')).join('');

  const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Date': amzDate,
      'X-Amz-Target': 'RekognitionService.CompareFaces',
      'Authorization': authHeader,
    },
    body,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Rekognition error: ${errText}`);
  }

  return await response.json();
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, selfie_url } = await req.json();

    if (!teacher_id || !selfie_url) {
      return Response.json({ error: 'Missing teacher_id or selfie_url' }, { status: 400 });
    }

    // Fetch teacher record
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];

    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });
    if (!teacher.reference_photo_url) {
      return Response.json({ error: 'No reference photo set for this teacher. Please ask your admin to upload one.' }, { status: 400 });
    }

    const accessKeyId = Deno.env.get('AWS_ACCESS_KEY_ID');
    const secretAccessKey = Deno.env.get('AWS_SECRET_ACCESS_KEY');
    const region = Deno.env.get('AWS_REGION') || 'us-east-1';

    // Fetch both images
    const [referenceBytes, selfieBytes] = await Promise.all([
      fetchImageAsUint8Array(teacher.reference_photo_url),
      fetchImageAsUint8Array(selfie_url),
    ]);

    const result = await rekognitionCompareFaces(referenceBytes, selfieBytes, region, accessKeyId, secretAccessKey);

    const faceMatches = result.FaceMatches || [];
    const matched = faceMatches.length > 0 && faceMatches[0].Similarity >= 80;
    const similarity = faceMatches[0]?.Similarity || 0;

    return Response.json({ matched, similarity: Math.round(similarity) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});