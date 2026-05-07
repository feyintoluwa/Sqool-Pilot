import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";

/**
 * Returns the current user's school context.
 * For admins: finds/creates their school record.
 * For teachers: finds their teacher record and linked school.
 */
export function useSchoolContext() {
  const [school, setSchool] = useState(null);
  const [teacher, setTeacher] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      if (!user) { setLoading(false); return; }

      if (user.app_role === "admin") {
        const schools = await base44.entities.School.filter({ admin_user_id: user.id });
        const s = schools[0] || null;
        setSchool(s);
        // Keep school_id on user data in sync
        if (s && user.school_id !== s.id) {
          await base44.auth.updateMe({ school_id: s.id });
        }
      } else if (user.app_role === "teacher") {
        // If school_id not yet on user, we must find teacher by email (no RLS yet to filter by user_id)
        // First set school_id on user if missing so RLS queries can work
        let teachers = [];

        if (user.school_id) {
          // RLS is active — filter by user_id within the school
          teachers = await base44.entities.Teacher.filter({ user_id: user.id });
          if (teachers.length === 0) {
            teachers = await base44.entities.Teacher.filter({ email: user.email });
          }
        } else {
          // No school_id yet — use unscoped School lookup then find teacher by email
          const allSchools = await base44.entities.School.list();
          // Try each school to find the teacher record (School has open RLS)
          // We can't query Teacher without school_id set, so find via InvitationCode or direct email match
          // Fallback: query Teacher with no school filter — InvitationCode is open read
          teachers = await base44.entities.Teacher.filter({ email: user.email });
        }

        const t = teachers[0] || null;
        setTeacher(t);
        if (t?.school_id) {
          // Ensure user data has school_id and teacher_id for RLS
          const needsUpdate = user.school_id !== t.school_id || user.teacher_id !== t.id;
          if (needsUpdate) {
            await base44.auth.updateMe({ school_id: t.school_id, teacher_id: t.id });
            // Reload so RLS-gated queries work with the newly set school_id
            window.location.reload();
            return;
          }
          // Sync my_class_ids so teacher RLS on Attendance/Student/GradeEntry works
          const allClasses = await base44.entities.Class.filter({ school_id: t.school_id });
          const myClassIds = allClasses.filter((c) => c.teacher_id === t.id).map((c) => c.id);
          const currentIds = JSON.stringify(user.my_class_ids || []);
          if (JSON.stringify(myClassIds) !== currentIds) {
            await base44.auth.updateMe({ my_class_ids: myClassIds });
          }
          const schools = await base44.entities.School.list();
          setSchool(schools.find((s) => s.id === t.school_id) || null);
        }
      }
      setLoading(false);
    };
    load();
  }, []);

  return { school, teacher, loading };
}