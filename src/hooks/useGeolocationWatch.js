import { useState, useRef, useCallback, useEffect } from "react";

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

/**
 * Continuous GPS watch with best-of-N accuracy tracking.
 * Replaces single-shot getCurrentPosition for more reliable geofencing —
 * keeps the reading with the lowest accuracy radius (best fix) instead of
 * trusting the first (often poor) cold-start reading.
 *
 * @param {Object|null} fenceConfig - { latitude, longitude, radius_meters }
 * @returns {Object} { coords, accuracy, status, errorMsg, distanceMeters, inFence, bestCoords, start, stop }
 *   status: "idle" | "watching" | "ok" | "error"
 */
export function useGeolocationWatch(fenceConfig) {
  const [coords, setCoords] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [status, setStatus] = useState("idle");
  const [errorMsg, setErrorMsg] = useState(null);
  const watchIdRef = useRef(null);
  const bestRef = useRef(null);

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
    bestRef.current = null;

    const onSuccess = (pos) => {
      const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const acc = pos.coords.accuracy ?? null;
      setCoords(c);
      setAccuracy(acc);
      if (!bestRef.current || (acc != null && acc < (bestRef.current.accuracy ?? Infinity))) {
        bestRef.current = { ...c, accuracy: acc };
      }
      setStatus("ok");
    };

    const onError = (err) => {
      // Don't overwrite a successful watch with a stale error from getCurrentPosition
      if (watchIdRef.current != null) return;
      setStatus("error");
      setErrorMsg(
        err.code === 1
          ? "Location access denied. Enable location permissions and try again."
          : err.code === 2
          ? "Location unavailable. Check your GPS or network."
          : err.code === 3
          ? "Location request timed out."
          : "Could not get your location."
      );
    };

    // 1. Quick one-shot fix — triggers the permission prompt and returns the
    //    first available position (may be cached) so the user sees feedback fast.
    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 15000,
    });

    // 2. Continuous watch for improving accuracy over time.
    watchIdRef.current = navigator.geolocation.watchPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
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

  const best = bestRef.current;
  const distanceMeters =
    best && fenceConfig?.latitude && fenceConfig?.longitude
      ? getDistanceMeters(best.lat, best.lng, fenceConfig.latitude, fenceConfig.longitude)
      : null;
  const inFence =
    distanceMeters != null && fenceConfig?.radius_meters != null
      ? distanceMeters <= fenceConfig.radius_meters + (best?.accuracy ?? 0)
      : null;

  return { coords, accuracy, status, errorMsg, distanceMeters, inFence, bestCoords: best, start, stop };
}