/**
 * Dependency-free AWS Rekognition (CompareFaces) client using Deno Web Crypto SigV4.
 *
 * Required Base44 environment variables:
 *   - AWS_ACCESS_KEY_ID
 *   - AWS_SECRET_ACCESS_KEY
 * Optional:
 *   - AWS_REGION (defaults to "eu-west-1", lowest latency to Nigeria)
 *   - AWS_REKOGNITION_THRESHOLD (defaults to 85, clamped to 70..99)
 */

const textEncoder = new TextEncoder();

function readEnv(key: string): string {
  try {
    if (typeof Deno !== "undefined" && typeof Deno.env?.get === "function") {
      return (Deno.env.get(key) || "").trim();
    }
  } catch {
    // ignore
  }
  try {
    if (typeof process !== "undefined" && process.env) {
      return (process.env[key] || "").trim();
    }
  } catch {
    // ignore
  }
  return "";
}

function getAwsConfig() {
  const accessKeyId = readEnv("AWS_ACCESS_KEY_ID");
  const secretAccessKey = readEnv("AWS_SECRET_ACCESS_KEY");
  const region = readEnv("AWS_REGION") || "eu-west-1";
  const rawThreshold = Number(readEnv("AWS_REKOGNITION_THRESHOLD"));
  const threshold = Number.isFinite(rawThreshold)
    ? Math.min(99, Math.max(70, rawThreshold))
    : 85;
  return { accessKeyId, secretAccessKey, region, threshold };
}

export function isRekognitionConfigured(): boolean {
  const { accessKeyId, secretAccessKey } = getAwsConfig();
  return Boolean(accessKeyId && secretAccessKey);
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(""));
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(input));
  return toHex(digest);
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, message: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, textEncoder.encode(message));
}

async function buildSigV4Headers(opts: {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  host: string;
  target: string;
  body: string;
}): Promise<Record<string, string>> {
  const { accessKeyId, secretAccessKey, region, host, target, body } = opts;
  const service = "rekognition";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ""); // YYYYMMDDTHHMMSSZ
  const dateStamp = amzDate.slice(0, 8);
  const contentType = "application/x-amz-json-1.1";

  const payloadHash = await sha256Hex(body);
  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-date:${amzDate}\n` +
    `x-amz-target:${target}\n`;
  const signedHeaders = "content-type;host;x-amz-date;x-amz-target";
  const canonicalRequest = [
    "POST",
    "/",
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = await hmacSha256(textEncoder.encode(`AWS4${secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    "Content-Type": contentType,
    "X-Amz-Date": amzDate,
    "X-Amz-Target": target,
    Authorization: authorization,
  };
}

export interface CompareFacesResult {
  ok: boolean;
  samePerson?: boolean;
  similarity?: number;
  confidence?: number;
  reason?: string;
  provider?: "aws_rekognition";
  noFaceDetected?: boolean;
  fallback?: boolean;
  error?: string;
}

/**
 * Compares the approved reference photo (sourceBytes) against the live clock-in
 * selfie (targetBytes) using AWS Rekognition CompareFaces.
 *
 * Returns `{ ok: true, samePerson, similarity, confidence, reason }` on a
 * decisive result, or `{ ok: false, fallback: true, error }` on transient
 * AWS/network/credential errors so callers can fall back cleanly.
 */
export async function compareFacesWithRekognition(
  sourceBytes: Uint8Array,
  targetBytes: Uint8Array,
  options?: { similarityThreshold?: number },
): Promise<CompareFacesResult> {
  const { accessKeyId, secretAccessKey, region, threshold: envThreshold } = getAwsConfig();
  if (!accessKeyId || !secretAccessKey) {
    return { ok: false, fallback: true, error: "AWS Rekognition credentials not configured." };
  }

  const threshold =
    typeof options?.similarityThreshold === "number"
      ? Math.min(99, Math.max(70, options.similarityThreshold))
      : envThreshold;

  const host = `rekognition.${region}.amazonaws.com`;
  const target = "RekognitionService.CompareFaces";
  const body = JSON.stringify({
    SourceImage: { Bytes: uint8ToBase64(sourceBytes) },
    TargetImage: { Bytes: uint8ToBase64(targetBytes) },
    SimilarityThreshold: threshold,
    QualityFilter: "AUTO",
  });

  try {
    const headers = await buildSigV4Headers({
      accessKeyId,
      secretAccessKey,
      region,
      host,
      target,
      body,
    });

    const res = await fetch(`https://${host}/`, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });

    const rawText = await res.text();
    let data: any = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }

    if (!res.ok) {
      const errType = String(data?.__type || "");
      const errMsg = String(data?.Message || data?.message || rawText || `HTTP ${res.status}`);
      // No detectable face in either photo is a decisive mismatch, not an outage.
      if (res.status === 400 && errType.includes("InvalidParameterException")) {
        return {
          ok: true,
          samePerson: false,
          similarity: 0,
          confidence: 0,
          reason: "No clearly visible face detected in the photo.",
          provider: "aws_rekognition",
          noFaceDetected: true,
        };
      }
      return {
        ok: false,
        fallback: true,
        error: `AWS Rekognition error (${res.status}): ${errMsg.slice(0, 200)}`,
      };
    }

    const matches = Array.isArray(data?.FaceMatches) ? [...data.FaceMatches] : [];
    matches.sort((a: any, b: any) => Number(b?.Similarity || 0) - Number(a?.Similarity || 0));

    if (matches.length > 0) {
      const bestSim = Number(matches[0]?.Similarity || 0);
      const samePerson = bestSim >= threshold;
      return {
        ok: true,
        samePerson,
        similarity: Number(bestSim.toFixed(2)),
        confidence: Number((bestSim / 100).toFixed(4)),
        reason: samePerson
          ? `Matched reference photo with ${bestSim.toFixed(1)}% similarity.`
          : `Similarity ${bestSim.toFixed(1)}% below required ${threshold}%.`,
        provider: "aws_rekognition",
      };
    }

    return {
      ok: true,
      samePerson: false,
      similarity: 0,
      confidence: 0,
      reason: `No face match reached the ${threshold}% similarity threshold.`,
      provider: "aws_rekognition",
    };
  } catch (err: any) {
    return {
      ok: false,
      fallback: true,
      error: err?.message || "AWS Rekognition request failed.",
    };
  }
}
