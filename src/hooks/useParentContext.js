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

      const parentSchoolId = me.school_id;
      setSchoolId(parentSchoolId);

      if (!parentSchoolId) { setLoading(false); return; }

      // Fetch all links for this parent by email
      const parentLinks = await base44.entities.ParentStudentLink.filter({
        parent_email: me.email,
        school_id: parentSchoolId,
      });
      setLinks(parentLinks);

      if (parentLinks.length === 0) { setLoading(false); return; }

      // Fetch linked students — only those in the same school
      const studentIds = parentLinks.map((l) => l.student_id);
      const allStudents = await base44.entities.Student.filter({ school_id: parentSchoolId });

      // Validate: only students that are both in the link table AND in the same school
      const validated = allStudents.filter(
        (s) => studentIds.includes(s.id) && s.school_id === parentSchoolId
      );

      setLinkedStudents(validated);
      setLoading(false);
    };
    load();
  }, []);

  return { user, schoolId, linkedStudents, links, loading };
}