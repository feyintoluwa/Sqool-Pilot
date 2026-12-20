import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { requireSchoolLimit } from '../../shared/subscriptionGates.ts';

const PERMISSION_KEYS = [
  'can_manage_teachers',
  'can_manage_students',
  'can_manage_parents',
  'can_manage_fees',
  'can_manage_reports',
  'can_view_finance',
  'can_delete_records',
  'can_manage_admins',
];

const LEVELS = ['all', 'primary', 'secondary'];

// Positions available inside the single School Admin/Management shell.
const SCHOOL_ROLES = ['admin', 'principal', 'vice_principal', 'accountant', 'hr', 'custom_subadmin'];

function cleanSchoolRole(value, fallback) {
  return SCHOOL_ROLES.includes(value) ? value : fallback;
}

function cleanPermissions(input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const key of PERMISSION_KEYS) out[key] = src[key] === true;
  return out;
}

function cleanEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function sameEmail(a, b) {
  return !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
}

function asList(result) {
  return result?.items || result || [];
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    let body = {};
    try { body = await req.json(); } catch { body = {}; }
    const action = typeof body.action === 'string' ? body.action : '';
    const svc = base44.asServiceRole;

    // Link the caller's own invited admin record to their account.
    // Only ever claims a record that matches the caller's own email.
    if (action === 'link_self') {
      const email = cleanEmail(user.email);
      if (!isValidEmail(email)) return Response.json({ linked: false });

      const [byEmail, byPlaceholder] = await Promise.all([
        svc.entities.SchoolAdmin.filter({ email }),
        svc.entities.SchoolAdmin.filter({ user_id: email }),
      ]);
      const mine = asList(byEmail).concat(asList(byPlaceholder))
        .find((r) => sameEmail(r.email, email) && r.user_id !== user.id);
      if (!mine) return Response.json({ linked: false });

      await svc.entities.SchoolAdmin.update(mine.id, { user_id: user.id });
      return Response.json({ linked: true, school_id: mine.school_id });
    }

    const schoolId = typeof body.school_id === 'string' ? body.school_id : '';
    if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });

    const school = asList(await svc.entities.School.filter({ id: schoolId }))[0];
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

    // The school owner is the account the platform recorded as creating the school.
    // Mutable fields like admin_email/admin_user_id are never used as proof.
    let isOwner = !!school.created_by_id && school.created_by_id === user.id;

    // Legacy schools with no recorded creator: trust the original owner record.
    if (!isOwner && !school.created_by_id) {
      const ownerRecords = await svc.entities.SchoolAdmin.filter({ school_id: schoolId, is_owner: true });
      isOwner = asList(ownerRecords).some((r) => sameEmail(r.email, user.email));
    }

    if (!isOwner) {
      return Response.json({ error: 'Only the school owner can manage sub-admins.' }, { status: 403 });
    }

    if (action === 'create') {
      const email = cleanEmail(body.email);
      const fullName = typeof body.full_name === 'string' ? body.full_name.trim().slice(0, 120) : '';
      if (!isValidEmail(email)) return Response.json({ error: 'A valid email address is required.' }, { status: 400 });
      if (!fullName) return Response.json({ error: 'Full name is required.' }, { status: 400 });

      const existing = asList(await svc.entities.SchoolAdmin.filter({ school_id: schoolId }));
      if (existing.some((r) => sameEmail(r.email, email))) {
        return Response.json({ error: 'That email already has admin access to this school.' }, { status: 409 });
      }
      const activeSubAdminCount = existing.filter((r) => !r.is_owner && r.status !== 'removed' && r.status !== 'suspended').length;
      const limitBlocked = await requireSchoolLimit(svc, schoolId, 'subAdmins', activeSubAdminCount, 'Sub-admin accounts');
      if (limitBlocked) return limitBlocked;

      // Promoting an existing staff member links them straight to their account.
      const linkedUserId = typeof body.user_id === 'string' && body.user_id.trim() ? body.user_id.trim() : '';

      const record = await svc.entities.SchoolAdmin.create({
        school_id: schoolId,
        user_id: linkedUserId || email,
        full_name: fullName,
        email,
        created_by: user.id,
        is_owner: false,
        status: 'active',
        title: typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '',
        school_role: cleanSchoolRole(body.school_role, 'custom_subadmin'),
        level: LEVELS.includes(body.level) ? body.level : 'all',
        ...cleanPermissions(body.permissions),
      });

      let invited = false;
      if (!linkedUserId) {
        try {
          await svc.users.inviteUser(email, 'user');
          invited = true;
        } catch {
          invited = false;
        }
      }

      return Response.json({ record, invited });
    }

    const adminId = typeof body.admin_id === 'string' ? body.admin_id : '';
    if (!adminId) return Response.json({ error: 'admin_id is required' }, { status: 400 });

    const target = asList(await svc.entities.SchoolAdmin.filter({ id: adminId, school_id: schoolId }))[0];
    if (!target) return Response.json({ error: 'Admin record not found.' }, { status: 404 });
    if (target.is_owner) return Response.json({ error: "The school owner's access cannot be changed." }, { status: 400 });

    if (action === 'update_permissions') {
      const record = await svc.entities.SchoolAdmin.update(adminId, {
        ...cleanPermissions(body.permissions),
        school_role: cleanSchoolRole(body.school_role, target.school_role || 'custom_subadmin'),
        title: typeof body.title === 'string' ? body.title.trim().slice(0, 60) : target.title || '',
        level: LEVELS.includes(body.level) ? body.level : target.level || 'all',
      });
      return Response.json({ record });
    }

    if (action === 'set_status') {
      const status = body.status === 'suspended' ? 'suspended' : 'active';
      const record = await svc.entities.SchoolAdmin.update(adminId, { status });
      return Response.json({ record });
    }

    if (action === 'remove') {
      await svc.entities.RecycleBin.create({
        school_id: schoolId,
        entity_type: 'SchoolAdmin',
        original_id: target.id,
        snapshot: target,
        display_name: target.full_name || target.email || 'Unknown Admin',
        secondary_info: target.title || target.email || '',
        archived_by: user.id,
        archived_by_name: user.full_name || user.email || 'Unknown',
        archived_by_role: 'admin',
        archived_at: new Date().toISOString(),
        status: 'archived',
      });
      await svc.entities.SchoolAdmin.delete(target.id);
      return Response.json({ removed: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}