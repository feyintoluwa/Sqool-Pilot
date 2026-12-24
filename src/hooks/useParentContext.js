import { useEffect, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { setParentSelection, useParentSelection } from "@/lib/parentActiveChild";

const toArray = (res) => (Array.isArray(res) ? res : res?.items || []);

/**
 * Loads ALL of the current parent's linked children across one or more
 * Sqool Pilot schools, plus the School metadata for each linked child so
 * switching children automatically switches bank details, notices, academic
 * terms, header branding, and subscription checks to that child's school.
 */
async function resolveParentContext(user) {
  if (!user?.email) {
    return { schoolId: null, schools: [], linkedStudents: [], links: [], pendingLinks: [] };
  }

  const parentLinks = await base44.entities.ParentStudentLink.filter({
    parent_email: user.email.toLowerCase().trim(),
  });
  const linksList = toArray(parentLinks);

  if (linksList.length === 0) {
    return { schoolId: null, schools: [], linkedStudents: [], links: [], pendingLinks: [] };
  }

  const pendingLinks = linksList.filter((l) => l.status === "pending");
  const approvedLinks = linksList.filter((l) => !l.status || l.status === "approved");
  const studentIds = [...new Set(approvedLinks.map((l) => l.student_id).filter(Boolean))];

  let validated = [];
  if (studentIds.length > 0) {
    const studentResult = await base44.entities.Student.filter(
      { id: { $in: studentIds } },
      { limit: Math.min(studentIds.length, 5000) }
    );
    const studentRecords = toArray(studentResult);
    const byId = new Map(studentRecords.map((s) => [s.id, s]));
    validated = studentIds.map((id) => byId.get(id)).filter(Boolean);
  }

  const schoolIds = [
    ...new Set([
      ...validated.map((s) => s.school_id),
      ...linksList.map((l) => l.school_id),
    ].filter(Boolean)),
  ];

  let schools = [];
  if (schoolIds.length > 0) {
    const schoolRes = await base44.entities.School.filter(
      { id: { $in: schoolIds } },
      { limit: Math.max(schoolIds.length, 20) }
    ).catch(() => []);
    schools = toArray(schoolRes);
  }

  const defaultSchoolId =
    validated[0]?.school_id || linksList[0]?.school_id || user.school_id || null;

  return {
    schoolId: defaultSchoolId,
    schools,
    linkedStudents: validated,
    links: linksList,
    pendingLinks,
  };
}

export function useParentContext() {
  const { user } = useAuth();
  const selection = useParentSelection();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["parent-context", user?.id],
    queryFn: () => resolveParentContext(user),
    enabled: !!user?.id,
    staleTime: 5 * 60_000,
  });

  const linkedStudents = data?.linkedStudents ?? [];
  const schools = data?.schools ?? [];
  const schoolsById = useMemo(() => new Map(schools.map((s) => [s.id, s])), [schools]);

  const activeChild = useMemo(
    () => linkedStudents.find((s) => s.id === selection.childId) || linkedStudents[0] || null,
    [linkedStudents, selection.childId]
  );

  const activeSchoolId =
    activeChild?.school_id ||
    (selection.schoolId && schoolsById.has(selection.schoolId) ? selection.schoolId : data?.schoolId) ||
    null;

  const activeSchool = activeSchoolId ? schoolsById.get(activeSchoolId) || null : null;

  useEffect(() => {
    if (!activeChild && !activeSchool) return;
    setParentSelection({
      childId: activeChild?.id || null,
      schoolId: activeSchool?.id || activeSchoolId || null,
      schoolName: activeSchool?.name || null,
    });
  }, [activeChild?.id, activeSchool?.id, activeSchool?.name, activeSchoolId]);

  const setSelectedChildId = useCallback(
    (childId) => {
      const child = linkedStudents.find((s) => s.id === childId) || null;
      const school = child?.school_id ? schoolsById.get(child.school_id) : null;
      setParentSelection({
        childId: child?.id || childId || null,
        schoolId: child?.school_id || activeSchoolId || null,
        schoolName: school?.name || null,
      });
    },
    [linkedStudents, schoolsById, activeSchoolId]
  );

  const setSelectedSchoolId = useCallback(
    (schoolId) => {
      const school = schoolsById.get(schoolId) || null;
      const firstChild = linkedStudents.find((s) => s.school_id === schoolId) || null;
      setParentSelection({
        childId: firstChild?.id || null,
        schoolId: schoolId || null,
        schoolName: school?.name || null,
      });
    },
    [linkedStudents, schoolsById]
  );

  return {
    user: user || null,
    schoolId: activeSchoolId,
    activeSchool,
    schools,
    schoolsById,
    isMultiSchool: schools.length > 1,
    activeChild,
    selectedChildId: activeChild?.id || null,
    setSelectedChildId,
    setSelectedSchoolId,
    linkedStudents,
    links: data?.links ?? [],
    pendingLinks: data?.pendingLinks ?? [],
    loading: !!user && isLoading,
    reload: refetch,
  };
}
