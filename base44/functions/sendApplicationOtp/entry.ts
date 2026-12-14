import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  enforceRateLimits,
  extractClientIp,
  verifyBotChallenge,
} from '../../shared/recruitmentSecurity.ts';

function normalizeEmail(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

function normalizePhone(value: unknown): string {
  const digits = String(value || '').replace(/\D+/g, '');
  if (digits.startsWith('234') && digits.length === 13) {
    return '0' + digits.slice(3);
  }
  return digits;
}

function getTodayLagos(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function randomHex(byteLength: number): string {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateOtpCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const vacancyId = String(body.vacancyId || '').trim();
    const normalizedEmail = normalizeEmail(body.email);
    const normalizedPhone = normalizePhone(body.phone);

    if (!vacancyId) {
      return Response.json({ error: 'Vacancy ID is required.' }, { status: 400 });
    }
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return Response.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (!normalizedPhone || normalizedPhone.length < 7) {
      return Response.json({ error: 'Please enter a valid phone number.' }, { status: 400 });
    }

    // 1. Verify bot protection (honeypot + signed human challenge)
    const botCheck = await verifyBotChallenge({
      token: String(body.challenge_token || ''),
      answer: String(body.challenge_answer || ''),
      honeypot: String(body.company_website || ''),
    });
    if (!botCheck.ok) {
      return Response.json({ error: botCheck.error, challenge_failed: true }, { status: 400 });
    }

    // 2. Enforce per-IP, per-email, and per-phone rate limits
    const clientIp = extractClientIp(req);
    const rate = await enforceRateLimits(base44, [
      { scope: 'otp:ip', identifier: clientIp, maxAttempts: 15, windowMinutes: 15, lockMinutes: 15 },
      { scope: 'otp:email', identifier: normalizedEmail, maxAttempts: 5, windowMinutes: 15, lockMinutes: 15 },
      { scope: 'otp:phone', identifier: normalizedPhone, maxAttempts: 5, windowMinutes: 15, lockMinutes: 15 },
    ]);
    if (rate.blocked) {
      return Response.json(
        {
          error: `Too many verification requests. Please wait ${rate.retryAfterMinutes} minute${
            rate.retryAfterMinutes === 1 ? '' : 's'
          } and try again.`,
        },
        { status: 429 }
      );
    }

    const svc = base44.asServiceRole;

    // Verify vacancy is open and school is active
    const foundVacancies = await svc.entities.Vacancy.filter({ id: vacancyId });
    const vacancy = (foundVacancies || [])[0];
    if (!vacancy || vacancy.status !== 'published') {
      return Response.json({ error: 'This vacancy is no longer accepting applications.' }, { status: 404 });
    }
    const todayStr = getTodayLagos();
    if (vacancy.deadline && String(vacancy.deadline).slice(0, 10) < todayStr) {
      return Response.json({ error: 'The application deadline for this vacancy has passed.' }, { status: 400 });
    }

    const foundSchools = await svc.entities.School.filter({ id: vacancy.school_id });
    const school = (foundSchools || [])[0];
    if (!school || school.platform_status === 'suspended') {
      return Response.json({ error: 'This school is not currently accepting applications.' }, { status: 404 });
    }

    // Block duplicate applications to the same vacancy by same email OR same phone
    const existingApps = (await svc.entities.Application.filter({ vacancy_id: vacancy.id })) || [];
    const duplicate = existingApps.find((app: any) => {
      const appEmail = app.normalized_email || normalizeEmail(app.email);
      const appPhone = app.normalized_phone || normalizePhone(app.phone);
      return (
        (appEmail && appEmail === normalizedEmail) ||
        (appPhone && appPhone === normalizedPhone)
      );
    });

    if (duplicate) {
      return Response.json(
        {
          error:
            'An application for this vacancy has already been submitted with this email address or phone number.',
          duplicate: true,
        },
        { status: 409 }
      );
    }

    // Generate 6-digit OTP and store hashed with salt (15-minute expiry)
    const code = generateOtpCode();
    const salt = randomHex(16);
    const codeHash = await sha256Hex(`${salt}:${code}`);
    const now = Date.now();
    const expiresAt = new Date(now + 15 * 60 * 1000).toISOString();

    await svc.entities.ApplicationVerification.create({
      vacancy_id: vacancy.id,
      school_id: school.id,
      normalized_email: normalizedEmail,
      normalized_phone: normalizedPhone,
      code_hash: codeHash,
      salt,
      expires_at: expiresAt,
      attempts: 0,
      used: false,
      created_at: new Date(now).toISOString(),
    });

    // Fixed greeting: the recipient is the only personalisation. The caller-supplied name is
    // never interpolated into this email, so this public endpoint cannot be used to send
    // attacker-chosen content to an arbitrary address.
    await svc.integrations.Core.SendEmail({
      to: normalizedEmail,
      subject: `Your Verification Code for ${vacancy.title} at ${school.name}`,
      body: `Hello,\n\nTo complete your application for ${vacancy.title} at ${school.name}, please enter the 6-digit verification code below:\n\n${code}\n\nThis code expires in 15 minutes. Your application will only be submitted once you verify your email.\n\nIf you did not start this application, you can safely ignore this email.\n\nRegards,\n${school.name} via Sqool Pilot`,
    });

    return Response.json(
      {
        success: true,
        email: normalizedEmail,
        expires_in_minutes: 15,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not send verification code. Please try again.' },
      { status: 500 }
    );
  }
}