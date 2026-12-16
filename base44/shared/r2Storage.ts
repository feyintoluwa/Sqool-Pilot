// Private Cloudflare R2 storage helpers for teacher reference photos.
// Photos are uploaded straight from the browser using a short-lived presigned
// PUT link and read back through short-lived presigned GET links, so no photo
// bytes ever pass through Base44 file storage.
import { secrets } from "base44:runtime";

const SERVICE = "s3";
const REGION = "auto";
const PREFIX = "r2";
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

// Stored photo keys look like: r2/<school_id>/<teacher_id>/<uuid>.jpg
// Legacy photos are plain https URLs and are recognised by not matching this.
export function isR2Key(value: unknown): boolean {
  return typeof value === "string" && value.startsWith(`${PREFIX}/`) && !value.includes("..");
}

export function buildPhotoKey(schoolId: string, teacherId: string): string {
  return `${PREFIX}/${schoolId}/${teacherId}/${crypto.randomUUID()}.jpg`;
}

export function buildStudentPhotoKey(schoolId: string, studentId: string): string {
  return `${PREFIX}/${schoolId}/students/${studentId}/${crypto.randomUUID()}.jpg`;
}

export function buildApplicationMediaKey(schoolId: string, scopeId: string, ext: string): string {
  const safeExt = String(ext || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  return `${PREFIX}/${schoolId}/hr-applications/${scopeId}/${crypto.randomUUID()}.${safeExt}`;
}

export function buildOnboardingMediaKey(schoolId: string, staffId: string, ext: string): string {
  const safeExt = String(ext || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  return `${PREFIX}/${schoolId}/hr-onboarding/${staffId}/${crypto.randomUUID()}.${safeExt}`;
}

export function canonicalMimeForExt(ext: string): string {
  switch (String(ext || '').toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    default:
      return 'application/octet-stream';
  }
}

export function keyBelongsTo(key: string, schoolId: string, teacherId: string): boolean {
  return isR2Key(key) && key.startsWith(`${PREFIX}/${schoolId}/${teacherId}/`);
}

export function schoolIdFromKey(key: string): string | null {
  if (!isR2Key(key)) return null;
  return key.split("/")[1] || null;
}

function getConfig() {
  const accountId = secrets.get("R2_ACCOUNT_ID");
  const accessKeyId = secrets.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = secrets.get("R2_SECRET_ACCESS_KEY");
  const bucket = secrets.get("R2_BUCKET_NAME");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("Photo storage is not configured yet. Please contact support.");
  }
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toHex(digest);
}

async function hmac(key: ArrayBuffer | Uint8Array, value: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(value));
}

// Builds an AWS SigV4 presigned URL for one object in the private bucket.
export async function presignObject(
  key: string,
  method: "GET" | "PUT" | "DELETE" | "HEAD",
  expiresIn = 300,
  contentType?: string
): Promise<string> {
  const { accountId, accessKeyId, secretAccessKey, bucket } = getConfig();
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${bucket}/${key.split("/").map(encodeRfc3986).join("/")}`;

  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;

  const headerPairs: Array<[string, string]> = [["host", host]];
  if (contentType) headerPairs.push(["content-type", contentType]);
  headerPairs.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const signedHeaders = headerPairs.map((p) => p[0]).join(";");
  const canonicalHeaders = headerPairs.map((p) => `${p[0]}:${p[1]}`).join("\n") + "\n";

  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresIn),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(query[k])}`)
    .join("&");

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  let signingKey = await hmac(new TextEncoder().encode(`AWS4${secretAccessKey}`), dateStamp);
  signingKey = await hmac(signingKey, REGION);
  signingKey = await hmac(signingKey, SERVICE);
  signingKey = await hmac(signingKey, "aws4_request");
  const signature = toHex(await hmac(signingKey, stringToSign));

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

// Confirms the uploaded object exists and returns its size in bytes.
export async function headObject(key: string): Promise<{ exists: boolean; size: number }> {
  const url = await presignObject(key, "HEAD", 60);
  const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return { exists: false, size: 0 };
  if (!res.ok) throw new Error(`Photo storage could not be checked (${res.status})`);
  return { exists: true, size: Number(res.headers.get("content-length") || 0) };
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += BASE64_ALPHABET[b0 >> 2];
    out += BASE64_ALPHABET[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? "=" : BASE64_ALPHABET[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? "=" : BASE64_ALPHABET[b2 & 63];
  }
  return out;
}

// Reads a stored photo and returns it as an inline data URL. Browsers cannot read
// pixels from a presigned storage link (no CORS on the bucket), which is what
// face detection needs, so the bytes are handed over same-origin instead.
export async function getObjectDataUrl(
  key: string,
  maxBytes = MAX_PHOTO_BYTES
): Promise<string | null> {
  const url = await presignObject(key, "GET", 60);
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) return null;
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0 || buffer.byteLength > maxBytes) return null;
  const contentType = res.headers.get("content-type") || "image/jpeg";
  return `data:${contentType};base64,${bytesToBase64(new Uint8Array(buffer))}`;
}

// Best-effort removal of a stored photo (rejected or superseded shots).
export async function deleteObject(key: string): Promise<void> {
  try {
    const url = await presignObject(key, "DELETE", 60);
    await fetch(url, { method: "DELETE", signal: AbortSignal.timeout(8000) });
  } catch {
    // Failure to clean up must never break the user's flow.
  }
}