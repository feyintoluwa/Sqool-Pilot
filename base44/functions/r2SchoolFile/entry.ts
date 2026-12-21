import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  buildSchoolFileKey,
  canonicalMimeForExt,
  getObjectDataUrl,
  isR2Key,
  listSchoolStorageUsage,
  presignObject,
  schoolIdFromKey,
} from '../../shared/r2Storage.ts';
import {
  recordSchoolStorageDelta,
  requireSchoolStorageQuota,
} from '../../shared/subscriptionGates.ts';

const ALLOWED_CATEGORIES = new Set([
  'branding',
  'fee-receipts',
  'staff-docs',
  'billing-proofs',
  'support',
  'admissions',
  'general',
]);
const ALLOWED_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'doc']);
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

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

const toArray = (res: any) => (Array.isArray(res) ? res : res?.items || []);

async function resolveUserSchoolAccess(svc: any, user: any, schoolId: string): Promise<{
  isPlatformAdmin: boolean;
  isSchoolAdmin: boolean;
  isMember: boolean;
}> {
  const isPlatformAdmin = user.role === 'admin' || user.account_type === 'platform_admin';
  if (isPlatformAdmin) return { isPlatformAdmin: true, isSchoolAdmin: true, isMember: true };

  const userSchoolId = user.data?.school_id || user.school_id || '';
  const appRole = user.data?.app_role || user.app_role || '';

  if (userSchoolId === schoolId && appRole === 'admin') {
    return { isPlatformAdmin: false, isSchoolAdmin: true, isMember: true };
  }

  // Check School owner / SchoolAdmin
  const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = schools[0];
  if (school && school.created_by_id === user.id) {
    return { isPlatformAdmin: false, isSchoolAdmin: true, isMember: true };
  }

  if (userSchoolId === schoolId && (appRole === 'teacher' || appRole === 'parent')) {
    return { isPlatformAdmin: false, isSchoolAdmin: false, isMember: true };
  }

  // Check approved ParentStudentLink for parents across schools
  if (user.email) {
    const links = toArray(
      await svc.entities.ParentStudentLink.filter({
        parent_email: user.email,
        school_id: schoolId,
      }).catch(() => [])
    );
    if (links.length > 0) {
      return { isPlatformAdmin: false, isSchoolAdmin: false, isMember: true };
    }
  }

  return { isPlatformAdmin: false, isSchoolAdmin: false, isMember: false };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();

    // ── 1. Live R2 Storage Sync (ListObjectsV2 on r2/<schoolId>/) ───────────
    if (action === 'sync_storage') {
      const schoolId = String(body.school_id || user.data?.school_id || user.school_id || '').trim();
      if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });

      const access = await resolveUserSchoolAccess(svc, user, schoolId);
      if (!access.isSchoolAdmin && !access.isPlatformAdmin) {
        return Response.json({ error: 'Only school administrators can sync storage usage.' }, { status: 403 });
      }

      const usage = await listSchoolStorageUsage(schoolId);
      await svc.entities.School.update(schoolId, {
        storage_used_bytes: usage.total_bytes,
      }).catch(() => {});

      return Response.json({
        success: true,
        school_id: schoolId,
        storage_used_bytes: usage.total_bytes,
        object_count: usage.object_count,
        breakdown: usage.breakdown,
      });
    }

    // ── 2. Upload any school file to Cloudflare R2 ──────────────────────────
    if (action === 'upload') {
      const schoolId = String(body.school_id || user.data?.school_id || user.school_id || '').trim();
      const rawCategory = String(body.category || 'general').trim().toLowerCase();
      const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'general';
      const fileName = String(body.file_name || 'file.png').trim();
      const rawBase64 = typeof body.file_base64 === 'string' ? body.file_base64 : '';

      if (!schoolId || !rawBase64) {
        return Response.json({ error: 'school_id and file_base64 are required' }, { status: 400 });
      }

      const access = await resolveUserSchoolAccess(svc, user, schoolId);
      if (!access.isMember) {
        return Response.json({ error: 'Not authorized to upload files for this school.' }, { status: 403 });
      }
      // Only school admins can upload branding, staff-docs, or billing-proofs
      if (['branding', 'staff-docs', 'billing-proofs'].includes(category) && !access.isSchoolAdmin) {
        return Response.json({ error: 'Only school administrators can upload this file type.' }, { status: 403 });
      }

      const extFromName = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
      const ext = ALLOWED_EXTS.has(extFromName) ? extFromName : 'png';
      const base64 = rawBase64.includes(',') ? rawBase64.slice(rawBase64.indexOf(',') + 1) : rawBase64;
      const bytes = base64ToBytes(base64);

      if (bytes.length === 0) {
        return Response.json({ error: 'Uploaded file is empty.' }, { status: 400 });
      }
      if (bytes.length > MAX_UPLOAD_BYTES) {
        return Response.json({ error: 'File is too large. Maximum allowed size is 8 MB.' }, { status: 400 });
      }

      if (!access.isPlatformAdmin) {
        const quotaBlocked = await requireSchoolStorageQuota(svc, schoolId, bytes.length);
        if (quotaBlocked) return quotaBlocked;
      }

      const contentType = canonicalMimeForExt(ext);
      const key = buildSchoolFileKey(schoolId, category, ext);
      const uploadUrl = await presignObject(key, 'PUT', 120, contentType);
      const put = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: bytes,
        signal: AbortSignal.timeout(25000),
      });

      if (!put.ok) {
        return Response.json({ error: 'Could not save file to Cloudflare R2. Please try again.' }, { status: 502 });
      }

      await recordSchoolStorageDelta(svc, schoolId, bytes.length);
      const viewUrl = await presignObject(key, 'GET', 300);

      return Response.json({
        key,
        file_url: key,
        view_url: viewUrl,
        size_bytes: bytes.length,
        content_type: contentType,
      });
    }

    // ── 3. Resolve presigned GET URLs (or inline data URLs) for R2 keys ─────
    if (action === 'view_urls') {
      const requested = Array.isArray(body.keys) ? body.keys : body.key ? [body.key] : [];
      const includeData = Boolean(body.include_data);
      const uniqueKeys = [...new Set(requested.map((k: any) => String(k || '').trim()).filter(Boolean))].slice(0, 50);

      const urls: Record<string, string> = {};
      const accessCache = new Map<string, { isPlatformAdmin: boolean; isSchoolAdmin: boolean; isMember: boolean }>();

      for (const key of uniqueKeys) {
        if (!isR2Key(key)) {
          urls[key] = key; // Legacy https:// URL passes straight through
          continue;
        }
        const keySchoolId = schoolIdFromKey(key);
        if (!keySchoolId) continue;

        let access = accessCache.get(keySchoolId);
        if (!access) {
          access = await resolveUserSchoolAccess(svc, user, keySchoolId);
          accessCache.set(keySchoolId, access);
        }
        if (!access.isMember) continue;

        const segment = key.split('/')[2] || '';
        // Restrict staff-docs & billing-proofs to school/platform admins
        if (['staff-docs', 'billing-proofs'].includes(segment) && !access.isSchoolAdmin) {
          continue;
        }

        if (includeData) {
          const dataUrl = await getObjectDataUrl(key, MAX_UPLOAD_BYTES);
          if (dataUrl) urls[key] = dataUrl;
        } else {
          urls[key] = await presignObject(key, 'GET', 300);
        }
      }

      return Response.json({ urls });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Storage service error' }, { status: 500 });
  }
}
