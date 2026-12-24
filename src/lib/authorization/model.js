// Client-side view of the authorization model.
//
// The server (base44/shared/authorization.ts) resolves WHO the account is; this
// file only maps that context onto labels, default permission sets and route
// requirements. It never derives a role on its own.

export const SHELLS = {
  PLATFORM: "platform",
  SCHOOL: "school",
  TEACHER: "teacher",
  PARENT: "parent",
  STUDENT: "student",
};

export const SCHOOL_ROLE_LABELS = {
  owner: "School Owner",
  admin: "Administrator",
  principal: "Principal",
  vice_principal: "Vice Principal",
  accountant: "Accountant",
  hr: "HR Manager",
  admissions: "Admissions Officer",
  custom_subadmin: "Sub-Admin",
  teacher: "Teacher",
  parent: "Parent",
  student: "Student",
  platform_admin: "Platform Admin",
};

// One management shell for every school administrator; the position only
// decides the permission set suggested to the owner when the grant is created.
export const SUBADMIN_ROLE_OPTIONS = [
  {
    value: "principal",
    label: "Principal",
    title: "Principal",
    permissions: [
      "can_manage_students",
      "can_manage_teachers",
      "can_manage_parents",
      "can_manage_fees",
      "can_manage_reports",
      "can_view_finance",
    ],
  },
  {
    value: "vice_principal",
    label: "Vice Principal",
    title: "Vice Principal",
    permissions: [
      "can_manage_students",
      "can_manage_teachers",
      "can_manage_parents",
      "can_manage_reports",
    ],
  },
  {
    value: "accountant",
    label: "Accountant / Bursar",
    title: "Bursar",
    permissions: ["can_manage_students", "can_manage_fees", "can_view_finance"],
  },
  {
    value: "hr",
    label: "HR / Staff Manager",
    title: "HR Manager",
    permissions: ["can_manage_teachers"],
  },
  {
    value: "admissions",
    label: "Admissions / Front Desk",
    title: "Admissions Officer",
    permissions: ["can_manage_students", "can_manage_parents"],
  },
  {
    value: "custom_subadmin",
    label: "Custom Sub-Admin",
    title: "",
    permissions: [],
  },
];

export function defaultPermissionsForRole(role) {
  const option = SUBADMIN_ROLE_OPTIONS.find((item) => item.value === role);
  return option ? option.permissions : [];
}

export function hasPermission(context, permission) {
  if (!context || !permission) return false;
  if (context.account_type === "platform_admin") return true;
  if (context.auth_state !== "active") return false;
  const permissions = context.permissions || [];
  return permissions.includes("*") || permissions.includes(permission);
}

export function isSchoolAdministrator(context) {
  return !!context && context.shell === SHELLS.SCHOOL;
}

// Longest prefix wins. Anything not listed is open to a resolved school user.
const ROUTE_RULES = [
  { path: "/admin/admin-management", ownerOnly: true },
  { path: "/admin/subscription", ownerOnly: true },
  { path: "/admin/refer", ownerOnly: true },
  { path: "/admin/settings", ownerOnly: true },
  { path: "/admin/executive-brief", permission: "can_view_finance" },
  { path: "/admin/ai-usage", permission: "can_manage_teachers" },
  { path: "/admin/teachers", permission: "can_manage_teachers" },
  { path: "/admin/hr", permission: "can_manage_teachers" },
  { path: "/admin/hr/staff-records", permission: "can_manage_teachers" },
  { path: "/admin/hr/timetable", permission: "can_manage_teachers" },
  { path: "/admin/teacher-attendance", permission: "can_manage_teachers" },
  { path: "/admin/teacher-attendance-config", permission: "can_manage_teachers" },
  { path: "/admin/subjects", permission: "can_manage_teachers" },
  { path: "/admin/departments", permission: "can_manage_teachers" },
  { path: "/admin/invite-codes", permission: "can_manage_teachers" },
  { path: "/admin/students", permission: "can_manage_students" },
  { path: "/admin/admissions", permission: "can_manage_students" },
  { path: "/admin/id-cards", permission: "can_manage_students" },
  { path: "/admin/pickup", permission: "can_manage_students" },
  { path: "/admin/classes", permission: "can_manage_students" },
  { path: "/admin/attendance", permission: "can_manage_students" },
  { path: "/admin/grades", permission: "can_manage_reports" },
  { path: "/admin/cbt", permission: "can_manage_reports" },
  { path: "/admin/report-card-settings", permission: "can_manage_reports" },
  { path: "/admin/academic-years", permission: "can_manage_reports" },
  { path: "/admin/fee-structure", permission: "can_manage_fees" },
  { path: "/admin/fee-records", permission: "can_manage_fees" },
  { path: "/admin/parent-links", permission: "can_manage_parents" },
  { path: "/admin/archive", permission: "can_delete_records" },
  { path: "/admin/recycle-bin", permission: "can_delete_records" },
];

function ruleFor(pathname) {
  return ROUTE_RULES.filter((rule) => pathname === rule.path || pathname.startsWith(`${rule.path}/`)).sort(
    (a, b) => b.path.length - a.path.length
  )[0];
}

/**
 * Decides whether the resolved account may open a path.
 * Fails closed whenever the context is missing or unresolved.
 */
export function resolveRouteAccess(context, pathname) {
  if (!context || !context.account_type) return { allowed: false, reason: "unauthenticated" };

  const isPlatformPath = pathname === "/platform" || pathname.startsWith("/platform/");

  if (context.account_type === "platform_admin") {
    return isPlatformPath ? { allowed: true } : { allowed: false, reason: "platform_only" };
  }

  if (isPlatformPath) return { allowed: false, reason: "platform_only" };
  if (context.auth_state !== "active") return { allowed: false, reason: "not_active" };

  const rule = ruleFor(pathname);
  if (!rule) return { allowed: true };
  if (rule.ownerOnly && context.role !== "owner") return { allowed: false, reason: "owner_only" };
  if (rule.permission && !hasPermission(context, rule.permission)) {
    return { allowed: false, reason: "not_granted" };
  }
  return { allowed: true };
}