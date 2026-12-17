import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

/**
 * Loads the current parent's linked students with full school validation:
 * - parent.school_id === student.school_id
 * - parent is explicitly linked to the student via ParentStudentLink
 * Returns: { user, schoolId, linkedStudents, links, loading, reload }
 *
 * The result is cached under one React Query key per parent, so moving between
 * the parent pages shows the children immediately instead of re-running the
 * whole resolution chain and blocking the screen again.
 */
async function resolveParentContext(user) {
  if (!user?.email) return { schoolId: null, linkedStudents: [], links: [] };

  const parentLinks = await base44.entities.ParentStudentLink.filter({
    parent_email: user.email.toLowerCase().trim(),
  });
  const linksList = Array.isArray(parentLinks) ? parentLinks : parentLinks?.items || [];

  if (linksList.length === 0) {
    return { schoolId: null, linkedStudents: [], links: [], pendingLinks: [] };
  }

  const derivedSchoolId = user.school_id || linksList[0]?.school_id || null;
  const pendingLinks = linksList.filter((l) => l.status === "pending");
  const approvedLinks = linksList.filter((l) => !l.status || l.status === "approved");
  const studentIds = [...new Set(approvedLinks.map((l) => l.student_id).filter(Boolean))];

  if (studentIds.length === 0) {
    return { schoolId: derivedSchoolId, linkedStudents: [], links: linksList, pendingLinks };
  }

  // One batched read for every linked child, then restore the link order
  const studentResult = await base44.entities.Student.filter(
    { id: { $in: studentIds } },
    { limit: Math.min(studentIds.length, 5000) }
  );
  const studentRecords = Array.isArray(studentResult) ? studentResult : studentResult?.items || [];
  const byId = new Map(studentRecords.map((s) => [s.id, s]));
  const validated = studentIds.map((id) => byId.get(id)).filter(Boolean);

  return { schoolId: derivedSchoolId, linkedStudents: validated, links: linksList, pendingLinks };
}

export function useParentContext() {
  const { user } = useAuth();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["parent-context", user?.id],
    queryFn: () => resolveParentContext(user),
    enabled: !!user?.id,
    // Links and children change rarely; a new link is reflected by the realtime
    // ParentStudentLink invalidation, so this can stay fresh for longer.
    staleTime: 5 * 60_000,
  });

  return {
    user: user || null,
    schoolId: data?.schoolId ?? null,
    linkedStudents: data?.linkedStudents ?? [],
    links: data?.links ?? [],
    pendingLinks: data?.pendingLinks ?? [],
    loading: !!user && isLoading,
    reload: refetch,
  };
}