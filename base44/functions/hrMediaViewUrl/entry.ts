import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isR2Key, presignObject, schoolIdFromKey } from '../../shared/r2Storage.ts';

// Issues short-lived (5 min) Cloudflare R2 presigned GET URLs for private HR
// application & onboarding documents. Only school admins of the owning school,
// teachers viewing their own onboarding uploads, or platform admins may access.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const requested = Array.isArray(body?.keys)
      ? body.keys
      : body?.key
      ? [body.key]
      : [];

    const keys = [...new Set(requested.filter((k: unknown) => typeof k === 'string' && k.trim()))].slice(
      0,
      30
    ) as string[];

    if (keys.length === 0) {
      return Response.json({ urls: {} }, { status: 200 });
    }

    const isPlatformAdmin = user.role === 'admin';
    const appRole = user.data?.app_role || user.app_role;
    const schoolId = user.data?.school_id || user.school_id;
    const isSchoolAdmin = appRole === 'admin' && Boolean(schoolId);

    // Resolve teacher record if the caller is a teacher checking their own onboarding docs
    let ownTeacherId: string | null = null;
    if (!isPlatformAdmin && !isSchoolAdmin) {
      const svc = base44.asServiceRole;
      const byUser = await svc.entities.Teacher.filter({ user_id: user.id }).catch(() => []);
      const match =
        (schoolId && byUser?.find((t: any) => t.school_id === schoolId)) ||
        byUser?.[0] ||
        null;
      if (match) {
        ownTeacherId = match.id;
      } else if (user.email) {
        const byEmail = await svc.entities.Teacher.filter({ email: user.email }).catch(() => []);
        ownTeacherId = byEmail?.[0]?.id || null;
      }
    }

    const urls: Record<string, string> = {};

    for (const key of keys) {
      // Legacy non-R2 https URLs pass through unchanged
      if (!isR2Key(key)) {
        if (/^https?:\/\//i.test(key)) {
          urls[key] = key;
        }
        continue;
      }

      const keySchoolId = schoolIdFromKey(key);
      const parts = key.split('/'); // r2/<schoolId>/<bucketFolder>/<scopeId>/<uuid>.<ext>
      const folder = parts[2] || '';
      const scopeId = parts[3] || '';

      const isAllowedSchoolAdmin =
        isSchoolAdmin &&
        keySchoolId === schoolId &&
        (folder === 'hr-applications' || folder === 'hr-onboarding');

      const isAllowedTeacherSelf =
        Boolean(ownTeacherId) &&
        folder === 'hr-onboarding' &&
        scopeId === ownTeacherId;

      if (!isPlatformAdmin && !isAllowedSchoolAdmin && !isAllowedTeacherSelf) {
        continue;
      }

      urls[key] = await presignObject(key, 'GET', 300);
    }

    return Response.json({ urls }, { status: 200 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not generate file viewing link.' },
      { status: 500 }
    );
  }
}
