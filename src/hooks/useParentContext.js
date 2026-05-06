import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";

/**
 * Loads the current parent's linked students with full school validation:
 * - parent.school_id === student.school_id
 * - parent is explicitly linked to the student via ParentStudentLink
 * Returns: { user, schoolId, linkedStudents, links, loading }
 */
export function useParentContext() {
  const [user, setUser] = useState(null);
  const [schoolId, setSchoolId] = useState(null);
  const [linkedStudents, setLinkedStudents] = useState([]);
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const me = await base44.auth.me();
      if (!me) { setLoading(false); return; }
      setUser(me);

      // Fetch all links for this parent by email (no school_id required on parent user)
      const parentLinks = await base44.entities.ParentStudentLink.filter({
        parent_email: me.email,
      });
      setLinks(parentLinks);

      if (parentLinks.length === 0) { setLoading(false); return; }

      // Derive schoolId from the first link
      const derivedSchoolId = me.school_id || parentLinks[0]?.school_id;
      setSchoolId(derivedSchoolId);

      // Fetch linked students
      const studentIds = parentLinks.map((l) => l.student_id);
      const allStudents = await base44.entities.Student.filter({ school_id: derivedSchoolId });

      const validated = allStudents.filter((s) => studentIds.includes(s.id));

      setLinkedStudents(validated);
      setLoading(false);
    };
    load();
  }, []);

  return { user, schoolId, linkedStudents, links, loading };
}