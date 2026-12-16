import { base44 } from "@/api/base44Client";

export async function fetchAdmissionNumberSuggestion(schoolId) {
  if (!schoolId) return null;
  const res = await base44.functions.invoke("suggestAdmissionNumber", {
    action: "suggest",
    school_id: schoolId,
  });
  return res?.data || res || null;
}

export async function resolveAdmissionNumberOnSave({
  schoolId,
  admissionNumber,
  autoSuggested = false,
  excludeStudentId = "",
}) {
  const trimmed = String(admissionNumber || "").trim();
  if (!schoolId || !trimmed) {
    return { ok: true, admission_number: trimmed, adjusted: false };
  }
  const res = await base44.functions.invoke("suggestAdmissionNumber", {
    action: "check_or_resolve",
    school_id: schoolId,
    admission_number: trimmed,
    auto_suggested: Boolean(autoSuggested),
    exclude_student_id: excludeStudentId || undefined,
  });
  const data = res?.data || res || {};
  if (data.error || data.ok === false) {
    throw new Error(data.error || "This admission number is already in use.");
  }
  return data;
}
