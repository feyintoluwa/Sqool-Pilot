import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { syncParentStudentIds } from '../../shared/parentStudentIds.ts';
import { resolveAuthorizationContext } from '../../shared/authorization.ts';

const toList = (res: any): any[] => (Array.isArray(res) ? res : res?.items || []);

function normalizeInviteCode(raw: string): string {
  const cleaned = String(raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('PAR-')) return cleaned;
  if (/^[A-Z0-9]{6}$/.test(cleaned)) return `PAR-${cleaned}`;
  return cleaned;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const code = normalizeInviteCode(body.code || '');
    if (!code) {
      return Response.json({ error: 'Please enter a valid invite code (e.g. PAR-7K9M2X).' }, { status: 400 });
    }

    const invites = toList(await svc.entities.ParentInviteCode.filter({ code }).catch(() => []));
    const invite = invites[0] || null;
    if (!invite) {
      return Response.json({ error: 'Invite code not found. Double-check the code from your school.' }, { status: 404 });
    }
    if (invite.used) {
      return Response.json({ error: 'This invite code has already been used. Ask the school for a new code if needed.' }, { status: 400 });
    }
    if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
      return Response.json({ error: 'This invite code has expired. Please request a fresh code from the school.' }, { status: 400 });
    }

    const [studentRows, schoolRows] = await Promise.all([
      svc.entities.Student.filter({ id: invite.student_id }).catch(() => []),
      svc.entities.School.filter({ id: invite.school_id }).catch(() => []),
    ]);
    const student = toList(studentRows)[0] || null;
    const school = toList(schoolRows)[0] || null;
    if (!student) {
      return Response.json({ error: 'The student record for this invite code no longer exists.' }, { status: 404 });
    }

    const userEmail = String(user.email || '').toLowerCase().trim();
    const now = new Date().toISOString();
    const relationship = ['Father', 'Mother', 'Guardian'].includes(body.relationship)
      ? body.relationship
      : (invite.relationship || 'Guardian');

    // Create or upgrade ParentStudentLink to approved
    const existingLinks = toList(
      await svc.entities.ParentStudentLink.filter({
        parent_email: userEmail,
        student_id: student.id,
      }).catch(() => [])
    );
    const existing = existingLinks[0] || null;

    if (existing) {
      await svc.entities.ParentStudentLink.update(existing.id, {
        status: 'approved',
        relationship,
        approved_by: invite.created_by ? `invite-code:${invite.created_by}` : 'invite-code',
        approved_at: now,
        link_method: 'invite_code',
      });
    } else {
      await svc.entities.ParentStudentLink.create({
        school_id: student.school_id,
        parent_id: user.id,
        parent_email: userEmail,
        student_id: student.id,
        student_name: student.full_name || invite.student_name || '',
        relationship,
        status: 'approved',
        claimed_self: false,
        approved_by: invite.created_by ? `invite-code:${invite.created_by}` : 'invite-code',
        approved_at: now,
        link_method: 'invite_code',
      });
    }

    // Mark invite code as redeemed
    await svc.entities.ParentInviteCode.update(invite.id, {
      used: true,
      used_by_email: userEmail,
      used_at: now,
    });

    // Ensure user has app_role='parent' and school_id set
    const userPatch: Record<string, any> = {};
    if (!user.app_role) userPatch.app_role = 'parent';
    if (!user.school_id && student.school_id) userPatch.school_id = student.school_id;
    if (Object.keys(userPatch).length > 0) {
      await svc.entities.User.update(user.id, userPatch);
    }

    // Rebuild user.student_ids
    await syncParentStudentIds(base44, { id: user.id, email: userEmail });

    // Force immediate authorization re-resolution so has_linked_children updates
    // right away with no 15-minute cache lag (works for both parents and staff-parents).
    try {
      const { patch } = await resolveAuthorizationContext(base44, user, { force: true });
      if (patch && Object.keys(patch).length > 0) {
        await svc.entities.User.update(user.id, patch);
      }
    } catch {
      // non-fatal
    }

    return Response.json({
      success: true,
      student: {
        id: student.id,
        full_name: student.full_name || invite.student_name || 'Student',
        admission_number: student.admission_number || invite.admission_number || '',
      },
      school: {
        id: student.school_id,
        name: school?.name || '',
      },
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Could not redeem invite code.' }, { status: 500 });
  }
}
