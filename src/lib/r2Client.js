import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export function isR2Key(value) {
  return typeof value === "string" && value.startsWith("r2/") && !value.includes("..");
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads any File/Blob to private Cloudflare R2 storage via `r2SchoolFile`.
 * Returns `{ key, file_url, view_url, size_bytes }`.
 */
export async function uploadSchoolFileToR2({ file, schoolId, category = "general", fileName }) {
  if (!file) throw new Error("No file selected.");
  if (!schoolId) throw new Error("School context missing.");
  const file_base64 = await fileToBase64(file);
  const res = await base44.functions.invoke("r2SchoolFile", {
    action: "upload",
    school_id: schoolId,
    category,
    file_name: fileName || file.name || "file.png",
    file_base64,
  });
  const data = res?.data ?? res;
  if (data?.error) throw new Error(data.error);
  if (!data?.file_url) throw new Error("Upload failed. Please try again.");
  return data;
}

/**
 * Resolves one or more `r2/...` keys into short-lived presigned GET URLs (or inline data URLs).
 * Legacy `https://` URLs pass straight through untouched.
 */
export async function resolveR2Urls(keys, { includeData = false } = {}) {
  const list = (Array.isArray(keys) ? keys : [keys]).filter(Boolean);
  const out = {};
  const r2Keys = [];

  for (const k of list) {
    if (isR2Key(k)) r2Keys.push(k);
    else out[k] = k;
  }

  if (r2Keys.length > 0) {
    const res = await base44.functions.invoke("r2SchoolFile", {
      action: "view_urls",
      keys: [...new Set(r2Keys)],
      include_data: includeData,
    });
    const data = res?.data ?? res;
    if (data?.urls) Object.assign(out, data.urls);
  }

  return out;
}

/**
 * React hook that resolves a single `r2/...` key to a presigned GET URL.
 * Returns legacy `https://` URLs synchronously with zero network requests.
 */
export function useR2Url(keyOrUrl) {
  const needsSign = isR2Key(keyOrUrl);
  const { data } = useQuery({
    queryKey: ["r2-url", keyOrUrl],
    enabled: needsSign,
    staleTime: 3 * 60 * 1000, // presigned URLs live 5 minutes
    gcTime: 4 * 60 * 1000,
    queryFn: async () => {
      const map = await resolveR2Urls([keyOrUrl]);
      return map[keyOrUrl] || "";
    },
  });
  if (!keyOrUrl) return "";
  return needsSign ? data || "" : keyOrUrl;
}

/**
 * Scans Cloudflare R2 (`ListObjectsV2` on `r2/<schoolId>/`) and syncs exact
 * `School.storage_used_bytes`.
 */
export async function syncSchoolR2Storage(schoolId) {
  if (!schoolId) throw new Error("schoolId is required");
  const res = await base44.functions.invoke("r2SchoolFile", {
    action: "sync_storage",
    school_id: schoolId,
  });
  const data = res?.data ?? res;
  if (data?.error) throw new Error(data.error);
  return data;
}
