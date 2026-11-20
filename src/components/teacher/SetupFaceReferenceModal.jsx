import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Camera, RefreshCw, CheckCircle2, Loader2, AlertCircle, ShieldCheck } from "@/lib/icons";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { getFaceEmbedding, loadFaceModels } from "@/lib/faceRecognition";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import { canvasPreviewUrl, canvasToBlob, drawVideoFrame } from "@/lib/faceFrame";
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

  // Grabs the raw, un-mirrored frame once, already at upload size, so the
  // stored reference photo and its descriptor keep the same orientation as
  // later clock-in captures and nothing has to be re-decoded afterwards.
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

  const save = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !teacher) return;
    setStep("saving");
    setError(null);
    setStatusText("Preparing photo…");

    try {
      // 1. Read the face from this exact frame. The descriptor it produces becomes
      //    the teacher's face template, so setup finishes in one pass.
      setStatusText("Reading your face…");
      let embedding = null;
      let modelReady = false;
      try {
        await loadFaceModels();
        modelReady = true;
      } catch {
        modelReady = false;
      }
      if (modelReady) {
        embedding = await getFaceEmbedding(canvas).catch(() => null);
        if (!embedding) {
          throw new Error("We couldn't read a face in that photo. Please retake it with your face clearly visible and evenly lit.");
        }
      }

      // 2. The captured frame already sits on the canvas at upload size.
      const blob = await canvasToBlob(canvas);
      if (!blob) throw new Error("Could not prepare the photo. Please try again.");

      // 3. Upload the photo to private storage (for admin review / display)
      setStatusText("Uploading photo…");
      const photoKey = await uploadTeacherPhoto(teacher.id, blob);

      // 4. Submit the photo together with the descriptor generated above.
      setStatusText("Saving…");
      const res = await base44.functions.invoke("submitTeacherPhoto", {
        teacher_id: teacher.id,
        selfie_url: photoKey,
        embedding,
      });

      if (res.data?.status === "pending_approval") {
        toast.success("Photo submitted. An admin will verify it before it can be used for clock-in.");
        stopCamera();
        onSaved?.({ status: "pending_approval" });
        onClose();
      } else if (res.data?.status === "pending_update") {
        toast.success("New photo sent to your school admin for approval. Your current photo stays in use for clock-in.");
        stopCamera();
        onSaved?.({ status: "pending_update" });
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
          <DialogDescription>{isUpdate ? "Take a new selfie. An admin will approve it before it replaces your current photo." : "Take a clear selfie for attendance verification. An admin will approve it before use."}</DialogDescription>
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
            {(step === "preview" || step === "saving") && !!capturedUrl && (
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