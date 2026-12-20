import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';

const ALLOWED_DURATION_HOURS = new Set([24, 168, 720]); // 24h, 7d, 30d

function toArray(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(32); // 256 bits of cryptographic entropy
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function verifySchoolAdmin(svc: any, schoolId: string, user: any): Promise<{ ok: boolean; school: any }> {
  const rows = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = rows[0] || null;
  if (!school) return { ok: false, school: null };

  if (user.role === 'admin') return { ok: true, school };
  if (school.created_by_id && school.created_by_id === user.id) return { ok: true, school };

  const userEmail = String(user.email || '').trim().toLowerCase();
  if (school.owner_email && String(school.owner_email).trim().toLowerCase() === userEmail) {
    return { ok: true, school };
  }

  const userAppRole = user.app_role || user.data?.app_role;
  const userSchoolId = user.school_id || user.data?.school_id;
  if (userAppRole === 'admin' && userSchoolId === school.id) {
    return { ok: true, school };
  }

  const adminRecords = toArray(
    await svc.entities.SchoolAdmin.filter({ school_id: school.id, status: 'active' }).catch(() => [])
  );
  const isListedAdmin = adminRecords.some(
    (r: any) =>
      r.user_id === user.id ||
      (userEmail && String(r.email || '').trim().toLowerCase() === userEmail)
  );
  return { ok: isListedAdmin, school };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();
    const schoolId = String(body.school_id || user.school_id || user.data?.school_id || '').trim();

    if (!schoolId) {
      return Response.json({ error: 'school_id is required' }, { status: 400 });
    }

    const { ok, school } = await verifySchoolAdmin(svc, schoolId, user);
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });
    if (!ok) {
      return Response.json(
        { error: 'Only authorized school administrators can manage teacher registration links.' },
        { status: 403 }
      );
    }

    const actorLabel = String(user.full_name || user.email || user.id || 'School Admin').trim();
    const now = new Date();
    const nowIso = now.toISOString();

    if (action === 'generate') {
      const blocked = await requireSchoolFeature(svc, school.id, 'tempTeacherInviteLinks', 'Temporary teacher registration links');
      if (blocked) return blocked;
      const requestedHours = Number(body.duration_hours);
      const durationHours = ALLOWED_DURATION_HOURS.has(requestedHours) ? requestedHours : 168;
      const teacherName = String(body.teacher_name || '').trim().slice(0, 120);
      const label = String(body.label || '').trim().slice(0, 120);
      const expiresAtIso = new Date(now.getTime() + durationHours * 3600_000).toISOString();

      // Fetch any existing unused, unrevoked temporary links for this school before creating the new one
      const existingAll = toArray(
        await svc.entities.InvitationCode.filter({ school_id: school.id }).catch(() => [])
      );
      const previousActiveLinks = existingAll.filter(
        (c: any) => c.invitation_type === 'link' && !c.used && !c.revoked
      );

      // Step 1: Revoke all previous unused temporary links first so we never have overlapping active links.
      // If revoking fails, abort cleanly before creating a new link.
      let revokedCount = 0;
      for (const prev of previousActiveLinks) {
        try {
          await svc.entities.InvitationCode.update(prev.id, {
            revoked: true,
            revoked_at: nowIso,
            revoked_by: actorLabel,
          });
          revokedCount += 1;
        } catch (err: any) {
          return Response.json(
            {
              error:
                'Could not revoke the previous temporary registration link. No new link was created; please try again.',
            },
            { status: 500 }
          );
        }
      }

      // Step 2: Generate a cryptographically unpredictable 256-bit URL-safe token on the server
      const token = generateSecureToken();
      let created: any;
      try {
        created = await svc.entities.InvitationCode.create({
          code: token,
          school_id: school.id,
          school_username: school.username || school.id,
          role: 'teacher',
          invitation_type: 'link',
          teacher_name: teacherName || undefined,
          label: label || undefined,
          expires_at: expiresAtIso,
          used: false,
          revoked: false,
          created_by: actorLabel,
        });
      } catch (err: any) {
        return Response.json(
          { error: err?.message || 'Could not create teacher registration link. Please try again.' },
          { status: 500 }
        );
      }

      // Step 3: Guard against concurrent/duplicate link generation (e.g. double-click).
      // Ensure no other unused, unrevoked temporary link exists besides this one.
      try {
        const afterAll = toArray(
          await svc.entities.InvitationCode.filter({ school_id: school.id }).catch(() => [])
        );
        const overlapping = afterAll.filter(
          (c: any) =>
            c.id !== created.id && c.invitation_type === 'link' && !c.used && !c.revoked
        );
        for (const other of overlapping) {
          await svc.entities.InvitationCode.update(other.id, {
            revoked: true,
            revoked_at: nowIso,
            revoked_by: actorLabel,
          });
          revokedCount += 1;
        }
      } catch (_err) {
        // Roll back the newly created link so we never leave overlapping valid links behind
        await svc.entities.InvitationCode.update(created.id, {
          revoked: true,
          revoked_at: nowIso,
          revoked_by: 'System rollback',
        }).catch(() => {});
        return Response.json(
          {
            error:
              'Could not guarantee single active registration link. The new link was rolled back; please try again.',
          },
          { status: 500 }
        );
      }

      await svc.entities.AuditLog.create({
        school_id: school.id,
        actor_email: user.email || '',
        action: 'generate_teacher_invite_link',
        entity_type: 'InvitationCode',
        entity_id: created.id,
        details: `Generated temporary teacher registration link valid for ${durationHours}h (expires ${expiresAtIso})${
          revokedCount > 0 ? `; revoked ${revokedCount} previous unused link(s)` : ''
        }`,
      }).catch(() => {});

      return Response.json({
        success: true,
        invitation: created,
        revoked_previous_count: revokedCount,
      });
    }

    if (action === 'revoke') {
      const invitationId = String(body.invitation_id || '').trim();
      if (!invitationId) {
        return Response.json({ error: 'invitation_id is required' }, { status: 400 });
      }

      const rows = toArray(
        await svc.entities.InvitationCode.filter({ id: invitationId, school_id: school.id }).catch(
          () => []
        )
      );
      const record = rows[0];
      if (!record || record.invitation_type !== 'link') {
        return Response.json({ error: 'Temporary registration link not found' }, { status: 404 });
      }
      if (record.used) {
        return Response.json(
          { error: 'This registration link has already been used and cannot be revoked.' },
          { status: 409 }
        );
      }
      if (record.revoked) {
        return Response.json({ success: true, already_revoked: true, invitation: record });
      }

      const updated = await svc.entities.InvitationCode.update(record.id, {
        revoked: true,
        revoked_at: nowIso,
        revoked_by: actorLabel,
      });

      await svc.entities.AuditLog.create({
        school_id: school.id,
        actor_email: user.email || '',
        action: 'revoke_teacher_invite_link',
        entity_type: 'InvitationCode',
        entity_id: record.id,
        details: `Revoked temporary teacher registration link`,
      }).catch(() => {});

      return Response.json({ success: true, invitation: updated });
    }

    return Response.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Internal server error' }, { status: 500 });
  }
}
