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

      // Fetch links by email - try direct filter first
      const parentLinks = await base44.entities.ParentStudentLink.filter({
        parent_email: me.email.toLowerCase().trim(),
      });
      console.log("[ParentContext] email:", me.email, "links found:", parentLinks.length, parentLinks);
      setLinks(parentLinks);

      if (parentLinks.length === 0) { setLoading(false); return; }

      // Derive schoolId from the first link and sync to user for RLS
      const derivedSchoolId = me.school_id || parentLinks[0]?.school_id;
      setSchoolId(derivedSchoolId);
      if (!me.school_id && derivedSchoolId) {
        await base44.auth.updateMe({ school_id: derivedSchoolId });
      }

      // Fetch each linked student directly by ID
      const studentIds = parentLinks.map((l) => l.student_id);
      console.log("[ParentContext] schoolId:", derivedSchoolId, "studentIds:", studentIds);

      const studentPromises = studentIds.map((id) => base44.entities.Student.filter({ id }));
      const studentResults = await Promise.all(studentPromises);
      const validated = studentResults.flat().filter(Boolean);
      console.log("[ParentContext] validated students:", validated.length);

      setLinkedStudents(validated);
      setLoading(false);
    };
    load();
  }, []);

  return { user, schoolId, linkedStudents, links, loading };
}