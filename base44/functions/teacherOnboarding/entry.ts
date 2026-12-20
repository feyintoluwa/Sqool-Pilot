import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { requireSchoolFeature, requireSchoolStorageQuota, recordSchoolStorageDelta } from '../../shared/subscriptionGates.ts';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  MAX_FILE_BYTES,
  validateFileMagicBytes,
} from '../../shared/recruitmentSecurity.ts';
import {
  buildOnboardingMediaKey,
  canonicalMimeForExt,
  deleteObject,
  isR2Key,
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

const DEFAULT_ONBOARDING_ITEMS = [
  'Signed contract',
  'Valid ID',
  'Guarantor form',
  'Passport photograph',
  'Academic certificates',
  'TRCN registration',
  'NYSC certificate',
  'Referee details',
];

async function getSchoolDefaultChecklist(svc: any, schoolId: string): Promise<string[]> {
  try {
    const schools = await svc.entities.School.filter({ id: schoolId });
    const school = schools?.[0];
    const custom = school?.default_onboarding_checklist || school?.onboarding_checklist;
    if (Array.isArray(custom) && custom.length > 0) {
      const cleaned = custom
        .map((x: any) => (typeof x === 'string' ? x.trim() : String(x?.name || x?.item_name || '').trim()))
        .filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
  } catch {
    // fall back to standard defaults
  }
  return DEFAULT_ONBOARDING_ITEMS;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const svc = base44.asServiceRole;

    // Resolve this signed-in user's Teacher record
    let teacher: any = null;
    const byUserId = await svc.entities.Teacher.filter({ user_id: user.id }).catch(() => []);
    if (byUserId && byUserId.length > 0) {
      teacher =
        (user.school_id && byUserId.find((t: any) => t.school_id === user.school_id)) ||
        byUserId[0];
    }
    if (!teacher && user.email) {
      const byEmail = await svc.entities.Teacher.filter({ email: user.email }).catch(() => []);
      if (byEmail && byEmail.length > 0) {
        teacher =
          (user.school_id && byEmail.find((t: any) => t.school_id === user.school_id)) ||
          byEmail[0];
      }
    }

    if (!teacher) {
      return Response.json(
        { items: [], teacher: null, summary: { total: 0, approved: 0, submitted: 0, pending: 0, rejected: 0 } },
        { status: 200 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'list').trim().toLowerCase();

    if (['upload_item_file', 'submit_item', 'init_checklist', 'add_document'].includes(action) && teacher.school_id && user.role !== 'admin') {
      const blocked = await requireSchoolFeature(svc, teacher.school_id, 'teacherOnboardingDocs', 'Teacher onboarding document uploads');
      if (blocked) return blocked;
    }

    if (action === 'upload_item_file') {
      const itemId = String(body.itemId || '').trim();
      const rawBase64 = typeof body.file_base64 === 'string' ? body.file_base64 : '';
      const fileName = sanitizeFilename(body.file_name || 'document.pdf');
      const submissionNote = String(body.submission_note || '').trim().slice(0, 1000);

      if (!itemId || !rawBase64) {
        return Response.json({ error: 'Checklist item ID and file are required.' }, { status: 400 });
      }

      const ext = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
      if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
        return Response.json(
          { error: 'Unsupported file type. Only PDF, DOCX, JPG, and PNG files are allowed.' },
          { status: 400 }
        );
      }

      const found = await svc.entities.OnboardingChecklistItem.filter({ id: itemId });
      const item = (found || [])[0];
      if (!item || item.staff_id !== teacher.id) {
        return Response.json({ error: 'Onboarding item not found.' }, { status: 404 });
      }
      if (item.status === 'approved') {
        return Response.json({ error: 'This item has already been approved.' }, { status: 400 });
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

      if (teacher.school_id && user.role !== 'admin') {
        const quotaBlocked = await requireSchoolStorageQuota(svc, teacher.school_id, bytes.length);
        if (quotaBlocked) return quotaBlocked;
      }

      const contentType = canonicalMimeForExt(ext);
      const key = buildOnboardingMediaKey(teacher.school_id, teacher.id, ext);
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

      if (teacher.school_id) {
        await recordSchoolStorageDelta(svc, teacher.school_id, bytes.length);
      }

      // Clean up previous R2 file if teacher is replacing an earlier upload
      if (item.file_url && isR2Key(item.file_url)) {
        deleteObject(item.file_url).catch(() => {});
      }

      const nowIso = new Date().toISOString();
      const updated = await svc.entities.OnboardingChecklistItem.update(item.id, {
        status: 'submitted',
        file_url: key,
        file_name: fileName,
        ...(submissionNote ? { submission_note: submissionNote } : {}),
        submitted_at: nowIso,
        review_note: '',
      });

      return Response.json({ success: true, item: updated }, { status: 200 });
    }

    if (action === 'submit_item') {
      const itemId = String(body.itemId || '').trim();
      const fileUrl = String(body.file_url || '').trim();
      const fileName = String(body.file_name || '').trim().slice(0, 160);
      const submissionNote = String(body.submission_note || '').trim().slice(0, 1000);

      if (!itemId) {
        return Response.json({ error: 'Checklist item ID is required.' }, { status: 400 });
      }
      if (!fileUrl && !submissionNote) {
        return Response.json(
          { error: 'Please upload a file or enter details before submitting.' },
          { status: 400 }
        );
      }

      const found = await svc.entities.OnboardingChecklistItem.filter({ id: itemId });
      const item = (found || [])[0];
      if (!item || item.staff_id !== teacher.id) {
        return Response.json({ error: 'Onboarding item not found.' }, { status: 404 });
      }
      if (item.status === 'approved') {
        return Response.json({ error: 'This item has already been approved.' }, { status: 400 });
      }

      const nowIso = new Date().toISOString();
      const updated = await svc.entities.OnboardingChecklistItem.update(item.id, {
        status: 'submitted',
        ...(fileUrl ? { file_url: fileUrl, file_name: fileName || 'Document' } : {}),
        ...(submissionNote ? { submission_note: submissionNote } : {}),
        submitted_at: nowIso,
        review_note: '',
      });

      return Response.json({ success: true, item: updated }, { status: 200 });
    }

    // ── Load default onboarding checklist for existing/signed-in teachers ──
    if (action === 'init_checklist') {
      const defaults = await getSchoolDefaultChecklist(svc, teacher.school_id);
      const existingAll =
        (await svc.entities.OnboardingChecklistItem.filter({
          staff_id: teacher.id,
          school_id: teacher.school_id,
        })) || [];
      const existingActive = existingAll.filter((i: any) => !i.is_archived);
      const existingNames = new Set(
        existingActive.map((i: any) => String(i.item_name || '').trim().toLowerCase())
      );

      const created: any[] = [];
      const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      for (const name of defaults) {
        if (existingNames.has(name.toLowerCase())) continue;
        const item = await svc.entities.OnboardingChecklistItem.create({
          staff_id: teacher.id,
          school_id: teacher.school_id,
          item_name: name,
          status: 'pending',
          due_date: dueDate,
        });
        created.push(item);
      }

      return Response.json({
        success: true,
        created_count: created.length,
        created,
      });
    }

    // ── Add a custom or selected document (optionally with file right away) ─
    if (action === 'add_document') {
      const itemName = String(body.item_name || '').trim().slice(0, 120);
      const rawBase64 = typeof body.file_base64 === 'string' ? body.file_base64 : '';
      const fileName = sanitizeFilename(body.file_name || 'document.pdf');
      const submissionNote = String(body.submission_note || '').trim().slice(0, 1000);

      if (!itemName) {
        return Response.json({ error: 'Document name is required.' }, { status: 400 });
      }

      let uploadedKey = '';
      let storedFileName = '';
      let status = submissionNote ? 'submitted' : 'pending';
      let submittedAt = submissionNote ? new Date().toISOString() : '';

      if (rawBase64) {
        const ext = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
        if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
          return Response.json(
            { error: 'Unsupported file type. Only PDF, DOCX, JPG, and PNG files are allowed.' },
            { status: 400 }
          );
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
        if (teacher.school_id && user.role !== 'admin') {
          const quotaBlocked = await requireSchoolStorageQuota(svc, teacher.school_id, bytes.length);
          if (quotaBlocked) return quotaBlocked;
        }
        const contentType = canonicalMimeForExt(ext);
        const key = buildOnboardingMediaKey(teacher.school_id, teacher.id, ext);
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
        if (teacher.school_id) {
          await recordSchoolStorageDelta(svc, teacher.school_id, bytes.length);
        }
        uploadedKey = key;
        storedFileName = fileName;
        status = 'submitted';
        submittedAt = new Date().toISOString();
      }

      const created = await svc.entities.OnboardingChecklistItem.create({
        staff_id: teacher.id,
        school_id: teacher.school_id,
        item_name: itemName,
        status,
        ...(uploadedKey ? { file_url: uploadedKey, file_name: storedFileName } : {}),
        ...(submissionNote ? { submission_note: submissionNote } : {}),
        ...(submittedAt ? { submitted_at: submittedAt } : {}),
      });

      return Response.json({ success: true, item: created }, { status: 200 });
    }

    // Default: list items
    const allItems =
      (await svc.entities.OnboardingChecklistItem.filter({
        staff_id: teacher.id,
        school_id: teacher.school_id,
      })) || [];
    const items = allItems.filter((i: any) => !i.is_archived);
    const defaultChecklist = await getSchoolDefaultChecklist(svc, teacher.school_id);

    items.sort((a: any, b: any) =>
      String(a.created_date || '').localeCompare(String(b.created_date || ''))
    );

    const summary = {
      total: items.length,
      approved: items.filter((i: any) => i.status === 'approved').length,
      submitted: items.filter((i: any) => i.status === 'submitted').length,
      pending: items.filter((i: any) => !i.status || i.status === 'pending').length,
      rejected: items.filter((i: any) => i.status === 'rejected').length,
      with_files: items.filter((i: any) => Boolean(i.file_url)).length,
    };

    return Response.json(
      {
        teacher: {
          id: teacher.id,
          full_name: teacher.full_name,
          email: teacher.email,
          subject: teacher.subject || '',
        },
        items,
        summary,
        default_checklist: defaultChecklist,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not load onboarding checklist.' },
      { status: 500 }
    );
  }
}
