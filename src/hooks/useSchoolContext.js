import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { deriveTeacherLevel } from "@/lib/teacherGeofence";
import { resolveActiveTerm } from "@/lib/academicTerm";

/**
 * Resolves the signed-in user's school (and teacher record for hybrid admins).
 * Runs once per user, not once per component: the result is cached under a
 * shared React Query key so the many components that call useSchoolContext
 * share one set of lookups instead of each firing their own.
 */
async function resolveContext(user) {
  if (user.app_role === "admin") {
    // Fire the three school-resolution lookups in parallel, then pick the first hit
    const [byId, byOwner, byEmail] = await Promise.all([
      user.school_id ? base44.entities.School.filter({ id: user.school_id }) : Promise.resolve([]),
      base44.entities.School.filter({ admin_user_id: user.id }),
      base44.entities.SchoolAdmin.filter({ email: user.email }),
    ]);

    let s = byId[0] || null;
    if (!s) s = byOwner[0] || null;
    if (!s) {
      const subAdminRecord = byEmail[0];
      if (subAdminRecord?.school_id) {
        const subSchools = await base44.entities.School.filter({ id: subAdminRecord.school_id });
        s = subSchools[0] || null;
        if (subAdminRecord.user_id !== user.id) {
          // Owner-verified link of an invited sub-admin to their account
          await base44.functions.invoke("manageSchoolAdmin", { action: "link_self" }).catch(() => {});
        }
      }
    }

    // Keep school_id on user data in sync
    if (s && user.school_id !== s.id) {
      await base44.functions.invoke("claimAppRole", { role: "admin" });
    }

    let teacher = null;
    let teacherLevel = null;
    let adminLevel = "all";
    let isMultiLevel = s?.school_type === "nursery_primary_secondary";
    if (s) {
      // Ownership comes only from the recorded school creator, never admin_user_id
      const isOwner = !!s.created_by_id && s.created_by_id === user.id;
      const [adminRecords, myTeachers, allClasses] = await Promise.all([
        !isOwner
          ? base44.entities.SchoolAdmin.filter({ school_id: s.id }).then((r) =>
              (r || []).filter((a) => a.status === "active" && (
                a.user_id === user.id ||
                (a.email || "").toLowerCase() === (user.email || "").toLowerCase()
              ))
            )
          : Promise.resolve([{ _placeholder: true }]),
        base44.entities.Teacher.filter({ user_id: user.id }),
        base44.entities.Class.filter({ school_id: s.id }, { limit: 200, fields: ["name", "teacher_id", "teacher_ids", "level"] }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
      ]);
      // Self-demotion safety
      if (!isOwner && adminRecords.length === 0) {
        await base44.functions.invoke("claimAppRole", { role: "teacher" });
        window.location.reload();
        return { school: s, teacher: null, teacherLevel: null, adminLevel: "all", isMultiLevel: false };
      }
      if (!isOwner && adminRecords[0]?.level) {
        adminLevel = adminRecords[0].level;
      }
      const hasPrimary = (allClasses || []).some((c) => c.level === "primary");
      const hasSecondary = (allClasses || []).some((c) => c.level === "secondary");
      if (hasPrimary && hasSecondary) {
        isMultiLevel = true;
      }
      // For hybrid admins: load their active teacher record if they also teach
      const myTeacher = (myTeachers || []).find((t) => !t.is_archived && t.status !== "inactive") || null;
      if (myTeacher) {
        teacher = myTeacher;
        teacherLevel = myTeacher.level || deriveTeacherLevel(allClasses, myTeacher.id);
      }
    }

    return { school: s, teacher, teacherLevel, adminLevel, isMultiLevel };
  }

  if (user.app_role === "teacher") {
    // Find active, non-archived teacher record by user_id first, fallback to email
    let teachers = ((await base44.entities.Teacher.filter({ user_id: user.id })) || []).filter(
      (t) => !t.is_archived && t.status !== "inactive"
    );
    if (teachers.length === 0) {
      teachers = ((await base44.entities.Teacher.filter({ email: user.email })) || []).filter(
        (t) => !t.is_archived && t.status !== "inactive"
      );
    }
    const t = teachers[0] || null;
    if (!t?.school_id) return { school: null, teacher: t, teacherLevel: null };

    // Ensure user data has school_id and teacher_id for RLS
    const needsUpdate = user.school_id !== t.school_id || user.teacher_id !== t.id;
    // Load classes, school, and admin records in parallel (all independent)
    const [allClasses, schools, adminRecords] = await Promise.all([
      base44.entities.Class.filter({ school_id: t.school_id }, { limit: 200, fields: ["name", "teacher_id", "teacher_ids", "level"] }).then(r => r.items),
      base44.entities.School.filter({ id: t.school_id }),
      base44.entities.SchoolAdmin.filter({ user_id: user.id, status: "active" }),
    ]);
    if (needsUpdate) {
      await base44.functions.invoke("claimAppRole", { role: "teacher" });
    }
    // Sync my_class_ids so teacher RLS on Attendance/Student/GradeEntry works
    const myClassIds = allClasses.filter((c) => c.teacher_id === t.id || (c.teacher_ids || []).includes(t.id)).map((c) => c.id);
    const currentIds = JSON.stringify(user.my_class_ids || []);
    if (JSON.stringify(myClassIds) !== currentIds) {
      await base44.auth.updateMe({ my_class_ids: myClassIds });
    }
    // Resolve campus level: explicit teacher.level, else derive from assigned class
    const level = t.level || deriveTeacherLevel(allClasses, t.id);
    // Check if this teacher has been promoted to admin
    if (adminRecords.length > 0) {
      await base44.functions.invoke("claimAppRole", { role: "admin" });
      window.location.reload();
      return { school: null, teacher: t, teacherLevel: level };
    }
    return { school: schools[0] || null, teacher: t, teacherLevel: level };
  }

  return { school: null, teacher: null, teacherLevel: null };
}

/**
 * Returns the current user's school context.
 * For admins: finds/creates their school record.
 * For teachers: finds their teacher record and linked school.
 * Also exposes the current academic year via a shared React Query key
 * so every page reads from one cache entry.
 */
export function useSchoolContext() {
  const { user: authUser } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["school-context", authUser?.id],
    queryFn: () => resolveContext(authUser),
    enabled: !!authUser,
    // The school record and its links change rarely; keeping this cached stops
    // every page navigation from re-running the whole resolution chain.
    staleTime: 5 * 60_000,
  });

  const school = data?.school || null;

  const { data: currentYear } = useQuery({
    queryKey: ["current-academic-year", school?.id],
    queryFn: () =>
      base44.entities.AcademicYear
        .filter({ school_id: school.id, is_current: true })
        .then((r) => {
          const list = Array.isArray(r) ? r : r?.items || [];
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
    isMultiLevel: Boolean(data?.isMultiLevel || school?.school_type === "nursery_primary_secondary"),
    loading: !!authUser && isLoading,
    currentYear,
    currentTerm,
    currentTermValue,
    hasTeacherRole: !!data?.teacher,
  };
}