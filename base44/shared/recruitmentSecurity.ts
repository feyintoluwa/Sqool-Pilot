// Shared recruitment security utilities:
// - Per-IP, per-email, and per-phone rate limiting backed by RecruitmentRateLimit
// - HMAC-signed human verification challenge + honeypot bot protection
// - Strict file type (PDF, DOCX, JPG, PNG) magic-byte & size validation

const MINUTE_MS = 60 * 1000;

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_FILES_PER_APPLICATION = 6; // 1 CV + up to 5 supporting documents
export const ALLOWED_UPLOAD_EXTENSIONS = new Set(['pdf', 'docx', 'jpg', 'jpeg', 'png']);

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Fail closed: the challenge signing key must come from configuration, never from source.
// A secret committed in the repository is public, which would let anyone forge challenge
// tokens and bypass bot protection on the public recruitment endpoints.
const CHALLENGE_SECRET_ENV_VARS = [
  'RECRUITMENT_CHALLENGE_SECRET',
  'PAYSTACK_SECRET_KEY',
  'R2_SECRET_ACCESS_KEY',
];

function getChallengeSecret(): string {
  let envSecret = '';
  try {
    if (typeof Deno !== 'undefined') {
      for (const name of CHALLENGE_SECRET_ENV_VARS) {
        // @ts-ignore Deno runtime
        const value = Deno.env?.get?.(name);
        if (value) {
          envSecret = value;
          break;
        }
      }
    }
  } catch {
    // ignore
  }
  if (!envSecret) {
    throw new Error('Recruitment challenge secret is not configured.');
  }
  return envSecret;
}

async function signChallengePayload(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(getChallengeSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function extractClientIp(req: Request): string {
  const cfIp = (req.headers.get('cf-connecting-ip') || '').trim();
  if (cfIp) return cfIp;
  const forwarded = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  if (forwarded) return forwarded;
  const realIp = (req.headers.get('x-real-ip') || '').trim();
  return realIp || 'unknown';
}

export interface RateBucket {
  scope: string; // e.g. "otp:ip", "otp:email", "otp:phone"
  identifier: string;
  maxAttempts: number;
  windowMinutes: number;
  lockMinutes: number;
}

async function checkSingleBucket(base44: any, bucket: RateBucket) {
  if (!bucket.identifier) return { blocked: false };
  const svc = base44.asServiceRole;
  const key = await sha256Hex(`${bucket.scope}:${bucket.identifier}`);
  const rows = (await svc.entities.RecruitmentRateLimit.filter({ key })) || [];
  const record = rows[0];
  const now = Date.now();

  if (!record) {
    await svc.entities.RecruitmentRateLimit.create({
      key,
      attempts: 1,
      window_started_at: new Date(now).toISOString(),
    });
    return { blocked: false };
  }

  const lockedUntil = record.locked_until ? Date.parse(record.locked_until) : 0;
  if (lockedUntil && lockedUntil > now) {
    return {
      blocked: true,
      retryAfterMinutes: Math.max(1, Math.ceil((lockedUntil - now) / MINUTE_MS)),
      scope: bucket.scope,
    };
  }

  const windowStart = record.window_started_at ? Date.parse(record.window_started_at) : 0;
  const inWindow = !!windowStart && now - windowStart < bucket.windowMinutes * MINUTE_MS;
  const attempts = (inWindow ? Number(record.attempts) || 0 : 0) + 1;

  const update: Record<string, any> = {
    attempts,
    window_started_at: new Date(inWindow ? windowStart : now).toISOString(),
  };

  if (attempts > bucket.maxAttempts) {
    update.locked_until = new Date(now + bucket.lockMinutes * MINUTE_MS).toISOString();
    await svc.entities.RecruitmentRateLimit.update(record.id, update);
    return {
      blocked: true,
      retryAfterMinutes: bucket.lockMinutes,
      scope: bucket.scope,
    };
  }

  await svc.entities.RecruitmentRateLimit.update(record.id, update);
  return { blocked: false };
}

export async function enforceRateLimits(base44: any, buckets: RateBucket[]) {
  for (const bucket of buckets) {
    const res = await checkSingleBucket(base44, bucket);
    if (res.blocked) return res;
  }
  return { blocked: false };
}

export async function createBotChallenge() {
  const arr = new Uint8Array(2);
  crypto.getRandomValues(arr);
  const a = 2 + (arr[0] % 8); // 2..9
  const b = 1 + (arr[1] % 9); // 1..9
  const expected = a + b;
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 20 * MINUTE_MS;
  const payload = `${expected}.${issuedAt}.${expiresAt}`;
  const sig = await signChallengePayload(payload);
  return {
    prompt: `Security check: What is ${a} + ${b}?`,
    token: `${payload}.${sig}`,
  };
}

export async function verifyBotChallenge({
  token,
  answer,
  honeypot,
}: {
  token: string;
  answer: string;
  honeypot?: string;
}): Promise<{ ok: boolean; error?: string }> {
  // Hidden honeypot must stay empty
  if (honeypot && String(honeypot).trim().length > 0) {
    return { ok: false, error: 'Bot verification failed. Please try again.' };
  }

  const parts = String(token || '').split('.');
  if (parts.length !== 4) {
    return { ok: false, error: 'Please complete the security check before continuing.' };
  }

  const [expectedStr, issuedAtStr, expiresAtStr, sig] = parts;
  const payload = `${expectedStr}.${issuedAtStr}.${expiresAtStr}`;
  const expectedSig = await signChallengePayload(payload);
  if (sig !== expectedSig) {
    return { ok: false, error: 'Security check is invalid. Please refresh and try again.' };
  }

  const now = Date.now();
  const issuedAt = Number(issuedAtStr);
  const expiresAt = Number(expiresAtStr);

  if (Number.isNaN(expiresAt) || now > expiresAt) {
    return { ok: false, error: 'Security check expired. Please solve the new question and try again.' };
  }
  // Reject instant automated submissions (< 1.5s)
  if (!Number.isNaN(issuedAt) && now - issuedAt < 1500) {
    return { ok: false, error: 'Please wait a moment and submit again.' };
  }

  const cleanAnswer = String(answer || '').trim();
  if (!cleanAnswer || cleanAnswer !== expectedStr) {
    return { ok: false, error: 'Incorrect security check answer. Please try again.' };
  }

  return { ok: true };
}

export function validateFileMagicBytes(bytes: Uint8Array, ext: string): boolean {
  if (!bytes || bytes.length < 4) return false;
  if (ext === 'pdf') {
    // %PDF
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  if (ext === 'docx') {
    // ZIP container: PK\x03\x04
    return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  }
  if (ext === 'jpg' || ext === 'jpeg') {
    // JPEG SOI: FF D8 FF
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (ext === 'png') {
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  return false;
}