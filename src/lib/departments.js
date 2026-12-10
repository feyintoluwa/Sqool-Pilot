import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export const DEFAULT_DEPARTMENTS = [
  { value: "science", code: "science", label: "Science", name: "Science", is_default: true },
  { value: "arts", code: "arts", label: "Arts", name: "Arts", is_default: true },
  { value: "commercial", code: "commercial", label: "Commercial", name: "Commercial", is_default: true },
];

// Preserved export for backward compatibility across existing imports
export const DEPARTMENTS = DEFAULT_DEPARTMENTS;

export function normalizeDepartmentCode(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function mergeSchoolDepartments(dbDepartments = []) {
  const rows = Array.isArray(dbDepartments) ? dbDepartments : dbDepartments?.items || [];
  if (rows.length === 0) {
    return DEFAULT_DEPARTMENTS;
  }
  const seen = new Set();
  const merged = [];
  rows.forEach((d) => {
    const code = normalizeDepartmentCode(d.code || d.name);
    if (!code || seen.has(code)) return;
    seen.add(code);
    merged.push({
      id: d.id,
      code,
      value: code,
      name: d.name || code,
      label: d.name || code,
      description: d.description || "",
      is_default: Boolean(d.is_default),
    });
  });
  return merged;
}

export function departmentLabel(value, customDepartments = []) {
  const code = normalizeDepartmentCode(value);
  if (!code) return "";
  const list = mergeSchoolDepartments(customDepartments);
  const match = list.find((d) => d.code === code);
  if (match) return match.label;
  // Format custom slug nicely (e.g. "technical_science" -> "Technical Science")
  return code
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function useSchoolDepartments(schoolId) {
  const query = useQuery({
    queryKey: ["departments", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.Department.filter({ school_id: schoolId }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!schoolId,
  });

  const departments = mergeSchoolDepartments(query.data || []);
  return {
    ...query,
    rawDepartments: query.data || [],
    departments,
  };
}
