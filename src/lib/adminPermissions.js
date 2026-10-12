// Shared rules for school sub-admin access.
//
// Ownership always comes from the School record (who created the school), never
// from a flag another record could set. Permission grants are only trusted when
// the grant record was stamped by the school owner.

function sameEmail(a, b) {
  return !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
}

/**
 * The school owner is the account that created the school.
 * Falls back to the original owner record for legacy schools with no
 * admin_user_id stored.
 */
export function resolveIsSchoolOwner(school, adminRecord, user) {
  if (!school || !user) return false;
  if (school.admin_user_id && school.admin_user_id === user.id) return true;
  if (school.admin_email && sameEmail(school.admin_email, user.email)) return true;
  if (!school.admin_user_id && adminRecord?.is_owner === true) return true;
  return false;
}

/**
 * Only owner-issued admin records carry permissions. Returns the record when it
 * is trustworthy, otherwise null so the app grants nothing.
 */
export function isTrustedAdminRecord(record, school) {
  if (!record) return null;
  const ownerId = school?.admin_user_id;
  const ownerEmail = school?.admin_email;
  if (!ownerId && !ownerEmail) return record;
  // created_by_id is the creator's account id; created_by is their email
  if (record.created_by_id && ownerId) return record.created_by_id === ownerId ? record : null;
  if (record.created_by && ownerEmail) return sameEmail(record.created_by, ownerEmail) ? record : null;
  return record;
}

/** A record that has been created but whose person has no linked account yet. */
export function isPendingAdmin(record) {
  return !!record && typeof record.user_id === "string" && record.user_id.includes("@");
}

// Which permission each admin area requires. Areas absent from this map stay
// open to every admin.
export const ADMIN_ROUTE_PERMISSIONS = {
  "/admin/teachers": { perm: "can_manage_teachers" },
  "/admin/teacher-attendance": { perm: "can_manage_teachers" },
  "/admin/teacher-attendance-config": { perm: "can_manage_teachers" },
  "/admin/subjects": { perm: "can_manage_teachers" },
  "/admin/invite-codes": { perm: "can_manage_teachers" },
  "/admin/students": { perm: "can_manage_students" },
  "/admin/classes": { perm: "can_manage_students" },
  "/admin/attendance": { perm: "can_manage_students" },
  "/admin/grades": { perm: "can_manage_reports" },
  "/admin/academic-years": { perm: "can_manage_reports" },
  "/admin/fee-structure": { perm: "can_manage_fees" },
  "/admin/fee-records": { perm: "can_manage_fees" },
  "/admin/parent-links": { perm: "can_manage_parents" },
  "/admin/recycle-bin": { perm: "can_delete_records" },
  "/admin/admin-management": { ownerOnly: true },
  "/admin/subscription": { ownerOnly: true },
  "/admin/platform-subscriptions": { platformOnly: true },
  "/admin/referrals": { platformOnly: true },
};

/**
 * Decides whether the current admin may open a given admin route.
 */
export function resolveAdminAccess(pathname, { isSchoolOwner, isPlatformOwner, adminRecord }) {
  const rule = Object.keys(ADMIN_ROUTE_PERMISSIONS)
    .filter((path) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0];

  if (!rule) return { allowed: true };
  const { perm, ownerOnly, platformOnly } = ADMIN_ROUTE_PERMISSIONS[rule];

  if (platformOnly) return isPlatformOwner ? { allowed: true } : { allowed: false, reason: "platform_only" };
  if (isSchoolOwner) return { allowed: true };
  if (ownerOnly) return { allowed: false, reason: "owner_only" };
  if (perm) {
    const granted = !!adminRecord && adminRecord.status !== "suspended" && adminRecord[perm] === true;
    return granted ? { allowed: true } : { allowed: false, reason: "not_granted" };
  }
  return { allowed: true };
}