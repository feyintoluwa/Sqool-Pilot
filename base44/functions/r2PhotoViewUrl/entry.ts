import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isR2Key, presignObject, schoolIdFromKey } from '../../shared/r2Storage.ts';

// Turns stored teacher photo keys into short-lived viewing links.
// Callers only ever receive links for photos belonging to their own school.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const requested = Array.isArray(body?.keys) ? body.keys : [];
    const keys = [...new Set(requested.filter((k: unknown) => isR2Key(k)))].slice(0, 50) as string[];
    if (keys.length === 0) return Response.json({ urls: {} });

    const isPlatformAdmin = user.role === 'admin';
    const schoolId = user.school_id;
    const urls: Record<string, string> = {};

    for (const key of keys) {
      if (!isPlatformAdmin && (!schoolId || schoolIdFromKey(key) !== schoolId)) continue;
      urls[key] = await presignObject(key, 'GET', 300);
    }

    return Response.json({ urls });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}