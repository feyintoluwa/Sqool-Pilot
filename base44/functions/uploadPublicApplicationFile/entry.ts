import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png', 'webp']);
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
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return Response.json(
        { error: 'Unsupported file type. Please upload PDF, DOC, DOCX, JPG, or PNG.' },
        { status: 400 }
      );
    }

    const svc = base44.asServiceRole;

    // Validate caller has a legitimate open vacancy OR valid application status token
    if (statusToken) {
      if (statusToken.length < 32) {
        return Response.json({ error: 'Invalid status token.' }, { status: 403 });
      }
      const apps = await svc.entities.Application.filter({ status_token: statusToken });
      if (!apps || apps.length === 0) {
        return Response.json({ error: 'Application not found.' }, { status: 404 });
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
        { error: 'File is too large. Maximum allowed size is 5MB.' },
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
