import { useState, useRef, useCallback, useEffect } from "react";

const MAX_ACCEPTABLE_ACCURACY_M = 75;
const MAX_TOLERANCE_BUFFER_M = 25;
const SAMPLE_TTL_MS = 60_000;
const MAX_SAMPLES = 10;

function getDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const metersToFeet = (m) => Math.round(m * 3.28084);

function computeWeightedBest(samples) {
  const now = Date.now();
  const fresh = samples.filter((s) => now - s.ts <= SAMPLE_TTL_MS);
  if (fresh.length === 0) return null;

  // Average the top 3 most accurate fresh samples using inverse-variance weighting (1 / acc^2)
  const top = [...fresh]
    .sort((a, b) => (a.accuracy ?? Infinity) - (b.accuracy ?? Infinity))
    .slice(0, 3);

  let sumW = 0;
  let sumLat = 0;
  let sumLng = 0;
  for (const s of top) {
    const acc = Math.max(s.accuracy ?? 50, 5);
    const w = 1 / (acc * acc);
    sumW += w;
    sumLat += s.lat * w;
    sumLng += s.lng * w;
  }

  return {
    lat: sumLat / sumW,
    lng: sumLng / sumW,
    accuracy: top[0].accuracy ?? null,
    sampleCount: top.length,
    ts: top[0].ts,
  };
}

/**
 * Continuous GPS watch with:
 *  - rolling 60s sample TTL (no stale 20-minute-old fixes)
 *  - weighted averaging across the top 3 most accurate fresh samples
 *  - GPS accuracy quality gate (status = "weak" when accuracy > 75 m)
 *  - capped tolerance buffer matching server-side validation (min(accuracy, 25 m))
 *  - support for a single fence object OR an array of fences (cross-campus "both" staff)
 *
 * @param {Object|Array|null} fenceOrFences - { latitude, longitude, radius_meters } or array of them
 * @returns {Object} { coords, accuracy, status, errorMsg, distanceMeters, inFence, matchedFence, bestCoords, start, stop }
 *   status: "idle" | "watching" | "weak" | "ok" | "error"
 */
export function useGeolocationWatch(fenceOrFences) {
  const [coords, setCoords] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [status, setStatus] = useState("idle");
  const [errorMsg, setErrorMsg] = useState(null);
  const [, setTick] = useState(0);
  const watchIdRef = useRef(null);
  const samplesRef = useRef([]);

  const start = useCallback(() => {
    if (!navigator.geolocation) {
      setStatus("error");
      setErrorMsg("GPS not supported by your browser.");
      return;
    }
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setStatus("watching");
    setErrorMsg(null);
    samplesRef.current = [];

    const onSuccess = (pos) => {
      const now = Date.now();
      const sample = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? null,
        ts: now,
      };
      const fresh = samplesRef.current.filter((s) => now - s.ts <= SAMPLE_TTL_MS);
      fresh.push(sample);
      samplesRef.current = fresh.slice(-MAX_SAMPLES);

      const best = computeWeightedBest(samplesRef.current);
      setCoords({ lat: sample.lat, lng: sample.lng });
      setAccuracy(best?.accuracy ?? sample.accuracy);
      setErrorMsg(null);

      if (best?.accuracy != null && best.accuracy > MAX_ACCEPTABLE_ACCURACY_M) {
        setStatus("weak");
      } else {
        setStatus("ok");
      }
      setTick((t) => t + 1);
    };

    const onError = (err) => {
      const hasFresh = samplesRef.current.some((s) => Date.now() - s.ts <= SAMPLE_TTL_MS);
      if (err.code === 1) {
        // Permission denied — always surface and stop watching
        if (watchIdRef.current != null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        samplesRef.current = [];
        setStatus("error");
        setErrorMsg("Location access denied. Enable location permissions and try again.");
        return;
      }
      if (hasFresh) return;
      setStatus("error");
      setErrorMsg(
        err.code === 2
          ? "Location unavailable. Check your GPS or network."
          : err.code === 3
          ? "Location request timed out. Move to an open area and try again."
          : "Could not get your location."
      );
    };

    // 1. Quick initial fix for immediate feedback
    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    });

    // 2. Continuous fresh satellite watch for accuracy refinement
    watchIdRef.current = navigator.geolocation.watchPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20000,
    });
  }, []);

  const stop = useCallback(() => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  useEffect(() => () => stop(), [stop]);

  const fenceList = Array.isArray(fenceOrFences)
    ? fenceOrFences.filter((f) => f && f.latitude != null && f.longitude != null)
    : fenceOrFences && fenceOrFences.latitude != null && fenceOrFences.longitude != null
      ? [fenceOrFences]
      : [];

  const best = computeWeightedBest(samplesRef.current);
  let nearestFence = null;
  let distanceMeters = null;

  if (best && fenceList.length > 0) {
    for (const f of fenceList) {
      const d = getDistanceMeters(best.lat, best.lng, f.latitude, f.longitude);
      if (distanceMeters === null || d < distanceMeters) {
        distanceMeters = d;
        nearestFence = f;
      }
    }
  }

  const accuracyBuffer =
    best?.accuracy != null && best.accuracy > 0
      ? Math.min(best.accuracy, MAX_TOLERANCE_BUFFER_M)
      : 0;

  const inFence =
    status === "ok" && distanceMeters != null && nearestFence?.radius_meters != null
      ? distanceMeters <= nearestFence.radius_meters + accuracyBuffer
      : null;

  return {
    coords,
    accuracy: best?.accuracy ?? accuracy,
    status,
    errorMsg,
    distanceMeters,
    inFence,
    matchedFence: nearestFence,
    bestCoords: best,
    start,
    stop,
  };
}
