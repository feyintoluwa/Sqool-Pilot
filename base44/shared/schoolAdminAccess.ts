// Server-side school permission checks.
//
// Mirrors the app's client rules in src/lib/adminPermissions.js: the school owner
// is the account that created the school (or the recorded admin_user_id), and an
// admin's permission grants only count when the grant was issued by the owner.

function sameEmail(a, b) {
  return !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
}

/**
 * True only for the account that owns the school — the creator or the recorded
 * admin_user_id / admin_email. Invited sub-admins never count as the owner.
 */
export async function isSchoolOwner(base44, user, schoolId) {
  if (!user || !schoolId) return false;
  const { items: schools } = await base44.asServiceRole.entities.School.filter(
    { id: schoolId },
    { limit: 1 }
  );
  const school = schools[0] || null;
  if (!school) return false;

  const ownerId = school.admin_user_id;
  if (school.created_by_id === user.id || ownerId === user.id) return true;
  if (!ownerId && sameEmail(school.admin_email, user.email)) return true;
  return false;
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

  const ownerId = school.admin_user_id;
  const ownerEmail = school.admin_email;

  // School owner — trusted from the School record itself
  if (school.created_by_id === user.id || ownerId === user.id) return true;
  if (!ownerId && sameEmail(ownerEmail, user.email)) return true;

  const { items: adminRows } = await base44.asServiceRole.entities.SchoolAdmin.filter(
    { school_id: schoolId, user_id: user.id, status: "active" },
    { limit: 1 }
  );
  const adminRow = adminRows[0] || null;
  if (!adminRow || adminRow.can_manage_fees !== true) return false;

  // Only an owner-issued grant carries permissions
  if (ownerId) return adminRow.created_by_id === ownerId;
  if (ownerEmail) return sameEmail(adminRow.created_by, ownerEmail);
  return true;
}