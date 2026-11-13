// Server-side school permission checks.
//
// Ownership is proven ONLY by School.created_by_id — the account the platform
// stamped as having created the school. admin_user_id and admin_email on School
// are ordinary, client-writable fields (School update RLS lets any admin in the
// school change them), so they are never accepted as proof of ownership here.
// Anything that destroys school data or grants owner-level financial control
// must go through these helpers.

/**
 * True only for the account that created the school. Invited sub-admins never
 * count as the owner, whatever the mutable admin_user_id / admin_email say.
 */
export async function isSchoolOwner(base44, user, schoolId) {
  if (!user?.id || !schoolId) return false;
  const { items: schools } = await base44.asServiceRole.entities.School.filter(
    { id: schoolId },
    { limit: 1 }
  );
  const school = schools[0] || null;
  if (!school) return false;

  // Server-stamped creator only — fails closed when the record has none.
  return !!school.created_by_id && school.created_by_id === user.id;
}

/** True when this signed-in user may publish report cards for the given school. */
export async function canManageReports(base44, user, schoolId) {
  if (!user) return false;
  // Platform admin (Base44 workspace admin)
  if (user.role === "admin") return true;
  if (user.app_role !== "admin") return false;
  if (!schoolId || user.school_id !== schoolId) return false;

  const { items: schools } = await base44.asServiceRole.entities.School.filter(
    { id: schoolId },
    { limit: 1 }
  );
  const school = schools[0] || null;
  const ownerId = school?.created_by_id;
  if (!ownerId) return false;

  // School owner — proven by the server-recorded creator
  if (ownerId === user.id) return true;

  const { items: adminRows } = await base44.asServiceRole.entities.SchoolAdmin.filter(
    { school_id: schoolId, user_id: user.id, status: "active" },
    { limit: 1 }
  );
  const adminRow = adminRows[0] || null;
  if (!adminRow || adminRow.can_manage_reports !== true) return false;

  // Only a grant stamped by the school's creator carries permissions
  return adminRow.created_by_id === ownerId;
}

/** True when this signed-in user may approve or manage parent links for the given school. */
export async function canManageParents(base44, user, schoolId) {
  if (!user) return false;
  // Platform admin (Base44 workspace admin)
  if (user.role === "admin") return true;
  if (user.app_role !== "admin") return false;
  if (!schoolId || user.school_id !== schoolId) return false;

  const { items: schools } = await base44.asServiceRole.entities.School.filter(
    { id: schoolId },
    { limit: 1 }
  );
  const school = schools[0] || null;
  const ownerId = school?.created_by_id;
  if (!ownerId) return false;

  // School owner — proven by the server-recorded creator
  if (ownerId === user.id) return true;

  const { items: adminRows } = await base44.asServiceRole.entities.SchoolAdmin.filter(
    { school_id: schoolId, user_id: user.id, status: "active" },
    { limit: 1 }
  );
  const adminRow = adminRows[0] || null;
  if (!adminRow || adminRow.can_manage_parents !== true) return false;

  // Only a grant stamped by the school's creator carries permissions
  return adminRow.created_by_id === ownerId;
}

/** True when this signed-in user may manage fees for the given school. */
export async function canManageFees(base44, user, schoolId) {
  if (!user) return false;
  // Platform admin (Base44 workspace admin)
  if (user.role === "admin") return true;
  if (user.app_role !== "admin") return false;
  if (!schoolId || user.school_id !== schoolId) return false;

  const { items: schools } = await base44.asServiceRole.entities.School.filter(
    { id: schoolId },
    { limit: 1 }
  );
  const school = schools[0] || null;
  if (!school) return false;

  const ownerId = school.created_by_id;
  if (!ownerId) return false;

  // School owner — proven by the server-recorded creator, never by admin_user_id
  if (ownerId === user.id) return true;

  const { items: adminRows } = await base44.asServiceRole.entities.SchoolAdmin.filter(
    { school_id: schoolId, user_id: user.id, status: "active" },
    { limit: 1 }
  );
  const adminRow = adminRows[0] || null;
  if (!adminRow || adminRow.can_manage_fees !== true) return false;

  // Only a grant stamped by the school's creator carries permissions
  return adminRow.created_by_id === ownerId;
}