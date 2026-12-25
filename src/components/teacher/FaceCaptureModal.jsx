import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Camera, RefreshCw, CheckCircle2, Loader2, AlertCircle } from "@/lib/icons";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { getFaceEmbedding, loadFaceModels } from "@/lib/faceRecognition";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import { canvasPreviewUrl, canvasToBlob, drawVideoFrame } from "@/lib/faceFrame";
import FaceCameraStage from "@/components/teacher/FaceCameraStage";
import useFaceCameraReadiness from "@/hooks/useFaceCameraReadiness";

export default function FaceCaptureModal({ open, onClose, onVerified, onAdminApprovalSubmitted, teacher, clockInLat, clockInLng, clockInAccuracy }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [step, setStep] = useState("camera"); // camera | preview | verifying
  const [cameraStarted, setCameraStarted] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState(null);
  const [error, setError] = useState(null);
  const [statusText, setStatusText] = useState("");

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraStarted(false);
      setStep("camera");
      setCapturedUrl(null);
      setError(null);
      setStatusText("");
    }
  }, [open]);

  // Warm the face models as soon as the dialog opens. They are a one-time,
  // browser-cached download, so doing it here keeps verification local and fast
  // and stops the slow cold load from being mistaken for a failed match.
  useEffect(() => {
    if (open) loadFaceModels().catch(() => {});
  }, [open]);

  const cameraActive = open && step === "camera" && cameraStarted && !error;

  // Grabs the raw, un-mirrored frame once, already at upload size, so the
  // descriptor matches the reference photo and the same canvas can be analysed
  // locally without a second decode.
  const grabFrame = () => {
    const canvas = canvasRef.current;
    if (!drawVideoFrame(videoRef.current, canvas)) return null;

    const url = canvasPreviewUrl(canvas);
    setCapturedUrl(url);
    setStep("preview");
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
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setError("Camera permission denied. Please tap 'Allow' when the browser asks, or go to your browser settings and enable camera access for this site, then try again.");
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
    setStep("camera");
  };

  // Called only when local recognition could not finish (models unavailable or
  // analysis timed out). Uploads the captured selfie privately and submits a
  // pending clock-in approval request to admins. Never used for a normal match.
  const submitForAdminApproval = async (existingPhotoKey = null) => {
    try {
      const today = new Date().toISOString().split("T")[0];
      const nowTime = new Date().toTimeString().slice(0, 8);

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
      });

      if (res.data?.status === "pending") {
        toast.info("Face verification timed out. Your clock-in has been sent to an admin for approval. You'll be notified once it's reviewed.");
        stopCamera();
        setStatusText("");
        onAdminApprovalSubmitted?.();
      } else if (res.data?.error) {
        setError(res.data.error);
        setStep("preview");
        setStatusText("");
      }
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || "Could not submit for admin approval. Please try again.";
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
        loadFaceModels().then(() => true).catch(() => false),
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
        toast.success("Identity verified. Clocked in.");
        stopCamera();
        onVerified?.(result);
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
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Camera className="h-5 w-5" />Identity Verification</DialogTitle>
          <DialogDescription>Take a selfie to verify your identity before clocking in.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {/* Camera / preview area */}
          <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3]">
            <FaceCameraStage
              videoRef={videoRef}
              active={cameraActive}
              ready={readiness.status === "ready"}
              guidance={readiness.message}
              lighting={readiness.lighting}
              lightingOk={readiness.lightingOk}
            />
            {step === "camera" && !cameraStarted && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
                <Camera className="h-10 w-10 opacity-60" />
                <p className="text-sm opacity-70">Tap "Start Camera" to begin</p>
                <p className="text-xs opacity-50 px-6 text-center">Face the light and remove sunglasses or hats for best results</p>
              </div>
            )}
            {(step === "preview" || step === "verifying") && !!capturedUrl && (
              <img src={capturedUrl} alt="Captured selfie" className="w-full h-full object-cover" />
            )}
            {step === "verifying" && (
              <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="h-8 w-8 animate-spin" />
                <p className="text-sm font-medium">{statusText || "Verifying identity…"}</p>
              </div>
            )}
          </div>

          {cameraActive && readiness.status !== "dark" && (
            <p className="text-center text-xs text-muted-foreground -mt-1">Position your face inside the oval.</p>
          )}

          <canvas ref={canvasRef} className="hidden" />

          {/* Actions */}
          <div className="flex gap-3">
            {step === "camera" && !cameraStarted && (
              <Button className="flex-1 rounded-xl" onClick={startCamera}>
                <Camera className="h-4 w-4 mr-2" />Start Camera
              </Button>
            )}
            {step === "camera" && cameraStarted && !error && (
              <Button
                className="flex-1 rounded-xl"
                onClick={capturePhoto}
                disabled={readiness.status === "ready"}
              >
                <Camera className="h-4 w-4 mr-2" />
                {readiness.status === "ready" ? "Capturing…" : "Take Photo"}
              </Button>
            )}
            {step === "camera" && error && (
              <Button className="flex-1 rounded-xl" variant="outline" onClick={startCamera}>
                <RefreshCw className="h-4 w-4 mr-2" />Retry Camera
              </Button>
            )}
            {step === "preview" && (
              <>
                <Button variant="outline" className="flex-1 rounded-xl" onClick={retake}>
                  <RefreshCw className="h-4 w-4 mr-2" />Retake
                </Button>
                <Button className="flex-1 rounded-xl" onClick={verify}>
                  <CheckCircle2 className="h-4 w-4 mr-2" />Verify & Clock In
                </Button>
              </>
            )}
            {step === "verifying" && (
              <>
                <Button disabled className="flex-1 rounded-xl">
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />Verifying…
                </Button>
                <Button variant="outline" className="rounded-xl" onClick={retake}>
                  Cancel
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}