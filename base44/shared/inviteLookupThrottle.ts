// Invitation-code lookups happen before the teacher has an account, so there is
// no signed-in user to count attempts against. They are counted per caller
// fingerprint (hashed IP + user agent) instead, which stops anyone scripting
// guesses through the endpoint to discover live staff codes.

export const INVITE_MAX_ATTEMPTS = 8;
export const INVITE_WINDOW_MINUTES = 10;
export const INVITE_LOCK_MINUTES = 15;
const MINUTE_MS = 60 * 1000;

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function inviteLookupKey(req: Request): Promise<string> {
  const forwarded = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ip =
    forwarded ||
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    '';
  const userAgent = req.headers.get('user-agent') || '';
  return sha256Hex(`${ip}|${userAgent}` || 'unknown');
}

export async function consumeInviteLookupAttempt(base44: any, key: string) {
  const svc = base44.asServiceRole;
  const rows = await svc.entities.InviteLookupAttempt.filter({ key });
  const record = rows[0];
  const now = Date.now();

  if (!record) {
    await svc.entities.InviteLookupAttempt.create({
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
    };
  }

  const windowStart = record.window_started_at ? Date.parse(record.window_started_at) : 0;
  const inWindow = !!windowStart && now - windowStart < INVITE_WINDOW_MINUTES * MINUTE_MS;
  const attempts = (inWindow ? Number(record.attempts) || 0 : 0) + 1;

  const update: any = {
    attempts,
    window_started_at: new Date(inWindow ? windowStart : now).toISOString(),
  };

  if (attempts >= INVITE_MAX_ATTEMPTS) {
    update.locked_until = new Date(now + INVITE_LOCK_MINUTES * MINUTE_MS).toISOString();
    await svc.entities.InviteLookupAttempt.update(record.id, update);
    return { blocked: true, retryAfterMinutes: INVITE_LOCK_MINUTES };
  }

  await svc.entities.InviteLookupAttempt.update(record.id, update);
  return { blocked: false };
}

// A real invitation clears the counter so a teacher mistyping once is never
// locked out of their own onboarding.
export async function clearInviteLookupAttempts(base44: any, key: string) {
  const svc = base44.asServiceRole;
  const rows = await svc.entities.InviteLookupAttempt.filter({ key });
  for (const record of rows) {
    await svc.entities.InviteLookupAttempt
      .update(record.id, { attempts: 0, window_started_at: null, locked_until: null })
      .catch(() => {});
  }
}