import { useRef, useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Camera,
  RefreshCw,
  Loader2,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Sun,
  MapPin,
  ScanFace,
  LayoutDashboard,
} from "@/lib/icons";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { getFaceEmbedding, loadFaceModels } from "@/lib/faceRecognition";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import { canvasPreviewUrl, canvasToBlob, drawVideoFrame } from "@/lib/faceFrame";
import FaceCameraStage from "@/components/teacher/FaceCameraStage";
import useFaceCameraReadiness from "@/hooks/useFaceCameraReadiness";
import { getLagosNow } from "@/lib/teacherGeofence";

function formatClockTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function getTeacherInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function FaceCaptureModal({
  open,
  onClose,
  onVerified,
  onAdminApprovalSubmitted,
  teacher,
  clockInLat,
  clockInLng,
  clockInAccuracy,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const wakeLockRef = useRef(null);
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [step, setStep] = useState("camera"); // camera | preview | verifying | confirmed
  const [cameraStarted, setCameraStarted] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState(null);
  const [error, setError] = useState(null);
  const [statusText, setStatusText] = useState("");
  const [clockText, setClockText] = useState(formatClockTime);
  const [ringLightOverride, setRingLightOverride] = useState(null); // null = auto, true/false = manual
  const [confirmedResult, setConfirmedResult] = useState(null);
  const [checkReplayKey, setCheckReplayKey] = useState(0);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraStarted(false);
      setStep("camera");
      setCapturedUrl(null);
      setError(null);
      setStatusText("");
      setRingLightOverride(null);
      setConfirmedResult(null);
      setCheckReplayKey(0);
      return;
    }
    setClockText(formatClockTime());
    const interval = setInterval(() => setClockText(formatClockTime()), 30000);
    return () => clearInterval(interval);
  }, [open]);

  // Warm the face models as soon as the dialog opens. They are a one-time,
  // browser-cached download, so doing it here keeps verification local and fast
  // and stops the slow cold load from being mistaken for a failed match.
  useEffect(() => {
    if (open) loadFaceModels().catch(() => {});
  }, [open]);

  const cameraActive = open && step === "camera" && cameraStarted && !error;

  // Keep the screen awake and prevent auto-dimming while the camera is active.
  useEffect(() => {
    if (!cameraActive) return undefined;
    let cancelled = false;

    const requestWakeLock = async () => {
      if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          sentinel.release().catch(() => {});
        } else {
          wakeLockRef.current = sentinel;
        }
      } catch {
        // Wake Lock may be unavailable or denied; fail silently.
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && !cancelled) {
        requestWakeLock();
      }
    };

    requestWakeLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [cameraActive]);

  // Grabs the raw, un-mirrored frame once, already at upload size, so the
  // descriptor matches the reference photo and the same canvas can be analysed
  // locally without a second decode.
  const grabFrame = () => {
    const canvas = canvasRef.current;
    if (!drawVideoFrame(videoRef.current, canvas)) return null;

    const url = canvasPreviewUrl(canvas);
    setCapturedUrl(url);
    setStep("preview");
    setRingLightOverride(null);
    stopCamera();
    return url;
  };

  // Once the guide confirms a steady, well-lit, well-framed face, capture and
  // continue straight into the existing local verification flow.
  const readiness = useFaceCameraReadiness({
    videoRef,
    active: cameraActive,
    onReady: () => {
      const url = grabFrame();
      if (url) verify(url);
    },
  });

  const startCamera = async () => {
    setCameraStarted(true);
    setError(null);
    // Preload face models in background while camera starts
    loadFaceModels().catch(() => {});
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera is not supported on this device or browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setError(
          "Camera permission denied. Please tap 'Allow' when the browser asks, or go to your browser settings and enable camera access for this site, then try again."
        );
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setError("No camera found on this device.");
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setError("Camera is in use by another app. Please close other apps using the camera and try again.");
      } else {
        setError(`Camera error: ${err.message || err.name}. Please try again.`);
      }
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const capturePhoto = () => grabFrame();

  const retake = () => {
    setCapturedUrl(null);
    setCameraStarted(false);
    setRingLightOverride(null);
    setStep("camera");
  };

  // Called only when local recognition could not finish (models unavailable or
  // analysis timed out). Uploads the captured selfie privately and submits a
  // pending clock-in approval request to admins. Never used for a normal match.
  const submitForAdminApproval = async (existingPhotoKey = null) => {
    try {
      const lagos = getLagosNow();
      const today = lagos.date;
      const nowTime = lagos.time;

      // Check for an existing request before uploading, so a retry never
      // produces another leftover selfie in storage.
      const pending = await base44.entities.ClockInApproval.filter({
        teacher_id: teacher.id,
        date: today,
        status: "pending",
      });
      if ((pending?.items || pending || []).length > 0) {
        toast.info("Your clock-in is already waiting for admin approval today.");
        stopCamera();
        setStatusText("");
        onAdminApprovalSubmitted?.();
        return;
      }

      // A capture already uploaded for verification is reused, so a retry never
      // leaves a second copy of the same selfie in storage.
      let photoKey = existingPhotoKey;
      if (!photoKey) {
        setStatusText("Uploading photo for admin review…");
        const blob = await canvasToBlob(canvasRef.current);
        // Uploaded straight to private photo storage — returns the stored object key.
        photoKey = await uploadTeacherPhoto(teacher.id, blob);
      }

      setStatusText("Submitting for admin approval…");

      const res = await base44.functions.invoke("submitClockInApproval", {
        teacher_id: teacher.id,
        photo_uri: photoKey,
        date: today,
        requested_time: nowTime,
        clock_in_lat: clockInLat,
        clock_in_lng: clockInLng,
        clock_in_accuracy: clockInAccuracy ?? null,
      });

      if (res.data?.status === "pending") {
        toast.info(
          "Face verification timed out. Your clock-in has been sent to an admin for approval. You'll be notified once it's reviewed."
        );
        stopCamera();
        setStatusText("");
        onAdminApprovalSubmitted?.();
      } else if (res.data?.error) {
        setError(res.data.error);
        setStep("preview");
        setStatusText("");
      }
    } catch (err) {
      const msg =
        err?.response?.data?.error || err?.message || "Could not submit for admin approval. Please try again.";
      setError(msg);
      setStep("preview");
      setStatusText("");
    }
  };

  const verify = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setStep("verifying");
    setError(null);
    setStatusText("Loading face recognition model…");

    try {
      // 1. The captured frame is already on the canvas — nothing to decode.
      // 2. Wait for the models BEFORE starting the verification clock. They are a
      //    one-time download, so a cold cache must never be read as a failed
      //    match (which would send the teacher to admin approval unnecessarily).
      setStatusText("Loading face recognition model…");
      const modelsReady = await Promise.race([
        loadFaceModels()
          .then(() => true)
          .catch(() => false),
        new Promise((resolve) => setTimeout(() => resolve("timeout"), 30000)),
      ]);

      if (modelsReady !== true) {
        await submitForAdminApproval();
        return;
      }

      // 3. Generate the descriptor locally. Only a genuinely stalled analysis falls
      //    back to admin approval; the capture is uploaded in step 4 so the server
      //    can judge the photo itself rather than trusting this vector.
      setStatusText("Analyzing your photo…");
      const analysis = await Promise.race([
        getFaceEmbedding(canvas)
          .then((embedding) => ({ type: "done", embedding }))
          .catch(() => ({ type: "failed" })),
        new Promise((resolve) => setTimeout(() => resolve({ type: "timeout" }), 10000)),
      ]);

      if (analysis.type === "timeout") {
        await submitForAdminApproval();
        return;
      }

      if (analysis.type === "failed") {
        setError("Could not read your photo on this device. Please check your lighting and try again.");
        setStep("preview");
        setStatusText("");
        return;
      }

      const selfieEmbedding = analysis.embedding;
      if (!selfieEmbedding) {
        setError("No face detected in the photo. Please ensure your face is clearly visible and try again.");
        setStep("preview");
        setStatusText("");
        return;
      }

      // 4. The server issues a single-use challenge for this teacher, the captured
      //    frame is uploaded to private storage, and the server itself compares that
      //    frame with the photo the school approved. A descriptor captured earlier is
      //    useless: the challenge is spent on first use and the image judged is the
      //    one taken now. The template is never sent to this device.
      setStatusText("Preparing secure verification…");
      let challenge;
      try {
        const res = await base44.functions.invoke("requestClockInChallenge", { teacher_id: teacher.id });
        challenge = res.data?.nonce;
      } catch (err) {
        const data = err?.response?.data || err?.data || {};
        setError(data.error || "Verification could not start. Please try again.");
        setStep("preview");
        setStatusText("");
        return;
      }
      if (!challenge) {
        setError("Verification could not start. Please try again.");
        setStep("preview");
        setStatusText("");
        return;
      }

      setStatusText("Uploading your capture…");
      let captureKey;
      try {
        captureKey = await uploadTeacherPhoto(teacher.id, await canvasToBlob(canvas));
      } catch (err) {
        setError(err?.message || "Your photo could not be uploaded. Please try again.");
        setStep("preview");
        setStatusText("");
        return;
      }

      setStatusText("Verifying identity…");
      let result;
      try {
        const res = await base44.functions.invoke("clockInWithFace", {
          teacher_id: teacher.id,
          challenge,
          capture_key: captureKey,
          embedding: selfieEmbedding,
          clock_in_lat: clockInLat ?? null,
          clock_in_lng: clockInLng ?? null,
          clock_in_accuracy: clockInAccuracy ?? null,
        });
        result = res.data;
      } catch (err) {
        const data = err?.response?.data || err?.data || {};
        // The server could not finish its own photo check. Rather than accept an
        // unverified vector, the capture goes to an admin exactly as a timeout does.
        if (data.code === "verification_unavailable") {
          await submitForAdminApproval(captureKey);
          return;
        }
        setError(data.error || "Verification failed. Please try again.");
        setStep("preview");
        setStatusText("");
        return;
      }

      if (result?.status === "clocked_in") {
        stopCamera();
        setRingLightOverride(null);
        qc.invalidateQueries({ queryKey: ["teacher-attendance-today"] });
        qc.invalidateQueries({ queryKey: ["teacher-attendance-history"] });
        setConfirmedResult({
          raw: result,
          time: result.clock_in_time || new Date().toTimeString().slice(0, 8),
          attendanceStatus: result.attendance_status || "on_time",
          matchPercent: typeof result.match_percent === "number" ? result.match_percent : null,
        });
        setStep("confirmed");
      } else {
        setError("Verification failed. Please try again.");
        setStep("preview");
      }
    } catch (err) {
      setError(err?.message || "Verification failed. Please try again.");
      setStep("preview");
    }
    setStatusText("");
  };

  const handleClose = () => {
    stopCamera();
    if (step === "confirmed") {
      onVerified?.(confirmedResult?.raw);
      return;
    }
    onClose();
  };

  const handleReturnToDashboard = () => {
    stopCamera();
    onVerified?.(confirmedResult?.raw);
    navigate("/teacher");
  };

  const shiftLabel = new Date().getHours() < 12 ? "Morning shift" : "Afternoon shift";
  const teacherName = teacher?.full_name || teacher?.name || "Staff member";
  const teacherFirstName = teacherName.trim().split(/\s+/)[0] || teacherName;
  const campusName = teacher?.campus_name || teacher?.campus || "";
  const teacherInitials = getTeacherInitials(teacherName);
  const teacherSubtitle =
    [campusName, teacher?.department || teacher?.subject]
      .filter(Boolean)
      .join(" · ") || "Staff verification";

  const viewfinderBorder =
    readiness.status === "ready" && cameraActive
      ? "border-[#4ADE80]"
      : readiness.status === "dark" && cameraActive
      ? "border-[#D97706]"
      : "border-[#B4C5FF]";

  let statusBadge = {
    label: "Ready",
    cls: "bg-[#EDEDF8] text-[#434654] dark:bg-[#282A32] dark:text-[#C3C6D7]",
  };
  if (step === "verifying") {
    statusBadge = {
      label: "Verifying",
      cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
    };
  } else if (step === "preview") {
    statusBadge = {
      label: "Captured",
      cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
    };
  } else if (cameraActive && readiness.status === "ready") {
    statusBadge = {
      label: "Face aligned",
      cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]",
    };
  } else if (cameraActive) {
    statusBadge = {
      label: "Aligning",
      cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]",
    };
  }

  const isLowLight = cameraActive && (readiness.status === "dark" || readiness.lightingOk === false);
  const ringLightActive = cameraActive && (ringLightOverride !== null ? ringLightOverride : isLowLight);

  const lightingText = cameraActive
    ? readiness.lightingOk
      ? "Lighting OK"
      : readiness.lighting || "Check lighting"
    : "Lighting ready";
  const lightingGood = !cameraActive || readiness.lightingOk;
  const insideGeofence = clockInLat != null && clockInLng != null;

  if (step === "confirmed" && confirmedResult) {
    const isLate = confirmedResult.attendanceStatus === "late";
    const statusChipCls = isLate
      ? "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]"
      : "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]";
    const statusChipText = isLate ? "Clocked in · Late" : "Clocked in · On time";
    const verificationText =
      confirmedResult.matchPercent != null
        ? `${confirmedResult.matchPercent}% face match`
        : "Face verified";

    return (
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent
          overlayClassName="transition-colors duration-200"
          className="inset-0 left-0 top-0 translate-x-0 translate-y-0 w-screen max-w-none h-[100dvh] max-h-none border-0 p-0 gap-0 flex flex-col overflow-hidden rounded-none bg-[#F4F7FC] dark:bg-[#11131B] [&>button]:hidden"
        >
          {/* Top Royal Blue Header */}
          <header className="w-full bg-[#0A52D4] text-white shrink-0 pt-[env(safe-area-inset-top)]">
            <div className="w-full max-w-md mx-auto px-4 pt-4 pb-6 flex flex-col gap-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-col min-w-0">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95">
                    SQOOL PILOT
                  </span>
                  <span className="text-[14px] leading-[20px] text-white">Staff Attendance</span>
                </div>
                <span className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none shrink-0">
                  Clocked in
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[12px] leading-[16px] text-white/90">
                  {format(new Date(), "EEEE, d MMM yyyy")}
                </span>
                <DialogTitle className="font-['Red_Hat_Text',sans-serif] text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white">
                  Attendance recorded
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Your attendance has been recorded at {confirmedResult.time}.
                </DialogDescription>
              </div>
            </div>
          </header>

          {/* Centered Low-Density Confirmation */}
          <main className="flex-1 w-full max-w-md mx-auto px-4 py-6 flex flex-col items-center justify-center gap-4 overflow-y-auto">
            <button
              key={checkReplayKey}
              type="button"
              onClick={() => setCheckReplayKey((k) => k + 1)}
              aria-label="Replay confirmation animation"
              className="w-16 h-16 bg-[#DCFCE7] dark:bg-[#14532D]/40 border border-[#15803D] dark:border-[#4ADE80] text-[#15803D] dark:text-[#4ADE80] flex items-center justify-center rounded-none animate-check-box cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            >
              <svg className="w-9 h-9" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <circle
                  className="animate-check-circle"
                  cx="18"
                  cy="18"
                  r="14"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="square"
                />
                <path
                  className="animate-check-mark"
                  d="M11.5 18.5L16 23L25 13.5"
                  stroke="currentColor"
                  strokeWidth="2.75"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                />
              </svg>
            </button>

            <div className="flex flex-col items-center text-center gap-1.5">
              <span
                className={`px-2 py-0.5 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none ${statusChipCls}`}
              >
                {statusChipText}
              </span>
              <h2 className="font-['Red_Hat_Text',sans-serif] text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] mt-1">
                You&apos;re all set, {teacherFirstName}
              </h2>
              <p className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7] max-w-[280px]">
                Your {shiftLabel.toLowerCase()} attendance{campusName ? ` at ${campusName}` : ""} is recorded.
              </p>
            </div>

            {/* Compact 2-Row Summary */}
            <div className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] divide-y divide-[#C3C6D7] dark:divide-[#434654] rounded-none">
              <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  Time recorded
                </span>
                <span className="font-mono text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums">
                  {confirmedResult.time}
                </span>
              </div>
              <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  Verification
                </span>
                <span className="font-mono text-[13px] leading-[18px] font-semibold text-[#15803D] dark:text-[#86EFAC] tabular-nums">
                  {verificationText}
                </span>
              </div>
            </div>
          </main>

          {/* Bottom Action */}
          <footer className="w-full max-w-md mx-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 shrink-0">
            <Button
              type="button"
              onClick={handleReturnToDashboard}
              className="w-full h-12 rounded-none bg-[#0A52D4] hover:bg-[#003CA4] text-white font-semibold text-[14px] gap-2"
            >
              <LayoutDashboard className="h-[18px] w-[18px]" />
              Return to Dashboard
            </Button>
          </footer>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        overlayClassName={ringLightActive ? "!bg-white transition-colors duration-200" : "transition-colors duration-200"}
        className={`inset-0 left-0 top-0 translate-x-0 translate-y-0 w-screen max-w-none h-[100dvh] max-h-none border-0 p-0 gap-0 flex flex-col overflow-hidden rounded-none transition-colors duration-200 [&>button]:hidden ${
          ringLightActive ? "bg-white dark:bg-white" : "bg-[#F4F7FC] dark:bg-[#11131B]"
        }`}
      >
        {/* Slim Royal Blue Top Bar */}
        <div className="w-full bg-[#0A52D4] text-white shrink-0 pt-[env(safe-area-inset-top)]">
          <div className="w-full max-w-md mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close face verification"
                className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors shrink-0"
              >
                <ArrowLeft className="h-[18px] w-[18px]" />
              </button>
              <DialogHeader className="space-y-0 pr-0 text-left min-w-0">
                <DialogTitle className="font-['Red_Hat_Text',sans-serif] text-[16px] leading-[22px] font-semibold text-white truncate">
                  Face verification
                </DialogTitle>
                <DialogDescription className="text-[12px] leading-[16px] text-white/90 truncate">
                  Step 2 of 2 · {shiftLabel}
                </DialogDescription>
              </DialogHeader>
            </div>
            <span className="font-mono text-[13px] leading-[18px] font-semibold text-white tabular-nums shrink-0">
              {clockText}
            </span>
          </div>
        </div>

        {/* Full-height Main Content */}
        <div className="flex-1 w-full max-w-md mx-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3 overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2 rounded-none bg-[#FFDAD6] dark:bg-[#93000A]/40 border border-[#BA1A1A]/30 px-3 py-2.5 text-[12px] leading-[16px] text-[#93000A] dark:text-[#FFDAD6] shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {isLowLight && (
            <div className="rounded-none bg-[#FEF3C7] border border-[#F59E0B]/40 px-3 py-2 text-[11px] leading-[15px] text-[#78350F] shrink-0">
              {ringLightActive
                ? "Low light detected — screen light is on. Turn up your phone brightness or face a light source if needed."
                : "Low light detected. Turn up your phone brightness or tap Boost below."}
            </div>
          )}

          {/* Centered Rounded-Square Viewfinder */}
          <div className="flex-1 min-h-[280px] flex items-center justify-center py-2">
            <div
              className={`relative w-[280px] h-[280px] bg-[#0C0E15] border-2 ${viewfinderBorder} rounded-[32px] overflow-hidden flex flex-col items-center justify-center transition-all duration-200 ${
                ringLightActive ? "ring-8 ring-white" : ""
              }`}
            >
              <FaceCameraStage
                videoRef={videoRef}
                active={cameraActive}
                ready={readiness.status === "ready"}
                guidance={readiness.message}
                lighting={readiness.lighting}
                lightingOk={readiness.lightingOk}
                frameStyle="stitch"
              />

              {step === "camera" && !cameraStarted && (
                <>
                  <div
                    className="absolute inset-3 border border-[#B4C5FF]/45 rounded-[22px] pointer-events-none"
                    aria-hidden="true"
                  />
                  <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
                    <ScanFace className="h-14 w-14 text-[#B4C5FF]" />
                    <span className="font-mono text-[13px] leading-[18px] font-semibold uppercase tracking-wider text-[#E1E2ED] mt-2">
                      Ready to scan
                    </span>
                    <p className="text-[12px] leading-[16px] text-[#C3C6D7] max-w-[180px] mt-1">
                      Look straight ahead inside the frame
                    </p>
                  </div>
                </>
              )}

              {(step === "preview" || step === "verifying") && !!capturedUrl && (
                <>
                  <img src={capturedUrl} alt="Captured selfie" className="w-full h-full object-cover" />
                  <div
                    className="absolute inset-3 border border-[#B4C5FF]/55 rounded-[22px] pointer-events-none"
                    aria-hidden="true"
                  />
                </>
              )}

              {step === "verifying" && (
                <div className="absolute inset-0 bg-[#0C0E15]/70 flex flex-col items-center justify-center gap-2 text-white px-4 text-center z-20">
                  <Loader2 className="h-8 w-8 animate-spin text-[#B4C5FF]" />
                  <p className="text-[13px] leading-[18px] font-semibold">
                    {statusText || "Verifying identity…"}
                  </p>
                </div>
              )}
            </div>
          </div>

          <canvas ref={canvasRef} className="hidden" />

          {/* Bottom-docked Controls */}
          <div className="mt-auto flex flex-col gap-3 shrink-0">
            {/* Docked Biometric Status Card */}
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-none bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] flex items-center justify-center text-[11px] font-semibold shrink-0">
                    {teacherInitials}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-['Red_Hat_Text',sans-serif] text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                      {teacherName}
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      {teacherSubtitle}
                    </span>
                  </div>
                </div>
                <span
                  className={`px-1.5 py-0.5 font-mono text-[10px] leading-[14px] font-semibold uppercase tracking-[0.4px] rounded-none whitespace-nowrap shrink-0 ${statusBadge.cls}`}
                >
                  {statusBadge.label}
                </span>
              </div>

              <div className="grid grid-cols-2 border-t border-[#C3C6D7] dark:border-[#434654] pt-2.5 gap-2">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sun
                      className={`h-4 w-4 shrink-0 ${
                        lightingGood
                          ? "text-[#15803D] dark:text-[#86EFAC]"
                          : "text-[#D97706] dark:text-[#FDE68A]"
                      }`}
                    />
                    <span className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED] truncate">
                      {lightingText}
                    </span>
                  </div>
                  {cameraActive && (
                    <button
                      type="button"
                      onClick={() => setRingLightOverride((prev) => !(prev !== null ? prev : isLowLight))}
                      className={`px-1.5 py-0.5 font-mono text-[9px] leading-[12px] font-semibold uppercase tracking-[0.3px] rounded-none border shrink-0 transition-colors ${
                        ringLightActive
                          ? "bg-[#FEF3C7] text-[#78350F] border-[#F59E0B]/60"
                          : "bg-[#F3F3FE] text-[#434654] border-[#C3C6D7] hover:border-[#0A52D4] dark:bg-[#282A32] dark:text-[#C3C6D7] dark:border-[#434654]"
                      }`}
                    >
                      {ringLightActive ? "Light ON" : "Boost"}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin className="h-4 w-4 shrink-0 text-[#15803D] dark:text-[#86EFAC]" />
                  <span className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED] truncate">
                    {insideGeofence ? "Inside geofence" : "Location ready"}
                  </span>
                </div>
              </div>
            </div>

            {/* Primary Action Footer */}
            <div className="flex gap-2.5">
              {step === "camera" && !cameraStarted && (
                <Button
                  className="flex-1 rounded-none h-12 bg-[#0A52D4] hover:bg-[#003CA4] text-white font-semibold text-[14px] gap-2"
                  onClick={startCamera}
                >
                  <Camera className="h-[18px] w-[18px]" />
                  Start camera
                </Button>
              )}
              {step === "camera" && cameraStarted && !error && (
                <Button
                  className="flex-1 rounded-none h-12 bg-[#0A52D4] hover:bg-[#003CA4] text-white font-semibold text-[14px] gap-2"
                  onClick={capturePhoto}
                  disabled={readiness.status === "ready"}
                >
                  <Camera className="h-[18px] w-[18px]" />
                  {readiness.status === "ready" ? "Capturing…" : "Take photo"}
                </Button>
              )}
              {step === "camera" && error && (
                <Button
                  className="flex-1 rounded-none h-12 border-[#C3C6D7] dark:border-[#434654] font-semibold text-[14px] gap-2"
                  variant="outline"
                  onClick={startCamera}
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry camera
                </Button>
              )}
              {step === "preview" && (
                <>
                  <Button
                    variant="outline"
                    className="rounded-none h-12 px-4 border-[#C3C6D7] dark:border-[#434654] font-semibold text-[14px] gap-1.5"
                    onClick={retake}
                  >
                    <RefreshCw className="h-4 w-4" />
                    Retake
                  </Button>
                  <Button
                    className="flex-1 rounded-none h-12 bg-[#0A52D4] hover:bg-[#003CA4] text-white font-semibold text-[14px] gap-2"
                    onClick={verify}
                  >
                    <ShieldCheck className="h-[18px] w-[18px]" />
                    Verify &amp; clock in
                  </Button>
                </>
              )}
              {step === "verifying" && (
                <>
                  <Button
                    disabled
                    className="flex-1 rounded-none h-12 bg-[#0A52D4] text-white font-semibold text-[14px] gap-2"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying…
                  </Button>
                  <Button
                    variant="outline"
                    className="rounded-none h-12 px-4 border-[#C3C6D7] dark:border-[#434654] font-semibold text-[14px]"
                    onClick={retake}
                  >
                    Cancel
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
