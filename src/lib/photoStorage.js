import { base44 } from "@/api/base44Client";

const PREFIX = "r2/";

// Stored photo keys (private R2 objects) — legacy photos are plain https URLs.
export function isR2PhotoKey(value) {
  return typeof value === "string" && value.startsWith(PREFIX);
}

// Uploads a captured photo straight to private storage and returns the object key.
export async function uploadTeacherPhoto(teacherId, blob) {
  const { data } = await base44.functions.invoke("r2PhotoUploadUrl", { teacher_id: teacherId });
  if (!data?.upload_url || !data?.key) {
    throw new Error("Could not prepare the photo upload. Please try again.");
  }
  // A stalled upload must fail with a message instead of spinning forever.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  let res;
  try {
    res = await fetch(data.upload_url, {
      method: "PUT",
      headers: { "Content-Type": data.content_type || "image/jpeg" },
      body: blob,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("The photo upload timed out. Please check your connection and try again.");
    }
    throw new Error("Could not upload the photo. Please check your connection and try again.");
  } finally {
    clearTimeout(timeout);
  }
  if (!res.ok) {
    throw new Error("Could not upload the photo. Please check your connection and try again.");
  }
  return data.key;
}

// Resolves stored photo keys into short-lived viewing links.
export async function resolvePhotoUrls(values = []) {
  const keys = [...new Set(values.filter(isR2PhotoKey))];
  if (keys.length === 0) return {};
  const { data } = await base44.functions.invoke("r2PhotoViewUrl", { keys });
  return data?.urls || {};
}

// Resolves a single stored value (key or legacy URL) to a viewable link.
export async function resolvePhotoUrl(value) {
  if (!value) return null;
  if (!isR2PhotoKey(value)) return value;
  const urls = await resolvePhotoUrls([value]);
  return urls[value] || null;
}