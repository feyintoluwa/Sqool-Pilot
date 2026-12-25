import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate } from "@/lib/schoolCalendar";
import { useGeolocationWatch, metersToFeet } from "@/hooks/useGeolocationWatch";
import { format } from "date-fns";
import { MapPin, Loader2, ExternalLink, LogIn, ScanFace } from "@/lib/icons";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import FaceCaptureModal from "@/components/teacher/FaceCaptureModal";
import SlideToConfirm from "@/components/teacher/SlideToConfirm";
import { resolveFences, resolveSchedule } from "@/lib/teacherGeofence";
import { loadFaceModels } from "@/lib/faceRecognition";
import { toast } from "sonner";

function timeToMinutes(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
function nowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}
function nowTimeString() {
  return new Date().toTimeString().slice(0, 8);
}
const isInIframe = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

/**
 * Persistent slide-to-clock-in bar for teachers. Shows only during the admin's
 * open clock-in window and before the teacher has clocked in today. Disappears
 * on successful clock-in or when the window closes (30-second tick).
 */
export default function SwipeToClockInBar() {
  const { school, teacher, teacherLevel, loading } = useSchoolContext();
  const qc = useQueryClient();
  const today = format(new Date(), "yyyy-MM-dd");
  const [currentMinutes, setCurrentMinutes] = useState(nowMinutes());
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setCurrentMinutes(nowMinutes()), 30000);
    return () => clearInterval(interval);
  }, []);

  const { data: configs = [] } = useQuery({
    queryKey: ["attendance-config", school?.id],
    queryFn: () => base44.entities.AttendanceConfig.filter({ school_id: school.id }),
    enabled: !!school,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { data: todayRecords = [] } = useQuery({
    queryKey: ["teacher-attendance-today", teacher?.id, today],
    queryFn: () => base44.entities.TeacherAttendance.filter({ teacher_id: teacher.id, date: today }),
    enabled: !!teacher,
    refetchInterval: 30000,
  });

  const { calendarData } = useSchoolCalendar();
  const isTodayClosed = !classifyDate(today, calendarData).isExpectedSchoolDay;

  const config = configs.find((c) => c.setup_completed) || configs[0];
  const todayRecord = todayRecords[0];
  const fences = resolveFences(config, teacherLevel, school?.school_type);
  const schedule = resolveSchedule(config, teacherLevel, school?.school_type);

  const { accuracy, status, errorMsg, distanceMeters, inFence, matchedFence, bestCoords, start, stop } =
    useGeolocationWatch(fences);
  const fenceConfig = matchedFence || fences[0] || null;

  const inWindow = schedule
    ? (timeToMinutes(schedule.clock_in_start) === null || currentMinutes >= timeToMinutes(schedule.clock_in_start)) &&
      (timeToMinutes(schedule.clock_in_end) === null || currentMinutes <= timeToMinutes(schedule.clock_in_end))
    : false;

  const faceReady = !!teacher?.reference_photo_url && teacher?.photo_status !== "pending_approval" && teacher?.photo_status !== "rejected";
  const shouldShow = !loading && !!teacher && !!config && !todayRecord && inWindow && !isTodayClosed;

  // Start/stop GPS watch based on bar visibility
  useEffect(() => {
    if (shouldShow) start();
    else stop();
  }, [shouldShow, start, stop]);

  // Warm the face models while the teacher is still sliding, so verification
  // runs entirely locally without waiting on the one-time model download.
  useEffect(() => {
    if (shouldShow && faceReady) loadFaceModels().catch(() => {});
  }, [shouldShow, faceReady]);

  const handleSlideComplete = () => {
    if (status === "error") {
      toast.error(errorMsg || "Unable to get GPS location.");
      setResetTrigger((t) => t + 1);
      return;
    }
    if (status === "weak") {
      toast.error("GPS signal is weak. Step near a window or open area and wait a moment.");
      setResetTrigger((t) => t + 1);
      return;
    }
    if (inFence === false) {
      toast.error("You must be within school premises to clock in.");
      setResetTrigger((t) => t + 1);
      return;
    }
    if (inFence === null || status !== "ok") {
      toast.error("Waiting for a GPS fix. Please try again in a moment.");
      setResetTrigger((t) => t + 1);
      return;
    }
    setBusy(true);
    setShowFaceModal(true);
  };

  // GPS status chip
  let chip = { label: "Getting GPS…", cls: "bg-amber-50 text-amber-700 border-amber-200", spin: true };
  if (status === "weak") {
    chip = { label: "Weak GPS…", cls: "bg-amber-50 text-amber-800 border-amber-200", spin: true };
  } else if (status === "ok" && inFence === true) {
    chip = { label: "Within premises", cls: "bg-emerald-50 text-emerald-700 border-emerald-200", spin: false };
  } else if (status === "ok" && inFence === false) {
    chip = { label: "Outside premises", cls: "bg-red-50 text-red-700 border-red-200", spin: false };
  } else if (status === "ok" && inFence === null) {
    chip = { label: "GPS ready", cls: "bg-secondary text-secondary-foreground", spin: false };
  } else if (status === "error") {
    chip = { label: "GPS error", cls: "bg-red-50 text-red-700 border-red-200", spin: false };
  }

  const inIframe = isInIframe();

  return (
    <>
      <AnimatePresence>
        {shouldShow && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed left-0 right-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:left-auto lg:right-6 lg:max-w-sm z-40 px-3 lg:px-0"
          >
            <div className="rounded-2xl border border-border bg-card shadow-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <LogIn className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-none truncate">Clock-in is open</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {schedule?.clock_in_start} – {schedule?.clock_in_end}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium shrink-0 ${chip.cls}`}
                >
                  {chip.spin ? (
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  ) : (
                    <MapPin className="h-2.5 w-2.5" />
                  )}
                  {chip.label}
                </span>
              </div>

              {inIframe ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-800 flex items-center justify-between gap-2">
                  <span>Open in browser to use GPS.</span>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium underline shrink-0"
                  >
                    <ExternalLink className="h-3 w-3" /> Open
                  </a>
                </div>
              ) : !faceReady ? (
                <Link
                  to="/teacher/my-attendance"
                  className="block rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-800"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <ScanFace className="h-3.5 w-3.5" /> Set up face recognition to clock in
                  </span>
                  <p className="mt-0.5 text-amber-700">Tap to set up your reference photo.</p>
                </Link>
              ) : (
                <SlideToConfirm
                  label="Slide to Clock In"
                  completeLabel="Verifying…"
                  onComplete={handleSlideComplete}
                  disabled={busy || status !== "ok"}
                  resetTrigger={resetTrigger}
                />
              )}

              {distanceMeters != null && !inIframe && faceReady && (
                <p className="text-[11px] text-muted-foreground text-center">
                  {metersToFeet(distanceMeters)} ft from school
                  {accuracy != null ? ` · ±${metersToFeet(accuracy)} ft accuracy` : ""}
                  {fenceConfig ? ` · limit ${metersToFeet(fenceConfig.radius_meters ?? 200)} ft` : ""}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <FaceCaptureModal
        open={showFaceModal}
        onClose={() => {
          setShowFaceModal(false);
          setBusy(false);
          setResetTrigger((t) => t + 1);
        }}
        teacher={teacher}
        clockInLat={bestCoords?.lat ?? null}
        clockInLng={bestCoords?.lng ?? null}
        clockInAccuracy={bestCoords?.accuracy ?? null}
        onVerified={() => {
          setShowFaceModal(false);
          setBusy(false);
          qc.invalidateQueries({ queryKey: ["teacher-attendance-today"] });
          qc.invalidateQueries({ queryKey: ["teacher-attendance-history"] });
        }}
      />
    </>
  );
}