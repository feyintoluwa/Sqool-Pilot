import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { requireSchoolStorageQuota, recordSchoolStorageDelta } from '../../shared/subscriptionGates.ts';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  enforceRateLimits,
  extractClientIp,
  MAX_FILE_BYTES,
  MAX_FILES_PER_APPLICATION,
  validateFileMagicBytes,
} from '../../shared/recruitmentSecurity.ts';
import {
  buildApplicationMediaKey,
  canonicalMimeForExt,
  presignObject,
} from '../../shared/r2Storage.ts';

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBytes(input: string): Uint8Array {
  const clean = input.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const value = BASE64_ALPHABET.indexOf(clean[i]);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function sanitizeFilename(name: string): string {
  const cleaned = String(name || 'document.pdf')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 100);
  return cleaned || 'document.pdf';
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const vacancyId = String(body.vacancyId || '').trim();
    const statusToken = String(body.statusToken || '').trim();
    const rawBase64 = typeof body.file_base64 === 'string' ? body.file_base64 : '';
    const fileName = sanitizeFilename(body.file_name || 'document.pdf');

    if (!vacancyId && !statusToken) {
      return Response.json({ error: 'Upload context is required.' }, { status: 400 });
    }
    if (!rawBase64) {
      return Response.json({ error: 'File content is required.' }, { status: 400 });
    }

    const ext = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      return Response.json(
        { error: 'Unsupported file type. Only PDF, DOCX, JPG, and PNG files are allowed.' },
        { status: 400 }
      );
    }

    // Per-IP rate limit on uploads
    const clientIp = extractClientIp(req);
    const rate = await enforceRateLimits(base44, [
      { scope: 'upload:ip', identifier: clientIp, maxAttempts: 30, windowMinutes: 15, lockMinutes: 15 },
    ]);
    if (rate.blocked) {
      return Response.json(
        {
          error: `Too many file uploads. Please wait ${rate.retryAfterMinutes} minute${
            rate.retryAfterMinutes === 1 ? '' : 's'
          } and try again.`,
        },
        { status: 429 }
      );
    }

    const svc = base44.asServiceRole;
    let schoolId = '';
    let scopeId = '';

    // Validate caller has a legitimate open vacancy OR valid application status token
    if (statusToken) {
      if (statusToken.length < 32) {
        return Response.json({ error: 'Invalid status token.' }, { status: 403 });
      }
      const apps = await svc.entities.Application.filter({ status_token: statusToken });
      const app = (apps || [])[0];
      if (!app) {
        return Response.json({ error: 'Application not found.' }, { status: 404 });
      }
      const existingCount =
        (app.cv_file_url ? 1 : 0) +
        (Array.isArray(app.other_documents) ? app.other_documents.length : 0);
      if (existingCount >= MAX_FILES_PER_APPLICATION) {
        return Response.json(
          {
            error: `Maximum of ${MAX_FILES_PER_APPLICATION} files per application reached.`,
          },
          { status: 400 }
        );
      }
      schoolId = app.school_id;
      scopeId = app.id;
    } else {
      const vacancies = await svc.entities.Vacancy.filter({ id: vacancyId });
      const vacancy = (vacancies || [])[0];
      if (!vacancy || vacancy.status !== 'published') {
        return Response.json({ error: 'This vacancy is not accepting uploads.' }, { status: 404 });
      }
      schoolId = vacancy.school_id;
      scopeId = vacancy.id;
    }

    const base64 = rawBase64.includes(',') ? rawBase64.slice(rawBase64.indexOf(',') + 1) : rawBase64;
    const bytes = base64ToBytes(base64);

    if (bytes.length === 0) {
      return Response.json({ error: 'The uploaded file is empty.' }, { status: 400 });
    }
    if (bytes.length > MAX_FILE_BYTES) {
      return Response.json(
        { error: 'File is too large. Maximum allowed size is 5 MB per file.' },
        { status: 400 }
      );
    }
    if (!validateFileMagicBytes(bytes, ext)) {
      return Response.json(
        {
          error:
            'File content does not match an allowed format. Please upload a valid PDF, DOCX, JPG, or PNG file.',
        },
        { status: 400 }
      );
    }

    // Enforce school file storage quota before writing to R2
    if (schoolId) {
      const quotaBlocked = await requireSchoolStorageQuota(base44.asServiceRole, schoolId, bytes.length);
      if (quotaBlocked) return quotaBlocked;
    }

    // Store directly in private Cloudflare R2 bucket (no Base44 file storage used)
    const contentType = canonicalMimeForExt(ext);
    const key = buildApplicationMediaKey(schoolId, scopeId, ext);
    const uploadUrl = await presignObject(key, 'PUT', 120, contentType);
    const put = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: bytes,
      signal: AbortSignal.timeout(25000),
    });

    if (!put.ok) {
      return Response.json(
        { error: 'Could not save file to cloud storage. Please try again.' },
        { status: 502 }
      );
    }

    if (schoolId) {
      await recordSchoolStorageDelta(base44.asServiceRole, schoolId, bytes.length);
    }

    return Response.json(
      {
        file_url: key,
        file_name: fileName,
        storage: 'cloudflare_r2',
      },
      { status: 200 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not upload file. Please try again.' },
      { status: 500 }
    );
  }
}
