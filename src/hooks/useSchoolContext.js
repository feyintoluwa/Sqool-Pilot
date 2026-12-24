import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { deriveTeacherLevel } from "@/lib/teacherGeofence";
import { resolveActiveTerm } from "@/lib/academicTerm";

const toList = (res) => (Array.isArray(res) ? res : res?.items || []);
const lower = (v) => String(v || "").trim().toLowerCase();

/**
 * Resolves the signed-in user's school (and teacher record for teachers &
 * promoted staff). Uses the server-resolved authorization context as the
 * single source of truth so there are never reload loops or role tug-of-wars.
 */
async function resolveContext(user, authContext) {
  if (!user) {
    return { school: null, teacher: null, teacherLevel: null, adminLevel: "all", isMultiLevel: false };
  }

  let school = null;
  let schoolId = authContext?.school_id || user.school_id || user.data?.school_id || "";

  // 1. Primary lookup by resolved school_id
  if (schoolId) {
    const byId = toList(
      await base44.entities.School.filter({ id: schoolId }).catch(() => [])
    );
    school = byId[0] || null;
  }

  // 2. Fallback lookups only if school_id didn't resolve a school yet
  if (!school) {
    const [byOwner, byAdminEmail, byTeacherUserId, byTeacherEmail] = await Promise.all([
      base44.entities.School.filter({ admin_user_id: user.id }).catch(() => []),
      user.email ? base44.entities.SchoolAdmin.filter({ email: user.email }).catch(() => []) : Promise.resolve([]),
      base44.entities.Teacher.filter({ user_id: user.id }).catch(() => []),
      user.email ? base44.entities.Teacher.filter({ email: user.email }).catch(() => []) : Promise.resolve([]),
    ]);

    school = toList(byOwner)[0] || null;

    if (!school) {
      const subAdminRecord = toList(byAdminEmail).find((r) => r?.school_id && r.status !== "suspended");
      if (subAdminRecord?.school_id) {
        const subSchools = toList(
          await base44.entities.School.filter({ id: subAdminRecord.school_id }).catch(() => [])
        );
        school = subSchools[0] || null;
        if (subAdminRecord.user_id !== user.id) {
          base44.functions.invoke("manageSchoolAdmin", { action: "link_self" }).catch(() => {});
        }
      }
    }

    if (!school) {
      const teacherCandidates = [...toList(byTeacherUserId), ...toList(byTeacherEmail)];
      const activeTeacher = teacherCandidates.find(
        (t) => t?.school_id && !t.is_archived && t.status !== "inactive"
      );
      if (activeTeacher?.school_id) {
        const tSchools = toList(
          await base44.entities.School.filter({ id: activeTeacher.school_id }).catch(() => [])
        );
        school = tSchools[0] || null;
      }
    }
  }

  if (!school) {
    return { school: null, teacher: null, teacherLevel: null, adminLevel: "all", isMultiLevel: false };
  }

  // 3. Load teacher record(s) and classes for this school in parallel
  const [byUserId, byEmail, allClassesRaw] = await Promise.all([
    base44.entities.Teacher.filter({ user_id: user.id }).catch(() => []),
    user.email ? base44.entities.Teacher.filter({ email: user.email }).catch(() => []) : Promise.resolve([]),
    base44.entities.Class.filter(
      { school_id: school.id },
      { limit: 200, fields: ["name", "teacher_id", "teacher_ids", "level"] }
    ).catch(() => []),
  ]);

  const allClasses = toList(allClassesRaw);
  const teacherCandidates = [...toList(byUserId), ...toList(byEmail)];
  const teacher =
    teacherCandidates.find(
      (t) =>
        t?.school_id === school.id &&
        !t.is_archived &&
        t.status !== "inactive" &&
        (t.user_id === user.id || (user.email && lower(t.email) === lower(user.email)))
    ) ||
    teacherCandidates.find((t) => !t?.is_archived && t?.status !== "inactive") ||
    null;

  const teacherLevel = teacher ? teacher.level || deriveTeacherLevel(allClasses, teacher.id) : null;

  // Keep my_class_ids synced silently for teacher RLS (never blocks loading)
  if (teacher) {
    const myClassIds = allClasses
      .filter((c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id))
      .map((c) => c.id);
    const currentIds = JSON.stringify(user.my_class_ids || []);
    if (JSON.stringify(myClassIds) !== currentIds) {
      base44.auth.updateMe({ my_class_ids: myClassIds }).catch(() => {});
    }
  }

  // Determine admin level scope from owner proof / resolved context
  const isOwner =
    authContext?.role === "owner" ||
    Boolean(school.created_by_id && school.created_by_id === user.id);
  const adminLevel = isOwner ? "all" : authContext?.admin_level || "all";

  let isMultiLevel =
    school.school_type === "nursery_primary_secondary" || school.school_type === "both";
  if (!isMultiLevel) {
    const hasPrimary = allClasses.some((c) => c.level === "primary");
    const hasSecondary = allClasses.some((c) => c.level === "secondary");
    if (hasPrimary && hasSecondary) {
      isMultiLevel = true;
    }
  }

  return { school, teacher, teacherLevel, adminLevel, isMultiLevel };
}

/**
 * Returns the current user's school context.
 * For admins/sub-admins: resolves their school and admin level scope.
 * For teachers & promoted staff: resolves their teacher record and linked school.
 * Also exposes the current academic year via a shared React Query key
 * so every page reads from one cache entry.
 */
export function useSchoolContext() {
  const { user: authUser } = useAuth();
  const { context: authContext } = useAuthorization();

  const { data, isLoading } = useQuery({
    queryKey: [
      "school-context",
      authUser?.id,
      authContext?.school_id,
      authContext?.role,
      authContext?.admin_level,
    ],
    queryFn: () => resolveContext(authUser, authContext),
    enabled: !!authUser,
    staleTime: 5 * 60_000,
  });

  const school = data?.school || null;

  const { data: currentYear } = useQuery({
    queryKey: ["current-academic-year", school?.id],
    queryFn: () =>
      base44.entities.AcademicYear
        .filter({ school_id: school.id, is_current: true })
        .then((r) => {
          const list = toList(r);
          return list.find((y) => !y.is_archived) || list[0] || null;
        }),
    enabled: !!school,
  });

  const currentTerm = currentYear ? resolveActiveTerm(currentYear) : null;
  const currentTermValue = currentTerm?.value || "term_1";

  return {
    school,
    teacher: data?.teacher || null,
    teacherLevel: data?.teacherLevel || null,
    adminLevel: data?.adminLevel || "all",
    isMultiLevel: Boolean(
      data?.isMultiLevel ||
        school?.school_type === "nursery_primary_secondary" ||
        school?.school_type === "both"
    ),
    loading: !!authUser && isLoading,
    currentYear,
    currentTerm,
    currentTermValue,
    hasTeacherRole: !!data?.teacher,
  };
}
