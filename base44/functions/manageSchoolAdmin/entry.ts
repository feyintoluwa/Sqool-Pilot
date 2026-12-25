import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { requireSchoolLimit } from '../../shared/subscriptionGates.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';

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

const PERMISSION_LABELS = {
  can_manage_teachers: 'Manage Teachers',
  can_manage_students: 'Manage Students',
  can_manage_parents: 'Manage Parents',
  can_manage_fees: 'Manage Fees',
  can_manage_reports: 'Manage Reports',
  can_view_finance: 'View Finance',
  can_delete_records: 'Delete Records',
};

const LEVELS = ['all', 'primary', 'secondary'];

// Positions available inside the single School Admin/Management shell.
const SCHOOL_ROLES = ['admin', 'principal', 'vice_principal', 'accountant', 'hr', 'admissions', 'custom_subadmin'];

function resolveOrigin(req, body) {
  const fromBody = typeof body?.app_origin === 'string' ? body.app_origin.trim() : '';
  if (fromBody.startsWith('http://') || fromBody.startsWith('https://')) {
    return fromBody.replace(/\/+$/, '');
  }
  const fromHeader = (req.headers.get('origin') || '').trim();
  if (fromHeader.startsWith('http://') || fromHeader.startsWith('https://')) {
    return fromHeader.replace(/\/+$/, '');
  }
  return 'https://sqoolpilot.com';
}

function buildInviteEmail({ schoolName, fullName, title, permissions, inviteUrl, inviterName }) {
  const enabledLabels = Object.entries(PERMISSION_LABELS)
    .filter(([key]) => permissions?.[key] === true)
    .map(([, label]) => `• ${label}`);
  const permText = enabledLabels.length
    ? enabledLabels.join('\n')
    : '• Basic dashboard access';
  const roleLine = title || 'Sub-Admin';

  return `Hello ${fullName || 'Administrator'},

${inviterName || 'The school owner'} has added you as a ${roleLine} for ${schoolName || 'your school'} on Sqool Pilot.

Your granted permissions:
${permText}

Sign in (or create your account) using this exact email address to activate your access:
${inviteUrl}

If you already have a Sqool Pilot account with this email, simply sign in and you will be connected automatically.

— ${schoolName || 'Sqool Pilot'}`;
}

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

      const origin = resolveOrigin(req, body);
      const inviteUrl = `${origin}/signin?email=${encodeURIComponent(email)}`;
      const cleanedPerms = cleanPermissions(body.permissions);
      let emailSent = false;
      try {
        await svc.integrations.Core.SendEmail({
          to: email,
          subject: `[${school.name || 'Sqool Pilot'}] You've been added as ${record.title || 'Sub-Admin'}`,
          body: buildInviteEmail({
            schoolName: school.name,
            fullName,
            title: record.title || 'Sub-Admin',
            permissions: cleanedPerms,
            inviteUrl,
            inviterName: user.full_name || user.email,
          }),
        });
        emailSent = true;
        await logWorkspaceIntegration(svc, {
          schoolId,
          integrationType: 'send_email',
          feature: 'subadmin_invite_email',
          creditsUsed: 1,
          actorEmail: user.email,
        });
      } catch {
        emailSent = false;
      }

      return Response.json({ record, invited, email_sent: emailSent, invite_url: inviteUrl });
    }

    const adminId = typeof body.admin_id === 'string' ? body.admin_id : '';
    if (!adminId) return Response.json({ error: 'admin_id is required' }, { status: 400 });

    const target = asList(await svc.entities.SchoolAdmin.filter({ id: adminId, school_id: schoolId }))[0];
    if (!target) return Response.json({ error: 'Admin record not found.' }, { status: 404 });
    if (target.is_owner) return Response.json({ error: "The school owner's access cannot be changed." }, { status: 400 });

    if (action === 'resend_invite') {
      const targetEmail = cleanEmail(target.email);
      if (!isValidEmail(targetEmail)) {
        return Response.json({ error: 'This admin does not have a valid email address.' }, { status: 400 });
      }
      const isPending = typeof target.user_id === 'string' && target.user_id.includes('@');
      if (isPending) {
        try {
          await svc.users.inviteUser(targetEmail, 'user');
        } catch {
          // non-fatal — email below still sends
        }
      }
      const origin = resolveOrigin(req, body);
      const inviteUrl = `${origin}/signin?email=${encodeURIComponent(targetEmail)}`;
      let emailSent = false;
      try {
        await svc.integrations.Core.SendEmail({
          to: targetEmail,
          subject: `[${school.name || 'Sqool Pilot'}] Reminder: Activate your ${target.title || 'Sub-Admin'} access`,
          body: buildInviteEmail({
            schoolName: school.name,
            fullName: target.full_name,
            title: target.title || 'Sub-Admin',
            permissions: cleanPermissions(target),
            inviteUrl,
            inviterName: user.full_name || user.email,
          }),
        });
        emailSent = true;
        await logWorkspaceIntegration(svc, {
          schoolId,
          integrationType: 'send_email',
          feature: 'subadmin_invite_email',
          creditsUsed: 1,
          actorEmail: user.email,
        });
      } catch {
        emailSent = false;
      }
      return Response.json({ success: true, email_sent: emailSent, invite_url: inviteUrl });
    }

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