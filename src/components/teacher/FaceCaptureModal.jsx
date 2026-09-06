import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Camera, RefreshCw, CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

export default function FaceCaptureModal({ open, onClose, onVerified, teacher }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [step, setStep] = useState("camera"); // idle | camera | preview | verifying
  const [cameraStarted, setCameraStarted] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState(null);
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [error, setError] = useState(null);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraStarted(false);
      setStep("camera");
      setCapturedUrl(null);
      setCapturedBlob(null);
      setError(null);
    }
  }, [open]);

  const startCamera = async () => {
    setCameraStarted(true);
    setError(null);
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

    canvas.toBlob((blob) => {
      setCapturedBlob(blob);
      setCapturedUrl(URL.createObjectURL(blob));
      setStep("preview");
      stopCamera();
    }, "image/jpeg", 0.9);
  };

  const retake = () => {
    setCapturedUrl(null);
    setCapturedBlob(null);
    setCameraStarted(false);
    setStep("camera");
  };

  const verify = async () => {
    if (!capturedBlob) return;
    setStep("verifying");
    setError(null);

    try {
      // Upload selfie
      const file = new File([capturedBlob], "selfie.jpg", { type: "image/jpeg" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });

      // Call verification backend with a 20s cap so it can't hang forever
      const verifyPromise = base44.functions.invoke("verifyTeacherFace", {
        teacher_id: teacher.id,
        selfie_url: file_url,
      });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Verification timed out. Please check your connection and try again.")), 20000)
      );
      const res = await Promise.race([verifyPromise, timeoutPromise]);

      if (res.data?.matched) {
        toast.success(`Identity verified (${res.data.similarity}% match)`);
        stopCamera();
        onVerified();
      } else if (res.data?.error) {
        setError(res.data.error);
        setStep("preview");
      } else {
        setError(`Face not recognized (${res.data?.similarity || 0}% match). Please try again in good lighting.`);
        setStep("preview");
      }
    } catch (err) {
      setError(err?.message || "Verification failed. Please try again.");
      setStep("preview");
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
                <p className="text-sm font-medium">Verifying identity…</p>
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