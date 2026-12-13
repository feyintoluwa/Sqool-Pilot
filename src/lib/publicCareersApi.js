import { base44 } from "@/api/base44Client";

const CACHE_TTL_MS = 60_000;
const responseCache = new Map();

export async function fetchPublicCareers(payload = {}, { force = false } = {}) {
  const key = JSON.stringify(payload);
  const now = Date.now();
  if (!force && responseCache.has(key)) {
    const cached = responseCache.get(key);
    if (now - cached.at < CACHE_TTL_MS) {
      return cached.data;
    }
  }

  try {
    const res = await base44.functions.invoke("getPublicCareers", payload);
    const data = res?.data ?? res;
    responseCache.set(key, { at: now, data });
    return data;
  } catch (err) {
    // Axios / SDK error responses may still carry structured 404 payloads
    const errData = err?.response?.data || err?.data;
    if (errData && (errData.not_found || err?.response?.status === 404)) {
      return { ...errData, not_found: true };
    }
    throw err;
  }
}

export async function submitVacancyReport({
  vacancyId,
  reason,
  details = "",
  reporterEmail = "",
}) {
  const res = await base44.functions.invoke("reportPublicVacancy", {
    vacancyId,
    reason,
    details,
    reporterEmail,
  });
  return res?.data ?? res;
}

export const REPORT_REASON_OPTIONS = [
  { value: "scam_or_fraud", label: "Suspected scam or fraudulent job" },
  { value: "misleading_details", label: "Misleading or inaccurate details" },
  { value: "expired_or_fake", label: "Fake or already filled position" },
  { value: "inappropriate_content", label: "Inappropriate or offensive content" },
  { value: "other", label: "Other issue" },
];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_FILES_PER_APPLICATION = 6; // 1 CV + up to 5 supporting docs
export const ACCEPTED_DOC_TYPES = ".pdf,.docx,.jpg,.jpeg,.png";
const ALLOWED_EXTS = new Set(["pdf", "docx", "jpg", "jpeg", "png"]);

export async function fetchApplyChallenge() {
  const res = await base44.functions.invoke("getApplyChallenge", {});
  return res?.data ?? res;
}

export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadPublicApplicationFile({ file, vacancyId, statusToken }) {
  if (!file) throw new Error("Please choose a file to upload.");
  const ext = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
  if (!ALLOWED_EXTS.has(ext)) {
    throw new Error("Unsupported file type. Only PDF, DOCX, JPG, and PNG files are allowed.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("File is too large. Maximum allowed size is 5 MB per file.");
  }
  const file_base64 = await readFileAsBase64(file);
  const res = await base44.functions.invoke("uploadPublicApplicationFile", {
    vacancyId,
    statusToken,
    file_base64,
    file_name: file.name,
    mime_type: file.type || "application/octet-stream",
  });
  return res?.data ?? res;
}

export const CONTRACT_LABELS = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  visiting: "Visiting",
  NYSC: "NYSC",
  "teaching-practice": "Teaching Practice",
};

export function formatContractType(value) {
  if (!value) return "Full-time";
  return CONTRACT_LABELS[value] || value;
}

export function formatDeadline(dateStr) {
  if (!dateStr) return "Open until filled";
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const SCHOOL_TYPE_LABELS = {
  nursery_primary: "nursery and primary school",
  secondary: "secondary school",
  nursery_primary_secondary: "nursery, primary and secondary school",
};

export function buildSchoolIntro(school) {
  if (!school) return "";
  if (school.description && school.description.trim()) {
    return school.description.trim();
  }
  const locationParts = [school.city, school.state].filter(Boolean);
  const locationStr = locationParts.length > 0 ? ` in ${locationParts.join(", ")}` : "";
  const typeLabel = SCHOOL_TYPE_LABELS[school.school_type] || "school";
  if (school.motto && school.motto.trim()) {
    return `${school.motto.trim()} — Explore current teaching and staff openings at ${school.name}${locationStr}.`;
  }
  return `${school.name} is a ${typeLabel}${locationStr}. Explore our current openings and apply directly below.`;
}

export function getSchoolInitials(name) {
  const words = String(name || "S")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "S";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
