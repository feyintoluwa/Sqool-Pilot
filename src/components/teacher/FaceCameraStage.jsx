// Live camera stage with a mirrored preview and an oval positioning guide.
// The mirror is a CSS transform on the displayed video only — the frame used
// for detection and descriptor generation stays un-mirrored.

const OVAL_SIZE = { width: "58%", height: "78%" };

export default function FaceCameraStage({ videoRef, active, ready, guidance, lighting, lightingOk }) {
  return (
    <div className="absolute inset-0">
      {active && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
          style={{ transform: "scaleX(-1)" }}
        />
      )}

      {active && (
        <>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className={`relative rounded-[50%] border-2 transition-colors duration-300 ${
                ready ? "border-emerald-400" : "border-primary"
              }`}
              style={{ ...OVAL_SIZE, boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.55)" }}
            >
              {ready && (
                <div className="absolute inset-0 overflow-hidden rounded-[50%]">
                  <div className="face-scan-line absolute left-0 right-0 h-[2px] bg-emerald-300" />
                </div>
              )}
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-1 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-6 text-center">
            <p className="text-xs font-medium text-white">{guidance}</p>
            {lighting && (
              <p className={`text-[11px] ${lightingOk ? "text-emerald-300" : "text-amber-300"}`}>{lighting}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}