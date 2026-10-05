import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Camera, RefreshCw, CheckCircle2, Loader2, AlertCircle } from "@/lib/icons";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { getFaceEmbedding, getEmbeddingFromUrl, loadFaceModels } from "@/lib/faceRecognition";
import { compareEmbeddings } from "@/lib/faceEmbedding";

export default function FaceCaptureModal({ open, onClose, onVerified, teacher }) {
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
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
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

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);

    setCapturedUrl(canvas.toDataURL("image/jpeg", 0.9));
    setStep("preview");
    stopCamera();
  };

  const retake = () => {
    setCapturedUrl(null);
    setCameraStarted(false);
    setStep("camera");
  };

  const verify = async () => {
    if (!capturedUrl) return;
    setStep("verifying");
    setError(null);
    setStatusText("Loading face recognition model…");

    try {
      // 1. Ensure models are loaded
      await loadFaceModels();

      // 2. Generate embedding from the captured canvas
      setStatusText("Analyzing your photo…");
      const canvas = canvasRef.current;
      // Redraw the captured image onto the canvas (it may have been cleared)
      const img = new Image();
      img.src = capturedUrl;
      await new Promise((resolve) => { img.onload = resolve; });
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext("2d").drawImage(img, 0, 0);

      const selfieEmbedding = await getFaceEmbedding(canvas);
      if (!selfieEmbedding) {
        setError("No face detected in the photo. Please ensure your face is clearly visible and try again.");
        setStep("preview");
        return;
      }

      // 3. Get the teacher's stored embedding
      let referenceEmbedding = teacher?.face_embedding;

      // 4. Migration: if no stored embedding but has approved reference photo,
      //    generate one from the reference photo and save it
      if (!referenceEmbedding && teacher?.reference_photo_url && teacher?.photo_status === "approved") {
        setStatusText("Setting up face recognition from your reference photo…");
        try {
          referenceEmbedding = await getEmbeddingFromUrl(teacher.reference_photo_url);
          if (referenceEmbedding) {
            // Save the embedding for future use
            await base44.functions.invoke("saveTeacherEmbedding", {
              teacher_id: teacher.id,
              embedding: referenceEmbedding,
            });
          }
        } catch (e) {
          // Migration failed — fall through to error below
        }
      }

      if (!referenceEmbedding) {
        setError("Face recognition is not set up. Please set up a reference photo first.");
        setStep("preview");
        return;
      }

      // 5. Compare embeddings locally (no upload, no AI API)
      setStatusText("Verifying identity…");
      const result = compareEmbeddings(referenceEmbedding, selfieEmbedding);

      if (result.matched) {
        toast.success(`Identity verified (${result.similarity}% match)`);
        stopCamera();
        onVerified();
      } else {
        setError(`Face not recognized (${result.similarity}% match). Please try again in good lighting.`);
        setStep("preview");
      }
    } catch (err) {
      setError(err?.message || "Verification failed. Please try again.");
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
            {step === "camera" && cameraStarted && !error && (
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            )}
            {step === "camera" && !cameraStarted && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
                <Camera className="h-10 w-10 opacity-60" />
                <p className="text-sm opacity-70">Tap "Start Camera" to begin</p>
              </div>
            )}
            {(step === "preview" || step === "verifying") && capturedUrl && (
              <img src={capturedUrl} alt="Captured selfie" className="w-full h-full object-cover" />
            )}
            {step === "verifying" && (
              <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="h-8 w-8 animate-spin" />
                <p className="text-sm font-medium">{statusText || "Verifying identity…"}</p>
              </div>
            )}
            {/* Face guide overlay */}
            {step === "camera" && cameraStarted && !error && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-40 h-48 rounded-full border-2 border-white/60 border-dashed" />
              </div>
            )}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          {/* Actions */}
          <div className="flex gap-3">
            {step === "camera" && !cameraStarted && (
              <Button className="flex-1 rounded-xl" onClick={startCamera}>
                <Camera className="h-4 w-4 mr-2" />Start Camera
              </Button>
            )}
            {step === "camera" && cameraStarted && !error && (
              <Button className="flex-1 rounded-xl" onClick={capturePhoto}>
                <Camera className="h-4 w-4 mr-2" />Take Photo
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