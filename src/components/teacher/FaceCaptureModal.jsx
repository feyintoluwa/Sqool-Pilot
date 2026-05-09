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

  const [step, setStep] = useState("camera"); // camera | preview | verifying
  const [capturedUrl, setCapturedUrl] = useState(null);
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [error, setError] = useState(null);

  // Start camera when modal opens
  useEffect(() => {
    if (!open) return;
    setStep("camera");
    setCapturedUrl(null);
    setCapturedBlob(null);
    setError(null);
    startCamera();
    return () => stopCamera();
  }, [open]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setError("Camera access denied. Please allow camera access and try again.");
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
    setStep("camera");
    startCamera();
  };

  const verify = async () => {
    if (!capturedBlob) return;
    setStep("verifying");
    setError(null);

    // Upload selfie
    const file = new File([capturedBlob], "selfie.jpg", { type: "image/jpeg" });
    const { file_url } = await base44.integrations.Core.UploadFile({ file });

    // Call verification backend
    const res = await base44.functions.invoke("verifyTeacherFace", {
      teacher_id: teacher.id,
      selfie_url: file_url,
    });

    if (res.data?.matched) {
      toast.success(`Identity verified (${res.data.similarity}% match)`);
      stopCamera();
      onVerified();
    } else if (res.data?.error) {
      setError(res.data.error);
      setStep("preview");
    } else {
      setError(`Face not recognized (${res.data?.similarity || 0}% match). Please try again.`);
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
            {step === "camera" && (
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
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
            {step === "camera" && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-40 h-48 rounded-full border-2 border-white/60 border-dashed" />
              </div>
            )}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          {/* Actions */}
          <div className="flex gap-3">
            {step === "camera" && (
              <Button className="flex-1 rounded-xl" onClick={capturePhoto}>
                <Camera className="h-4 w-4 mr-2" />Take Photo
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
              <Button disabled className="flex-1 rounded-xl">
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />Verifying…
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}