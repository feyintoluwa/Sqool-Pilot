import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  enforceRateLimits,
  extractClientIp,
  MAX_FILE_BYTES,
  MAX_FILES_PER_APPLICATION,
  validateFileMagicBytes,
} from '../../shared/recruitmentSecurity.ts';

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
    const mimeType = String(body.mime_type || 'application/octet-stream').trim();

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
    } else {
      const vacancies = await svc.entities.Vacancy.filter({ id: vacancyId });
      const vacancy = (vacancies || [])[0];
      if (!vacancy || vacancy.status !== 'published') {
        return Response.json({ error: 'This vacancy is not accepting uploads.' }, { status: 404 });
      }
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

    const file = new File([bytes], fileName, { type: mimeType });
    const uploaded = await svc.integrations.Core.UploadFile({ file });
    const fileUrl = uploaded?.file_url || uploaded?.url || '';

    if (!fileUrl) {
      return Response.json({ error: 'File upload failed. Please try again.' }, { status: 502 });
    }

    return Response.json(
      {
        file_url: fileUrl,
        file_name: fileName,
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
