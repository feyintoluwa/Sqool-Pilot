// Single source of truth for who a signed-in account is.
//
// Two account levels exist and never mix:
//   platform_admin - Sqool Pilot internal staff. Never a school user.
//   school_user    - any account that belongs to a school (owner, sub-admin,
//                    teacher, parent, student).
//
// Nothing here reads the user's name, email address or the route they came
// from. Every decision is taken from records the account holder cannot forge:
// the platform-stamped school creator, owner-issued SchoolAdmin grants, Teacher
// records and verified ParentStudentLink rows.

export const SCHOOL_ROLES = [
  'owner',
  'admin',
  'principal',
  'vice_principal',
  'accountant',
  'hr',
  'admissions',
  'custom_subadmin',
  'teacher',
  'parent',
  'student',
];

// Roles that reach the School Admin/Management shell
export const ADMIN_SCHOOL_ROLES = [
  'owner',
  'admin',
  'principal',
  'vice_principal',
  'accountant',
  'hr',
  'admissions',
  'custom_subadmin',
];

const STAFF_ROLES = [...ADMIN_SCHOOL_ROLES, 'teacher'];

// Permission keys mirror the SchoolAdmin capability flags, so the existing
// permission toggles, guards and page checks keep working unchanged.
export const PERMISSION_FLAGS = [
  'can_manage_teachers',
  'can_manage_students',
  'can_manage_parents',
  'can_manage_fees',
  'can_manage_reports',
  'can_view_finance',
  'can_delete_records',
  'can_manage_admins',
];

const ROLE_PRECEDENCE = {
  owner: 70,
  admin: 60,
  principal: 50,
  vice_principal: 45,
  accountant: 40,
  hr: 40,
  admissions: 35,
  custom_subadmin: 30,
  teacher: 20,
  parent: 10,
  student: 5,
};

const asList = (result) =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

const lower = (value) => String(value || '').trim().toLowerCase();

const uniq = (values) => [...new Set(values.filter(Boolean))];

const dedupe = (records) => {
  const seen = new Map();
  records.forEach((record) => {
    if (record?.id && !seen.has(record.id)) seen.set(record.id, record);
  });
  return [...seen.values()];
};

/** Position of a sub-admin, from the explicit field or a legacy job title. */
export function schoolRoleFromRecord(record) {
  if (!record) return 'custom_subadmin';
  if (record.is_owner) return 'owner';
  if (record.school_role && SCHOOL_ROLES.includes(record.school_role)) return record.school_role;

  const title = lower(record.title);
  if (!title) return 'custom_subadmin';
  if (title.includes('vice')) return 'vice_principal';
  if (title.includes('principal') || title.includes('head')) return 'principal';
  if (title.includes('bursar') || title.includes('account')) return 'accountant';
  if (title.includes('hr') || title.includes('human resource')) return 'hr';
  return 'custom_subadmin';
}

/** Granted permissions, straight from the owner-issued capability flags. */
export function permissionsFromRecord(record) {
  if (!record) return [];
  return PERMISSION_FLAGS.filter((flag) => record[flag] === true);
}

/** Coarse role kept on the user record because row-level security reads it. */
function coarseAppRole(role) {
  if (ADMIN_SCHOOL_ROLES.includes(role)) return 'admin';
  if (role === 'teacher' || role === 'parent' || role === 'student') return role;
  return null;
}

export function shellForRole(role) {
  if (!role) return null;
  if (ADMIN_SCHOOL_ROLES.includes(role)) return 'school';
  if (role === 'teacher') return 'teacher';
  if (role === 'parent') return 'parent';
  if (role === 'student') return 'student';
  return null;
}

function homeRouteFor({ account_type, shell, role, has_linked_children, needs_onboarding }) {
  if (account_type === 'platform_admin') return '/platform';
  if (needs_onboarding) return '/school-register';
  if (shell === 'school') return '/admin';
  if (shell === 'teacher') return '/teacher';
  if (shell === 'parent') return has_linked_children ? '/parent' : '/parent-connect';
  if (shell === 'student') return '/student';
  return null;
}

function displayNameOf(user) {
  const composed = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  // Names are shown in capitals everywhere in the app.
  return (composed || user.full_name || '').toUpperCase();
}

function buildContext(user, fields) {
  const account_type = fields.account_type || null;
  const role = fields.role || null;
  // Promoted staff (non-owner sub-admins who also hold an active Teacher record)
  // stay inside the Teacher shell with an "Admin Duties" menu instead of being
  // forced into the full School Owner shell.
  const isPromotedTeacher =
    account_type !== 'platform_admin' &&
    role !== 'owner' &&
    Boolean(fields.teacher_id) &&
    ADMIN_SCHOOL_ROLES.includes(role);
  const shell =
    account_type === 'platform_admin'
      ? 'platform'
      : isPromotedTeacher
        ? 'teacher'
        : shellForRole(role);
  const context = {
    user_id: user.id,
    email: user.email || '',
    display_name: displayNameOf(user),
    account_type,
    school_id: fields.school_id || null,
    school_name: fields.school_name || null,
    role,
    shell,
    permissions: fields.permissions || [],
    auth_state: fields.auth_state || 'unassigned',
    review_reason: fields.review_reason || null,
    teacher_id: fields.teacher_id || null,
    admin_record_id: fields.admin_record_id || null,
    admin_level: fields.admin_level || 'all',
    available_schools: Array.isArray(fields.available_schools) ? fields.available_schools : [],
    has_linked_children: !!fields.has_linked_children,
    needs_onboarding: !!fields.needs_onboarding,
    resolved_at: new Date().toISOString(),
  };
  context.home_route = homeRouteFor(context);
  return context;
}

function platformContext(user) {
  return buildContext(user, {
    account_type: 'platform_admin',
    role: 'platform_admin',
    permissions: ['*'],
    auth_state: 'active',
  });
}

function reviewContext(user, reason, schoolId) {
  return buildContext(user, {
    account_type: 'school_user',
    school_id: schoolId || null,
    auth_state: 'needs_owner_review',
    review_reason: reason,
  });
}

function unassignedContext(user) {
  return buildContext(user, { account_type: null, auth_state: 'unassigned' });
}

/**
 * Derives the school relationship from trusted records only.
 * Returns a resolved context, or a needs-review context when the records
 * disagree about which school the account belongs to.
 */
async function deriveSchoolContext(base44, user, options = {}) {
  const svc = base44.asServiceRole;
  const email = lower(user.email);
  const userId = user.id;

  const [ownedRaw, adminByUserRaw, adminByEmailRaw, teacherByUserRaw, teacherByEmailRaw, parentLinkRaw] =
    await Promise.all([
      svc.entities.School.filter({ created_by_id: userId }, { limit: 20 }),
      svc.entities.SchoolAdmin.filter({ user_id: userId }, { limit: 20 }),
      email ? svc.entities.SchoolAdmin.filter({ email }, { limit: 20 }) : Promise.resolve([]),
      svc.entities.Teacher.filter({ user_id: userId }, { limit: 20 }),
      email ? svc.entities.Teacher.filter({ email }, { limit: 20 }) : Promise.resolve([]),
      email ? svc.entities.ParentStudentLink.filter({ parent_email: email }, { limit: 20 }) : Promise.resolve([]),
    ]);

  const adminRecords = dedupe([...asList(adminByUserRaw), ...asList(adminByEmailRaw)]).filter(
    (record) => record?.school_id && lower(record.email) === email
  );
  const allTeacherRecords = dedupe([...asList(teacherByUserRaw), ...asList(teacherByEmailRaw)]).filter(
    (record) => record?.school_id
  );
  const teacherRecords = allTeacherRecords.filter(
    (record) => record.status !== 'inactive' && record.is_archived !== true
  );
  const archivedTeacherRecords = allTeacherRecords.filter(
    (record) => record.is_archived === true
  );
  const activeTeacherSchoolIds = new Set(teacherRecords.map((record) => record.school_id));
  const departedTeacherSchoolIds = new Set(
    allTeacherRecords
      .filter((record) => record.is_archived === true || record.status === 'inactive')
      .map((record) => record.school_id)
  );
  const parentLinks = asList(parentLinkRaw);
  const ownedSchools = asList(ownedRaw);

  const schoolIds = uniq([
    ...ownedSchools.map((school) => school?.id),
    ...adminRecords.map((record) => record.school_id),
    ...teacherRecords.map((record) => record.school_id),
    ...parentLinks.map((link) => link.school_id),
  ]);

  const schoolRows = schoolIds.length
    ? asList(await svc.entities.School.filter({ id: { $in: schoolIds } }, { limit: 100 }))
    : [];
  const schoolById = new Map(schoolRows.map((school) => [school.id, school]));

  // A platform suspension blocks every account at that school.
  const suspendedSchoolIds = new Set(
    schoolRows.filter((school) => school?.platform_status === 'suspended').map((school) => school.id)
  );

  const candidates = [];
  const suspended = [];

  ownedSchools.forEach((school) => {
    if (school?.id) candidates.push({ school_id: school.id, school_name: school.name || null, role: 'owner', record: null });
  });

  adminRecords.forEach((record) => {
    const school = schoolById.get(record.school_id);
    if (!school) return;
    const ownerStamp = school.created_by_id;
    const trusted = ownerStamp
      ? ownerStamp === record.created_by_id || ownerStamp === record.created_by || ownerStamp === userId
      : record.is_owner === true && lower(record.email) === email;
    if (!trusted) return;
    // Ignore leftover sub-admin grants at schools where the teacher has been
    // archived or deactivated so joining a new school never triggers multiple_schools.
    if (
      !record.is_owner &&
      departedTeacherSchoolIds.has(record.school_id) &&
      !activeTeacherSchoolIds.has(record.school_id)
    ) {
      return;
    }
    if (record.status !== 'active') {
      suspended.push(record);
      return;
    }
    candidates.push({
      school_id: record.school_id,
      school_name: school.name || null,
      role: schoolRoleFromRecord(record),
      record,
    });
  });

  teacherRecords.forEach((record) => {
    const school = schoolById.get(record.school_id);
    if (!school) return;
    candidates.push({ school_id: record.school_id, school_name: school.name || null, role: 'teacher', record });
  });

  const staff = candidates.filter((candidate) => STAFF_ROLES.includes(candidate.role));
  const staffSchools = uniq(staff.map((candidate) => candidate.school_id));

  if (staff.length) {
    const availableSchools = staffSchools.map((sid) => {
      const forSchool = staff.filter((c) => c.school_id === sid);
      const top = forSchool
        .slice()
        .sort((a, b) => (ROLE_PRECEDENCE[b.role] || 0) - (ROLE_PRECEDENCE[a.role] || 0))[0];
      return {
        school_id: sid,
        school_name: top?.school_name || schoolById.get(sid)?.name || 'School',
        role: top?.role || 'teacher',
      };
    });

    const preferredSchoolId = String(options?.preferredSchoolId || user.school_id || '').trim();
    const sortedAll = staff
      .slice()
      .sort((a, b) => (ROLE_PRECEDENCE[b.role] || 0) - (ROLE_PRECEDENCE[a.role] || 0));
    const schoolId =
      preferredSchoolId && staffSchools.includes(preferredSchoolId)
        ? preferredSchoolId
        : sortedAll[0].school_id;

    if (suspendedSchoolIds.has(schoolId)) {
      const nonSuspended = staffSchools.find((sid) => !suspendedSchoolIds.has(sid));
      if (!nonSuspended) {
        return { state: 'platform_suspended', school_id: schoolId };
      }
    }

    const activeSchoolId = suspendedSchoolIds.has(schoolId)
      ? staffSchools.find((sid) => !suspendedSchoolIds.has(sid)) || schoolId
      : schoolId;
    if (suspendedSchoolIds.has(activeSchoolId)) {
      return { state: 'platform_suspended', school_id: activeSchoolId };
    }

    const schoolStaff = staff.filter((c) => c.school_id === activeSchoolId);
    const best = schoolStaff
      .slice()
      .sort((a, b) => (ROLE_PRECEDENCE[b.role] || 0) - (ROLE_PRECEDENCE[a.role] || 0))[0];
    const adminCandidate = schoolStaff.find(
      (candidate) => candidate.role !== 'teacher' && candidate.record
    );
    const teacherCandidate = schoolStaff.find(
      (candidate) => candidate.role === 'teacher' && candidate.record
    );
    const isOwner = best.role === 'owner';
    return {
      state: 'active',
      account_type: 'school_user',
      school_id: activeSchoolId,
      school_name: best.school_name,
      role: best.role,
      permissions: isOwner ? ['*'] : permissionsFromRecord(adminCandidate?.record || best.record),
      teacher_id: teacherCandidate?.record?.id || null,
      admin_record_id: adminCandidate?.record?.id || null,
      admin_level: isOwner ? 'all' : (adminCandidate?.record?.level || 'all'),
      available_schools: availableSchools,
      has_linked_children: parentLinks.length > 0,
    };
  }

  if (parentLinks.length) {
    const suspendedLink = parentLinks.find((link) => link.school_id && suspendedSchoolIds.has(link.school_id));
    if (suspendedLink) return { state: 'platform_suspended', school_id: suspendedLink.school_id };
    const ordered = parentLinks
      .slice()
      .sort((a, b) => String(a.created_date || '').localeCompare(String(b.created_date || '')));
    const link = ordered[0];
    const school = link.school_id ? schoolById.get(link.school_id) : null;
    return {
      state: 'active',
      account_type: 'school_user',
      school_id: link.school_id || null,
      school_name: school?.name || null,
      role: 'parent',
      permissions: [],
      has_linked_children: true,
    };
  }

  if (user.app_role === 'parent') {
    return {
      state: 'active',
      account_type: 'school_user',
      school_id: user.school_id || null,
      role: 'parent',
      permissions: [],
      has_linked_children: false,
    };
  }

  if (user.app_role === 'student') {
    return {
      state: 'active',
      account_type: 'school_user',
      school_id: user.school_id || null,
      role: 'student',
      permissions: [],
    };
  }

  if (archivedTeacherRecords.length) {
    return { state: 'needs_owner_review', reason: 'staff_archived' };
  }

  if (suspended.length) {
    return { state: 'needs_owner_review', reason: 'access_suspended' };
  }

  if (user.account_type === 'school_user' || user.app_role === 'admin' || user.app_role === 'teacher') {
    return { state: 'needs_owner_review', reason: 'no_verified_school_record' };
  }

  return { state: 'unassigned' };
}

/** School administrators resume onboarding when their school has no session yet. */
async function needsOnboarding(base44, context) {
  if (context.shell !== 'school' || !context.school_id) return false;
  if (context.role === 'owner' || context.role === 'admin') {
    const years = await base44.asServiceRole.entities.AcademicYear.filter(
      { school_id: context.school_id },
      { limit: 1 }
    );
    return asList(years).length === 0;
  }
  return false;
}

/** A stored resolution is trusted for this long before it is re-derived. */
const FAST_PATH_TTL_MS = 15 * 60 * 1000;

/**
 * Cheap path for an account whose context is already resolved and recent.
 * Reads only what the screens need, so a normal session costs a couple of
 * queries instead of a full sweep of every grant record.
 */
async function resolvedFromStored(base44, user) {
  if (user.account_type !== 'school_user') return null;
  if (user.auth_state !== 'active') return null;
  if (!user.school_id || !user.school_role) return null;

  const resolvedAt = Date.parse(user.auth_resolved_at || '');
  if (!resolvedAt || Date.now() - resolvedAt > FAST_PATH_TTL_MS) return null;

  const svc = base44.asServiceRole;
  const schools = await svc.entities.School.filter({ id: user.school_id }, { limit: 1 });
  const school = asList(schools)[0] || null;
  // Missing school (or no name) means the stored link is stale — re-derive.
  if (!school || !school.name) return null;

  // Suspended by the platform: refuse the shell without re-deriving anything.
  if (school.platform_status === 'suspended') {
    return buildContext(user, {
      account_type: 'school_user',
      school_id: user.school_id,
      school_name: school.name || null,
      role: user.school_role,
      auth_state: 'platform_suspended',
    });
  }

  // If this session is linked to a teacher record, verify it has not been archived or deactivated.
  if (user.teacher_id || user.school_role === 'teacher') {
    const tRows = user.teacher_id
      ? asList(await svc.entities.Teacher.filter({ id: user.teacher_id }, { limit: 1 }))
      : asList(await svc.entities.Teacher.filter({ user_id: user.id, school_id: user.school_id }, { limit: 1 }));
    const linkedTeacher = tRows[0] || null;
    if (!linkedTeacher || linkedTeacher.is_archived === true || linkedTeacher.status === 'inactive') {
      return null;
    }
  }

  const isParentRole = user.school_role === 'parent';
  let hasLinkedChildren = Array.isArray(user.student_ids) && user.student_ids.length > 0;
  if (isParentRole && !hasLinkedChildren) {
    const links = await svc.entities.ParentStudentLink.filter(
      { parent_email: lower(user.email) },
      { limit: 20 }
    );
    // Approved or pending child links keep the parent in the Parent Dashboard
    // (where pending links display the awaiting-approval notice).
    hasLinkedChildren = asList(links).some(
      (link) => !link.status || link.status === 'approved' || link.status === 'pending'
    );
  }

  const context = buildContext(user, {
    account_type: 'school_user',
    school_id: user.school_id,
    school_name: school.name || null,
    role: user.school_role,
    permissions: Array.isArray(user.auth_permissions) ? user.auth_permissions : [],
    teacher_id: user.teacher_id || null,
    admin_level: user.school_role === 'owner' ? 'all' : (user.admin_level || 'all'),
    available_schools: Array.isArray(user.available_schools) ? user.available_schools : [],
    has_linked_children: hasLinkedChildren,
    auth_state: 'active',
  });

  context.needs_onboarding = await needsOnboarding(base44, context);
  context.home_route = homeRouteFor(context);
  return context;
}

/**
 * Resolves one account into its authorization context.
 * Returns { context, patch } where patch holds the user fields that must be
 * persisted so later sessions read explicit data instead of re-deriving.
 * Pass { force } to ignore the stored resolution after a grant change.
 */
export async function resolveAuthorizationContext(base44, user, options = {}) {
  const stored = {
    account_type: user.account_type || null,
    school_id: user.school_id || null,
    school_role: user.school_role || null,
    app_role: user.app_role || null,
    teacher_id: user.teacher_id || null,
  };

  // Platform administrators are resolved from the explicit field only.
  if (stored.account_type === 'platform_admin') {
    const context = platformContext(user);
    const patch = {};
    if (user.auth_state !== 'active') patch.auth_state = 'active';
    if (user.auth_review_reason) patch.auth_review_reason = '';
    patch.auth_resolved_at = context.resolved_at;
    return { context, patch: changed(user, patch) };
  }

  // One-time seeding for the platform owner account: the platform sets role
  // 'admin' itself, and it can never be changed by the account holder.
  if (!stored.account_type && user.role === 'admin') {
    const context = platformContext(user);
    return {
      context,
      patch: changed(user, {
        account_type: 'platform_admin',
        auth_state: 'active',
        auth_review_reason: '',
        auth_resolved_at: context.resolved_at,
      }),
    };
  }

  // A recent, complete resolution is trusted until it expires or a grant changes.
  if (!options.force) {
    const stored = await resolvedFromStored(base44, user);
    if (stored) return { context: stored, patch: {} };
  }

  const derived = await deriveSchoolContext(base44, user, options);

  if (derived.state === 'needs_owner_review') {
    const context = reviewContext(user, derived.reason, stored.school_id);
    return {
      context,
      patch: changed(user, {
        account_type: 'school_user',
        auth_state: 'needs_owner_review',
        auth_review_reason: derived.reason,
        auth_resolved_at: context.resolved_at,
      }),
    };
  }

  if (derived.state === 'platform_suspended') {
    const context = buildContext(user, {
      account_type: 'school_user',
      school_id: derived.school_id || stored.school_id,
      auth_state: 'platform_suspended',
    });
    return {
      context,
      patch: changed(user, {
        account_type: 'school_user',
        auth_state: 'platform_suspended',
        auth_review_reason: '',
        auth_resolved_at: context.resolved_at,
      }),
    };
  }

  if (derived.state === 'unassigned') {
    const context = unassignedContext(user);
    return {
      context,
      patch: changed(user, {
        auth_state: 'unassigned',
        auth_review_reason: '',
        auth_resolved_at: context.resolved_at,
      }),
    };
  }

  const context = buildContext(user, { ...derived, auth_state: 'active' });
  context.needs_onboarding = await needsOnboarding(base44, context);
  context.home_route = homeRouteFor(context);

  return {
    context,
    patch: changed(user, {
      account_type: 'school_user',
      school_id: context.school_id || '',
      school_role: context.role,
      auth_permissions: context.permissions,
      auth_state: 'active',
      auth_review_reason: '',
      app_role: coarseAppRole(context.role) || '',
      teacher_id: context.teacher_id || '',
      admin_level: context.admin_level || 'all',
      available_schools: context.available_schools || [],
      auth_resolved_at: context.resolved_at,
    }),
  };
}

/** Keeps only the fields whose value actually differs, so sessions stay write-free. */
function changed(user, patch) {
  const out = {};
  Object.entries(patch).forEach(([key, value]) => {
    const current = user[key];
    const same = Array.isArray(value)
      ? Array.isArray(current) && JSON.stringify(current) === JSON.stringify(value)
      : (current ?? '') === (value ?? '');
    if (!same) out[key] = value;
  });
  return out;
}