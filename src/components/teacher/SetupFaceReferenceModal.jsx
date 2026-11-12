import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Camera, RefreshCw, CheckCircle2, Loader2, AlertCircle, ShieldCheck } from "@/lib/icons";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { getFaceEmbedding, loadFaceModels } from "@/lib/faceRecognition";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import FaceCameraStage from "@/components/teacher/FaceCameraStage";
import useFaceCameraReadiness from "@/hooks/useFaceCameraReadiness";

export default function SetupFaceReferenceModal({ open, onClose, teacher, onSaved }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [step, setStep] = useState("camera"); // camera | preview | saving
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

  const cameraActive = open && step === "camera" && cameraStarted && !error;

  // Grabs the raw, un-mirrored frame so the stored reference photo and its
  // descriptor keep the same orientation as later clock-in captures.
  const grabFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    const url = canvas.toDataURL("image/jpeg", 0.9);

    setCapturedUrl(url);
    setStep("preview");
    stopCamera();
    return url;
  };

  // Once the guide confirms a steady, well-lit, well-framed face, capture and
  // continue straight into the existing save flow.
  const readiness = useFaceCameraReadiness({
    videoRef,
    active: cameraActive,
    onReady: () => {
      const url = grabFrame();
      if (url) save(url);
    },
  });

  const startCamera = async () => {
    setCameraStarted(true);
    setError(null);
    loadFaceModels().catch(() => {});
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera is not supported on this device or browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setError("Camera permission denied. Please tap 'Allow' when the browser asks, or enable camera access in your browser settings.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setError("No camera found on this device.");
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

  const isUpdate = !!(teacher?.reference_photo_url);

  const save = async (imageUrl) => {
    const source = imageUrl || capturedUrl;
    if (!source || !teacher) return;
    setStep("saving");
    setError(null);
    setStatusText("Loading face recognition model…");

    try {
      // 1. Ensure models are loaded
      await loadFaceModels();

      // 2. Generate embedding locally from the captured photo
      setStatusText("Analyzing photo…");
      const canvas = canvasRef.current;
      const img = new Image();
      img.src = source;
      await new Promise((resolve) => { img.onload = resolve; });
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext("2d").drawImage(img, 0, 0);

      const embedding = await getFaceEmbedding(canvas);
      if (!embedding) {
        setError("No face detected in the photo. Please ensure your face is clearly visible and try again.");
        setStep("preview");
        return;
      }

      // 3. Upload the photo straight to private storage (for admin review / display)
      setStatusText("Uploading photo…");
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      const photoKey = await uploadTeacherPhoto(teacher.id, blob);

      // 4. Submit photo key + embedding to backend (no Gemini call)
      setStatusText("Saving…");
      const res = await base44.functions.invoke("submitTeacherPhoto", {
        teacher_id: teacher.id,
        selfie_url: photoKey,
        selfie_embedding: embedding,
      });

      if (res.data?.status === "pending_approval") {
        toast.success("Photo submitted. An admin will verify it before it can be used for clock-in.");
        stopCamera();
        onSaved?.({ status: "pending_approval" });
        onClose();
      } else if (res.data?.status === "updated") {
        toast.success("Reference photo updated successfully.");
        stopCamera();
        onSaved?.({ status: "updated", url: photoKey });
        onClose();
      } else if (res.data?.error) {
        setError(res.data.error);
        setStep("preview");
      }
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || "Could not save photo. Please try again.";
      setError(msg);
      setStep("preview");
    } finally {
      setStatusText("");
    }
  };

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Camera className="h-5 w-5" />{isUpdate ? "Update Face Recognition" : "Set Up Face Recognition"}</DialogTitle>
          <DialogDescription>{isUpdate ? "Take a new selfie. We'll verify it matches your current photo before updating." : "Take a clear selfie for attendance verification. An admin will approve it before use."}</DialogDescription>
        </DialogHeader>

        {/* Privacy assurance */}
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
          <div>
            <p className="font-medium">Your photo is private</p>
            <p className="text-xs text-emerald-700 mt-0.5">It is stored securely and used only to verify your identity when clocking in. It is never shared with anyone.</p>
          </div>
        </div>

        <div className="space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              {error}
            </div>
          )}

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
              </div>
            )}
            {(step === "preview" || step === "saving") && capturedUrl && (
              <img src={capturedUrl} alt="Captured selfie" className="w-full h-full object-cover" />
            )}
            {step === "saving" && (
              <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="h-8 w-8 animate-spin" />
                <p className="text-sm font-medium">{statusText || "Saving…"}</p>
              </div>
            )}
          </div>

          {cameraActive && readiness.status !== "dark" && (
            <p className="text-center text-xs text-muted-foreground -mt-1">Position your face inside the oval.</p>
          )}

          <canvas ref={canvasRef} className="hidden" />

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
                disabled={!readiness.lightingOk}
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
                <Button className="flex-1 rounded-xl" onClick={save}>
                  <CheckCircle2 className="h-4 w-4 mr-2" />Save Photo
                </Button>
              </>
            )}
            {step === "saving" && (
              <Button disabled className="flex-1 rounded-xl">
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}