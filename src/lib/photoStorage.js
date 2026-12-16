import { base44 } from "@/api/base44Client";

const PREFIX = "r2/";

// Stored photo keys (private R2 objects) — legacy photos are plain https URLs.
export function isR2PhotoKey(value) {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : "");
    };
    reader.onerror = () => reject(new Error("Could not read the photo. Please try again."));
    reader.readAsDataURL(blob);
  });
}

// Large camera photos are shrunk before upload so a big file never stalls the
// save or gets rejected for size.
const SHRINK_ABOVE_BYTES = 800 * 1024;
const MAX_EDGE = 1000;

async function shrinkImage(blob) {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const resized = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return resized && resized.size < blob.size ? resized : blob;
  } catch {
    return blob;
  }
}

// Uploads a captured photo to private storage: the server writes it to R2
// directly (the browser is not allowed to PUT there itself) and returns the key.
export async function uploadTeacherPhoto(teacherId, blob) {
  if (!blob) throw new Error("Could not prepare the photo. Please try again.");
  const photo = blob.size > SHRINK_ABOVE_BYTES ? await shrinkImage(blob) : blob;
  if (photo.size > MAX_PHOTO_BYTES) {
    throw new Error("That photo is too large. Please use an image under 2MB.");
  }

  const imageBase64 = await blobToBase64(photo);
  try {
    const res = await base44.functions.invoke("r2PhotoUpload", {
      teacher_id: teacherId,
      image_base64: imageBase64,
    });
    if (!res?.data?.key) {
      throw new Error(res?.data?.error || "The photo could not be saved. Please try again.");
    }
    return res.data.key;
  } catch (err) {
    throw new Error(
      err?.response?.data?.error || err?.message || "The photo could not be saved. Please try again."
    );
  }
}

export async function uploadStudentPhoto(studentId, blob) {
  if (!blob) throw new Error("Could not prepare the photo. Please try again.");
  const photo = blob.size > SHRINK_ABOVE_BYTES ? await shrinkImage(blob) : blob;
  if (photo.size > MAX_PHOTO_BYTES) {
    throw new Error("That photo is too large. Please use an image under 2MB.");
  }

  const imageBase64 = await blobToBase64(photo);
  try {
    const res = await base44.functions.invoke("r2PhotoUpload", {
      student_id: studentId,
      image_base64: imageBase64,
    });
    if (!res?.data?.key) {
      throw new Error(res?.data?.error || "The photo could not be saved. Please try again.");
    }
    return res.data.key;
  } catch (err) {
    throw new Error(
      err?.response?.data?.error || err?.message || "The photo could not be saved. Please try again."
    );
  }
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

// Resolves a stored photo into an inline data URL. Face detection reads the
// photo's pixels, which is impossible from a cross-origin storage link, so the
// server hands the bytes over directly.
export async function resolvePhotoDataUrl(value) {
  if (!value) return null;
  if (!isR2PhotoKey(value)) return value;
  const { data } = await base44.functions.invoke("r2PhotoViewUrl", {
    keys: [value],
    include_data: true,
  });
  return data?.data?.[value] || null;
}