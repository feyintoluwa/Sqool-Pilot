import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  enforceRateLimits,
  extractClientIp,
  MAX_FILES_PER_APPLICATION,
} from '../../shared/recruitmentSecurity.ts';
import { isApplicationMediaKey } from '../../shared/r2Storage.ts';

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

function generateReferenceNumber(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  let suffix = '';
  for (let i = 0; i < arr.length; i++) {
    suffix += alphabet[arr[i] % alphabet.length];
  }
  return `SQP-${year}-${suffix}`;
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
    // Cap length and strip control characters so a caller-supplied name can never carry
    // markup, newlines or injected lines into stored records or outgoing emails.
    const applicantName = String(body.applicant_name || '')
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    const rawPhone = String(body.phone || '').trim();
    const normalizedEmail = normalizeEmail(body.email);
    const normalizedPhone = normalizePhone(rawPhone);
    const qualification = String(body.qualification || '').trim();
    const yearsExperience = Number(body.years_experience);
    const subjectsCanTeach = Array.isArray(body.subjects_can_teach)
      ? body.subjects_can_teach.map((s: any) => String(s || '').trim()).filter(Boolean)
      : String(body.subjects_can_teach || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const coverNote = String(body.cover_note || '').trim().slice(0, 3000);
    const cvFileUrl = String(body.cv_file_url || '').trim();
    const cvFileName = String(body.cv_file_name || 'CV').trim();
    const documentEntries = Array.isArray(body.document_entries)
      ? body.document_entries
          .filter((d: any) => d && typeof d.file_url === 'string' && d.file_url.trim())
          .map((d: any) => ({
            label: String(d.label || 'Supporting Document').trim(),
            file_name: String(d.file_name || 'Document').trim(),
            file_url: String(d.file_url).trim(),
            uploaded_at: new Date().toISOString(),
          }))
      : [];
    const screeningAnswers = Array.isArray(body.screening_answers)
      ? body.screening_answers.map((item: any) => ({
          question: String(item?.question || '').trim(),
          answer: String(item?.answer || '').trim().slice(0, 1500),
        }))
      : [];
    const consentGiven = body.consent_given === true;
    const otpCode = String(body.otp_code || '').trim().replace(/\s+/g, '');
    const appOrigin = String(body.app_origin || '').trim().replace(/\/+$/, '');

    // Basic validations
    if (!vacancyId) {
      return Response.json({ error: 'Vacancy ID is required.' }, { status: 400 });
    }
    if (!applicantName || applicantName.length < 2) {
      return Response.json({ error: 'Full name is required.' }, { status: 400 });
    }
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return Response.json({ error: 'A valid email address is required.' }, { status: 400 });
    }
    if (!normalizedPhone || normalizedPhone.length < 7) {
      return Response.json({ error: 'A valid phone number is required.' }, { status: 400 });
    }
    if (!qualification) {
      return Response.json({ error: 'Qualification is required.' }, { status: 400 });
    }
    if (Number.isNaN(yearsExperience) || yearsExperience < 0 || yearsExperience > 60) {
      return Response.json({ error: 'Please enter valid years of experience.' }, { status: 400 });
    }
    if (subjectsCanTeach.length === 0) {
      return Response.json({ error: 'Please list at least one subject you can teach.' }, { status: 400 });
    }
    if (!cvFileUrl) {
      return Response.json({ error: 'Please upload your CV before submitting.' }, { status: 400 });
    }
    if (!consentGiven) {
      return Response.json(
        { error: 'You must accept the NDPR data processing consent to apply.' },
        { status: 400 }
      );
    }
    if (!/^\d{6}$/.test(otpCode)) {
      return Response.json(
        { error: 'Please enter the 6-digit verification code sent to your email.' },
        { status: 400 }
      );
    }

    // Enforce maximum number of files per application (1 CV + up to 5 supporting docs)
    const totalFiles = 1 + documentEntries.length;
    if (totalFiles > MAX_FILES_PER_APPLICATION) {
      return Response.json(
        {
          error: `Maximum of ${MAX_FILES_PER_APPLICATION} files per application allowed (1 CV and up to ${
            MAX_FILES_PER_APPLICATION - 1
          } supporting documents).`,
        },
        { status: 400 }
      );
    }

    // Enforce per-IP, per-email, and per-phone rate limits on submission
    const clientIp = extractClientIp(req);
    const rate = await enforceRateLimits(base44, [
      { scope: 'submit:ip', identifier: clientIp, maxAttempts: 15, windowMinutes: 15, lockMinutes: 15 },
      { scope: 'submit:email', identifier: normalizedEmail, maxAttempts: 5, windowMinutes: 15, lockMinutes: 15 },
      { scope: 'submit:phone', identifier: normalizedPhone, maxAttempts: 5, windowMinutes: 15, lockMinutes: 15 },
    ]);
    if (rate.blocked) {
      return Response.json(
        {
          error: `Too many submission attempts. Please wait ${rate.retryAfterMinutes} minute${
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

    // Verify email OTP (latest unused record for this vacancy + email)
    const verifications =
      (await svc.entities.ApplicationVerification.filter({
        vacancy_id: vacancy.id,
        normalized_email: normalizedEmail,
        used: false,
      })) || [];

    verifications.sort((a: any, b: any) =>
      String(b.created_at || b.created_date || '').localeCompare(
        String(a.created_at || a.created_date || '')
      )
    );
    const latestOtp = verifications[0];

    if (!latestOtp) {
      return Response.json(
        { error: 'No active verification code found. Please request a new code.' },
        { status: 400 }
      );
    }

    if (new Date(latestOtp.expires_at).getTime() < Date.now()) {
      return Response.json(
        { error: 'This verification code has expired. Please request a new code.' },
        { status: 400 }
      );
    }

    if (Number(latestOtp.attempts || 0) >= 5) {
      return Response.json(
        { error: 'Too many incorrect attempts. Please request a new verification code.' },
        { status: 429 }
      );
    }

    const expectedHash = await sha256Hex(`${latestOtp.salt}:${otpCode}`);
    if (expectedHash !== latestOtp.code_hash) {
      await svc.entities.ApplicationVerification.update(latestOtp.id, {
        attempts: Number(latestOtp.attempts || 0) + 1,
      });
      return Response.json(
        { error: 'Incorrect verification code. Please check your email and try again.' },
        { status: 400 }
      );
    }

    // Re-check duplicate application by same vacancy + (email OR phone)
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

    // Mark OTP as consumed
    await svc.entities.ApplicationVerification.update(latestOtp.id, { used: true });

    // Generate unique readable reference number & unguessable 64-char status token
    const referenceNumber = generateReferenceNumber();
    const statusToken = randomHex(32);
    const nowIso = new Date().toISOString();

    // Every file reference must be a key this app created for this vacancy, never
    // a URL chosen by the applicant — admins open these references later.
    const hasUntrustedFile =
      !isApplicationMediaKey(cvFileUrl, school.id, [vacancy.id]) ||
      documentEntries.some((d: any) => !isApplicationMediaKey(d.file_url, school.id, [vacancy.id]));
    if (hasUntrustedFile) {
      return Response.json(
        {
          error:
            'One of your uploaded files could not be verified. Please upload your documents again.',
        },
        { status: 400 }
      );
    }

    const otherDocumentUrls = documentEntries.map((d: any) => d.file_url);
    const allDocumentEntries = [
      {
        label: 'CV / Resume',
        file_name: cvFileName,
        file_url: cvFileUrl,
        uploaded_at: nowIso,
      },
      ...documentEntries,
    ];

    const createdApp = await svc.entities.Application.create({
      vacancy_id: vacancy.id,
      school_id: school.id,
      applicant_name: applicantName,
      phone: rawPhone,
      email: normalizedEmail,
      normalized_email: normalizedEmail,
      normalized_phone: normalizedPhone,
      qualification,
      years_experience: yearsExperience,
      subjects_can_teach: subjectsCanTeach,
      cover_note: coverNote,
      screening_answers: screeningAnswers,
      cv_file_url: cvFileUrl,
      other_documents: otherDocumentUrls,
      document_entries: allDocumentEntries,
      requested_documents: [],
      stage: 'applied',
      reference_number: referenceNumber,
      status_token: statusToken,
      consent_given: true,
      consent_timestamp: nowIso,
      email_verified: true,
      created_at: nowIso,
    });

    // Record initial stage history entry
    if (createdApp?.id) {
      await svc.entities.ApplicationStageHistory.create({
        application_id: createdApp.id,
        from_stage: '',
        to_stage: 'applied',
        changed_by: 'applicant',
        note: 'Application submitted and email verified',
        changed_at: nowIso,
      }).catch(() => {});
    }

    const baseOrigin = appOrigin || 'https://app.sqoolpilot.com';
    const statusPath = `/application-status/${statusToken}`;
    const statusUrl = `${baseOrigin}${statusPath}`;

    // Email reference number + private status link to applicant
    await svc.integrations.Core.SendEmail({
      to: normalizedEmail,
      subject: `Application Received (${referenceNumber}) — ${vacancy.title} at ${school.name}`,
      body: `Hello ${applicantName},\n\nYour application for ${vacancy.title} at ${school.name} has been received.\n\nReference Number: ${referenceNumber}\nTrack Your Application Status: ${statusUrl}\n\nKeep this link safe — it is private to your application. You can use it at any time to check your current stage or upload any additional documents requested by the school.\n\nRegards,\n${school.name} via Sqool Pilot`,
    }).catch(() => {});

    return Response.json(
      {
        success: true,
        reference_number: referenceNumber,
        status_token: statusToken,
        status_path: statusPath,
      },
      { status: 201 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not submit application. Please try again.' },
      { status: 500 }
    );
  }
}