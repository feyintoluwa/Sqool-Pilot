import { useEffect, useRef, useState } from "react";
import { analyzeCameraFrame } from "@/lib/faceCameraReadiness";

const IDLE = {
  status: "searching",
  message: "Position your face inside the oval.",
  lighting: null,
  lightingOk: false,
};

const TICK_MS = 400;
const HOLD_MS = 1000;
const JITTER = 0.06;

// Watches the live camera preview and reports whether the face is ready to be
// captured: one face, centred, close enough, fully inside the oval, well lit
// and steady for about a second. Calls onReady once per camera session.
export default function useFaceCameraReadiness({ videoRef, active, onReady }) {
  const [state, setState] = useState(IDLE);
  const readyHandler = useRef(onReady);
  readyHandler.current = onReady;

  useEffect(() => {
    if (!active) {
      setState(IDLE);
      return;
    }

    let cancelled = false;
    let timer = null;
    let readySince = null;
    let lastCenter = null;
    let fired = false;

    const tick = async () => {
      const video = videoRef.current;
      if (video && video.videoWidth) {
        try {
          const frame = await analyzeCameraFrame(video);
          if (cancelled) return;
          setState({
            status: frame.status,
            message: frame.message,
            lighting: frame.lighting,
            lightingOk: frame.lightingOk,
          });

          if (frame.status === "ready" && frame.face) {
            if (lastCenter && Math.hypot(frame.face.cx - lastCenter.cx, frame.face.cy - lastCenter.cy) > JITTER) {
              readySince = Date.now();
            }
            if (!readySince) readySince = Date.now();
            lastCenter = frame.face;
            if (!fired && Date.now() - readySince >= HOLD_MS) {
              fired = true;
              readyHandler.current?.();
            }
          } else {
            readySince = null;
            lastCenter = null;
          }
        } catch {
          // A dropped analysis pass must never break the camera.
        }
      }
      if (!cancelled) timer = setTimeout(tick, TICK_MS);
    };

    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, videoRef]);

  return state;
}