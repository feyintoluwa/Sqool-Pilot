// Server-side school permission checks.
//
// Ownership is proven ONLY by School.created_by_id — the account the platform
// stamped as having created the school. admin_user_id and admin_email on School
// are ordinary, client-writable fields (School update RLS lets any admin in the
// school change them), so they are never accepted as proof of ownership here.
// Anything that destroys school data or grants owner-level financial control
// must go through these helpers.

const toList = (result: any): any[] =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

const lower = (value: any): string => String(value || "").trim().toLowerCase();

/**
 * True only for the account that created the school. Invited sub-admins never
 * count as the owner, whatever the mutable admin_user_id / admin_email say.
 */
export async function isSchoolOwner(base44: any, user: any, schoolId: string): Promise<boolean> {
  if (!user?.id || !schoolId) return false;
  const schools = toList(
    await base44.asServiceRole.entities.School.filter({ id: schoolId }, { limit: 1 })
  );
  const school = schools[0] || null;
  if (!school) return false;

  // Server-stamped creator only — fails closed when the record has none.
  return !!school.created_by_id && school.created_by_id === user.id;
}

/**
 * Unified server-side permission check for school owners and sub-admins.
 *
 * - Platform admins (user.role === "admin") always pass.
 * - The school owner (School.created_by_id === user.id) always passes.
 * - Active sub-admins pass when their owner-stamped SchoolAdmin row has
 *   `[permissionKey] === true`.
 */
export async function hasSchoolPermission(
  base44: any,
  user: any,
  schoolId: string,
  permissionKey: string
): Promise<boolean> {
  if (!user || !schoolId || !permissionKey) return false;
  // Platform admin (Base44 workspace admin)
  if (user.role === "admin") return true;

  const svc = base44.asServiceRole || base44;
  const schools = toList(await svc.entities.School.filter({ id: schoolId }, { limit: 1 }));
  const school = schools[0] || null;
  if (!school) return false;

  const ownerId = school.created_by_id || "";
  // School owner — proven by the server-recorded creator
  if (ownerId && ownerId === user.id) return true;

  const appRole = user.app_role || user.data?.app_role || "";
  const userSchoolId = user.school_id || user.data?.school_id || "";
  if (appRole && appRole !== "admin") return false;
  if (userSchoolId && userSchoolId !== schoolId) {
    // Still allow if user explicitly holds an active SchoolAdmin grant for this school
    // (handled below).
  }

  const adminRows = toList(
    await svc.entities.SchoolAdmin.filter(
      { school_id: schoolId, status: "active" },
      { limit: 200 }
    ).catch(() => [])
  );
  const userEmail = lower(user.email);
  const adminRow =
    adminRows.find(
      (row: any) =>
        (user.id && row.user_id === user.id) ||
        (userEmail && lower(row.email) === userEmail)
    ) || null;

  if (!adminRow || adminRow.status !== "active") return false;
  if (adminRow.is_owner === true) {
    // Only honor is_owner flag on legacy schools with no created_by_id, or if stamped by owner
    if (!ownerId || adminRow.created_by_id === ownerId || adminRow.created_by === ownerId) {
      return true;
    }
    return false;
  }

  if (adminRow[permissionKey] !== true) return false;

  // Only a grant stamped by the school's creator carries permissions
  if (ownerId) {
    return adminRow.created_by_id === ownerId || adminRow.created_by === ownerId;
  }
  // Legacy school without created_by_id
  return true;
}

/**
 * Guard helper that returns a 403 Response when the caller lacks `permissionKey`,
 * or `null` when allowed.
 */
export async function requireSchoolPermission(
  base44: any,
  user: any,
  schoolId: string,
  permissionKey: string,
  label = "this action"
): Promise<Response | null> {
  const allowed = await hasSchoolPermission(base44, user, schoolId, permissionKey);
  if (allowed) return null;
  return Response.json(
    {
      error: `You do not have permission to access ${label}. Ask your school owner to update your permissions.`,
      code: "permission_denied",
      required_permission: permissionKey,
    },
    { status: 403 }
  );
}

/** True when this signed-in user may publish report cards for the given school. */
export async function canManageReports(base44: any, user: any, schoolId: string): Promise<boolean> {
  return hasSchoolPermission(base44, user, schoolId, "can_manage_reports");
}

/** True when this signed-in user may approve or manage parent links for the given school. */
export async function canManageParents(base44: any, user: any, schoolId: string): Promise<boolean> {
  return hasSchoolPermission(base44, user, schoolId, "can_manage_parents");
}

/** True when this signed-in user may manage fees for the given school. */
export async function canManageFees(base44: any, user: any, schoolId: string): Promise<boolean> {
  return hasSchoolPermission(base44, user, schoolId, "can_manage_fees");
}
