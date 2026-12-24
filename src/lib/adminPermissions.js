// Shared rules for school sub-admin access.
//
// Ownership always comes from the School record (who created the school), never
// from a flag another record could set. Permission grants are only trusted when
// the grant record was stamped by the school owner.

/**
 * The school owner is ONLY the account the platform stamped as having created
 * the school (School.created_by_id). admin_user_id and admin_email are ordinary
 * fields a user can edit, so they never prove ownership. Fails closed when the
 * school has no recorded creator.
 */
export function resolveIsSchoolOwner(school, adminRecord, user) {
  if (!school || !user?.id) return false;
  return !!school.created_by_id && school.created_by_id === user.id;
}

/**
 * Only grants stamped by the school's creator carry permissions. Returns the
 * record when it is trustworthy, otherwise null so the app grants nothing.
 */
export function isTrustedAdminRecord(record, school) {
  if (!record) return null;
  const ownerId = school?.created_by_id;
  if (!ownerId) return null;
  return record.created_by_id === ownerId ? record : null;
}

/** A record that has been created but whose person has no linked account yet. */
export function isPendingAdmin(record) {
  return !!record && typeof record.user_id === "string" && record.user_id.includes("@");
}

// Which permission each admin area requires. Areas absent from this map stay
// open to every admin.
export const ADMIN_ROUTE_PERMISSIONS = {
  "/admin/executive-brief": { perm: "can_view_finance" },
  "/admin/ai-usage": { perm: "can_manage_teachers" },
  "/admin/teachers": { perm: "can_manage_teachers" },
  "/admin/hr": { perm: "can_manage_teachers" },
  "/admin/hr/staff-records": { perm: "can_manage_teachers" },
  "/admin/hr/timetable": { perm: "can_manage_teachers" },
  "/admin/teacher-attendance": { perm: "can_manage_teachers" },
  "/admin/teacher-attendance-config": { perm: "can_manage_teachers" },
  "/admin/subjects": { perm: "can_manage_teachers" },
  "/admin/departments": { perm: "can_manage_teachers" },
  "/admin/invite-codes": { perm: "can_manage_teachers" },
  "/admin/students": { perm: "can_manage_students" },
  "/admin/admissions": { perm: "can_manage_students" },
  "/admin/id-cards": { perm: "can_manage_students" },
  "/admin/pickup": { perm: "can_manage_students" },
  "/admin/classes": { perm: "can_manage_students" },
  "/admin/attendance": { perm: "can_manage_students" },
  "/admin/grades": { perm: "can_manage_reports" },
  "/admin/cbt": { perm: "can_manage_reports" },
  "/admin/report-card-settings": { perm: "can_manage_reports" },
  "/admin/academic-years": { perm: "can_manage_reports" },
  "/admin/fee-structure": { perm: "can_manage_fees" },
  "/admin/fee-records": { perm: "can_manage_fees" },
  "/admin/parent-links": { perm: "can_manage_parents" },
  "/admin/archive": { perm: "can_delete_records" },
  "/admin/recycle-bin": { perm: "can_delete_records" },
  "/admin/admin-management": { ownerOnly: true },
  "/admin/subscription": { ownerOnly: true },
  "/admin/refer": { ownerOnly: true },
  "/admin/settings": { ownerOnly: true },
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