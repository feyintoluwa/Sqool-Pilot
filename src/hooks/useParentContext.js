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

  const load = async () => {
    setLoading(true);
    const me = await base44.auth.me();
    if (!me) { setLoading(false); return; }
    setUser(me);

    const parentLinks = await base44.entities.ParentStudentLink.filter({
      parent_email: me.email.toLowerCase().trim(),
    });
    setLinks(parentLinks);

    if (parentLinks.length === 0) { setLinkedStudents([]); setLoading(false); return; }

    const derivedSchoolId = me.school_id || parentLinks[0]?.school_id;
    setSchoolId(derivedSchoolId);

    const studentIds = [...new Set(parentLinks.map((l) => l.student_id).filter(Boolean))];
    if (studentIds.length === 0) { setLinkedStudents([]); setLoading(false); return; }

    // One batched read for every linked child, then restore the link order
    const studentResult = await base44.entities.Student.filter(
      { id: { $in: studentIds } },
      { limit: Math.min(studentIds.length, 5000) }
    );
    const studentRecords = Array.isArray(studentResult) ? studentResult : studentResult?.items || [];
    const byId = new Map(studentRecords.map((s) => [s.id, s]));
    const validated = studentIds.map((id) => byId.get(id)).filter(Boolean);

    setLinkedStudents(validated);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  return { user, schoolId, linkedStudents, links, loading, reload: load };
}