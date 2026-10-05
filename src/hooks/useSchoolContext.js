import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { deriveTeacherLevel } from "@/lib/teacherGeofence";

/**
 * Returns the current user's school context.
 * For admins: finds/creates their school record.
 * For teachers: finds their teacher record and linked school.
 * Also exposes the current academic year via a shared React Query key
 * so every page reads from one cache entry.
 */
export function useSchoolContext() {
  const [school, setSchool] = useState(null);
  const [teacher, setTeacher] = useState(null);
  const [teacherLevel, setTeacherLevel] = useState(null);
  const [loading, setLoading] = useState(true);

  const { data: currentYear } = useQuery({
    queryKey: ["current-academic-year", school?.id],
    queryFn: () =>
      base44.entities.AcademicYear
        .filter({ school_id: school.id, is_current: true })
        .then((r) => r[0] || null),
    enabled: !!school,
  });

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      if (!user) { setLoading(false); return; }

      if (user.app_role === "admin") {
        let s = null;

        // 1. Prioritize the stored school_id (most reliable source of truth)
        if (user.school_id) {
          const byId = await base44.entities.School.filter({ id: user.school_id });
          s = byId[0] || null;
        }

        // 2. Fallback: owner (admin_user_id match)
        if (!s) {
          const schools = await base44.entities.School.filter({ admin_user_id: user.id });
          s = schools[0] || null;
        }

        // 3. Fallback: sub-admin (match by email in SchoolAdmin)
        if (!s) {
          const adminRecords = await base44.entities.SchoolAdmin.filter({ email: user.email });
          const subAdminRecord = adminRecords[0];
          if (subAdminRecord?.school_id) {
            const subSchools = await base44.entities.School.filter({ id: subAdminRecord.school_id });
            s = subSchools[0] || null;
            // Update sub-admin user_id if not yet set
            if (subAdminRecord.user_id !== user.id) {
              await base44.entities.SchoolAdmin.update(subAdminRecord.id, { user_id: user.id });
            }
          }
        }

        setSchool(s);
        // Keep school_id on user data in sync
        if (s && user.school_id !== s.id) {
          await base44.auth.updateMe({ school_id: s.id });
        }
        // Self-demotion safety: if not the school owner and no active admin record, demote to teacher
        if (s && s.admin_user_id !== user.id) {
          const adminRecords = await base44.entities.SchoolAdmin.filter({ user_id: user.id, status: "active" });
          if (adminRecords.length === 0) {
            await base44.auth.updateMe({ app_role: "teacher" });
            window.location.reload();
            return;
          }
        }
        // For hybrid admins: load their teacher record if they also teach
        if (s) {
          const myTeachers = await base44.entities.Teacher.filter({ user_id: user.id });
          const myTeacher = myTeachers[0] || null;
          if (myTeacher) {
            setTeacher(myTeacher);
            const allClasses = await base44.entities.Class.filter({ school_id: s.id });
            const level = myTeacher.level || deriveTeacherLevel(allClasses, myTeacher.id);
            setTeacherLevel(level);
          }
        }
      } else if (user.app_role === "teacher") {
        // Find teacher record by user_id first, fallback to email
        let teachers = await base44.entities.Teacher.filter({ user_id: user.id });
        if (teachers.length === 0) {
          teachers = await base44.entities.Teacher.filter({ email: user.email });
        }
        const t = teachers[0] || null;
        setTeacher(t);
        if (t?.school_id) {
          // Ensure user data has school_id and teacher_id for RLS
          const needsUpdate = user.school_id !== t.school_id || user.teacher_id !== t.id;
          if (needsUpdate) {
            await base44.auth.updateMe({ school_id: t.school_id, teacher_id: t.id });
          }
          // Sync my_class_ids so teacher RLS on Attendance/Student/GradeEntry works
          const allClasses = await base44.entities.Class.filter({ school_id: t.school_id });
          const myClassIds = allClasses.filter((c) => c.teacher_id === t.id || (c.teacher_ids || []).includes(t.id)).map((c) => c.id);
          const currentIds = JSON.stringify(user.my_class_ids || []);
          if (JSON.stringify(myClassIds) !== currentIds) {
            await base44.auth.updateMe({ my_class_ids: myClassIds });
          }
          // Resolve campus level: explicit teacher.level, else derive from assigned class
          const level = t.level || deriveTeacherLevel(allClasses, t.id);
          setTeacherLevel(level);
          // School RLS for teachers uses user.data.school_id — list() is auto-scoped by RLS
          const schools = await base44.entities.School.list();
          setSchool(schools.find((s) => s.id === t.school_id) || null);
          // Check if this teacher has been promoted to admin
          const adminRecords = await base44.entities.SchoolAdmin.filter({ user_id: user.id, status: "active" });
          if (adminRecords.length > 0) {
            await base44.auth.updateMe({ app_role: "admin" });
            window.location.reload();
            return;
          }
        }
      }
      setLoading(false);
    };
    load();
  }, []);

  return { school, teacher, teacherLevel, loading, currentYear, hasTeacherRole: !!teacher };
}