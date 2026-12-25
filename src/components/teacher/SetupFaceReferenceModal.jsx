import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import Icon from "@/components/ui/icon";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { getFaceEmbedding, loadFaceModels } from "@/lib/faceRecognition";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import { canvasPreviewUrl, canvasToBlob, drawVideoFrame } from "@/lib/faceFrame";
import FaceCameraStage from "@/components/teacher/FaceCameraStage";
import useFaceCameraReadiness from "@/hooks/useFaceCameraReadiness";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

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
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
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
    setError(null);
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
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) handleClose(); }}>
      <DialogContent
        style={FONT_BODY}
        className="w-[calc(100vw-2rem)] max-w-[390px] p-0 gap-0 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] rounded-none overflow-hidden [&>button.absolute]:hidden"
      >
        {/* Royal Blue Modal Header Band */}
        <div className="bg-[#0A52D4] text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Icon name="face" style={{ fontSize: "18px" }} />
            <span
              style={FONT_MONO}
              className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white"
            >
              FACE VERIFICATION
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close popup"
            className="w-8 h-8 border border-white/40 bg-[#0A52D4] text-white hover:bg-[#003CA4] flex items-center justify-center rounded-none transition-colors"
          >
            <Icon name="close" style={{ fontSize: "18px" }} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 flex flex-col gap-3">
          {/* Title & Instruction */}
          <div className="flex flex-col gap-1">
            <DialogTitle
              style={FONT_HEADLINE}
              className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
            >
              {isUpdate ? "Update facial recognition" : "Start facial recognition"}
            </DialogTitle>
            <DialogDescription className="text-[12.5px] leading-[17px] text-[#434654] dark:text-[#C3C6D7]">
              {isUpdate
                ? "Capture a new front-facing photo. An administrator will review it before replacing your current reference photo."
                : "Capture a clear front-facing photo for campus check-in. An administrator will review it before activation."}
            </DialogDescription>
          </div>

          {error && (
            <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-[#93000A]/50 text-[#93000A] dark:text-[#FFDAD6] px-3 py-2.5 flex items-start gap-2 text-[12px] leading-[16px]">
              <Icon name="error" className="shrink-0 mt-0.5" style={{ fontSize: "16px" }} />
              <span>{error}</span>
            </div>
          )}

          {/* Viewfinder Frame with Sharp Corner Reticle Brackets */}
          <div className="relative w-full min-h-[240px] aspect-[4/3] bg-[#0C0E15] border border-[#C3C6D7] dark:border-[#434654] overflow-hidden rounded-none">
            <FaceCameraStage
              videoRef={videoRef}
              active={cameraActive}
              ready={readiness.status === "ready"}
              guidance={readiness.message}
              lighting={readiness.lighting}
              lightingOk={readiness.lightingOk}
            />

            {/* Sharp Corner Reticle Brackets */}
            <span className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-[#B4C5FF] z-10" aria-hidden="true" />
            <span className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-[#B4C5FF] z-10" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-[#B4C5FF] z-10" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-[#B4C5FF] z-10" aria-hidden="true" />

            {step === "camera" && !cameraStarted && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                <Icon name="center_focus_strong" className="text-[#C3C6D7]" style={{ fontSize: "44px" }} />
                <span
                  style={FONT_MONO}
                  className="text-[11px] leading-[14px] tracking-[0.8px] font-semibold uppercase text-[#C3C6D7]"
                >
                  Camera standby
                </span>
                <p className="text-[12px] leading-[16px] text-[#8D90A0]">
                  Position your face inside the brackets
                </p>
              </div>
            )}

            {(step === "preview" || step === "saving") && !!capturedUrl && (
              <img src={capturedUrl} alt="Captured selfie" className="w-full h-full object-cover" />
            )}

            {step === "saving" && (
              <div className="absolute inset-0 bg-[#0C0E15]/75 flex flex-col items-center justify-center gap-2 text-white z-20">
                <Icon name="progress_activity" className="animate-spin text-[#B4C5FF]" style={{ fontSize: "30px" }} />
                <p style={FONT_MONO} className="text-[11px] uppercase tracking-[0.6px]">
                  {statusText || "Saving…"}
                </p>
              </div>
            )}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          {/* Privacy & Security Strip */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Icon name="verified_user" className="text-[#15803D] dark:text-emerald-400 shrink-0" style={{ fontSize: "16px" }} />
              <span className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED] truncate">
                Encrypted · Attendance use only
              </span>
            </div>
            <span
              style={FONT_MONO}
              className="text-[10.5px] leading-[14px] font-semibold uppercase text-[#15803D] dark:text-emerald-400 shrink-0"
            >
              Private
            </span>
          </div>

          {/* Stacked Sharp-Edge Action Buttons */}
          <div className="flex flex-col gap-1.5">
            {step === "camera" && !cameraStarted && (
              <button
                type="button"
                onClick={startCamera}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors"
              >
                <Icon name="photo_camera" style={{ fontSize: "18px" }} />
                <span>Start camera</span>
              </button>
            )}

            {step === "camera" && cameraStarted && !error && (
              <button
                type="button"
                onClick={capturePhoto}
                disabled={readiness.status === "ready"}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#0A52D4] hover:bg-[#003CA4] disabled:opacity-60 text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors"
              >
                <Icon name="photo_camera" style={{ fontSize: "18px" }} />
                <span>{readiness.status === "ready" ? "Capturing…" : "Capture photo"}</span>
              </button>
            )}

            {step === "camera" && error && (
              <button
                type="button"
                onClick={startCamera}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors"
              >
                <Icon name="refresh" style={{ fontSize: "18px" }} />
                <span>Retry camera</span>
              </button>
            )}

            {step === "preview" && (
              <>
                <button
                  type="button"
                  onClick={save}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors"
                >
                  <Icon name="check_circle" style={{ fontSize: "18px" }} />
                  <span>Save &amp; submit photo</span>
                </button>
                <button
                  type="button"
                  onClick={retake}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] font-semibold rounded-none transition-colors"
                >
                  <Icon name="refresh" style={{ fontSize: "17px" }} />
                  <span>Retake photo</span>
                </button>
              </>
            )}

            {step === "saving" && (
              <button
                type="button"
                disabled
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#0A52D4] opacity-70 text-white text-[14px] leading-[18px] font-semibold rounded-none"
              >
                <Icon name="progress_activity" className="animate-spin" style={{ fontSize: "18px" }} />
                <span>{statusText || "Saving…"}</span>
              </button>
            )}

            {step !== "preview" && (
              <button
                type="button"
                onClick={handleClose}
                disabled={step === "saving"}
                className="w-full inline-flex items-center justify-center px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] disabled:opacity-50 text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] font-semibold rounded-none transition-colors"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
