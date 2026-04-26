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
        // Find the school where this user is admin
        const schools = await base44.entities.School.filter({ admin_email: user.email });
        setSchool(schools[0] || null);
      } else if (user.app_role === "teacher") {
        // Find teacher record by email, get school
        const teachers = await base44.entities.Teacher.filter({ email: user.email });
        const t = teachers[0] || null;
        setTeacher(t);
        if (t?.school_id) {
          const schools = await base44.entities.School.filter({ id: t.school_id });
          setSchool(schools[0] || null);
        }
      }
      setLoading(false);
    };
    load();
  }, []);

  return { school, teacher, loading };
}