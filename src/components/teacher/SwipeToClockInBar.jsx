import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate } from "@/lib/schoolCalendar";
import { useGeolocationWatch, metersToFeet } from "@/hooks/useGeolocationWatch";
import { MapPin, Loader2, ExternalLink, ScanFace, Clock } from "@/lib/icons";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import FaceCaptureModal from "@/components/teacher/FaceCaptureModal";
import SlideToConfirm from "@/components/teacher/SlideToConfirm";
import { resolveFences, resolveSchedule, getLagosNow } from "@/lib/teacherGeofence";
import { loadFaceModels } from "@/lib/faceRecognition";
import { toast } from "sonner";

function timeToMinutes(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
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
  const [lagosNow, setLagosNow] = useState(getLagosNow);
  const today = lagosNow.date;
  const currentMinutes = lagosNow.minutes;
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setLagosNow(getLagosNow()), 30000);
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

  const { data: pendingApprovals = [] } = useQuery({
    queryKey: ["clock-in-approval-pending", teacher?.id, today],
    queryFn: () =>
      base44.entities.ClockInApproval.filter({ teacher_id: teacher.id, date: today, status: "pending" }),
    enabled: !!teacher,
    refetchInterval: 30000,
  });
  const hasPendingApproval = (Array.isArray(pendingApprovals) ? pendingApprovals : pendingApprovals?.items || []).length > 0;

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

  // Start/stop GPS watch based on bar visibility (skip when approval is already pending)
  useEffect(() => {
    if (shouldShow && !hasPendingApproval) start();
    else stop();
  }, [shouldShow, hasPendingApproval, start, stop]);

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

  // Sharp Royal Blue Stitch GPS status badge
  let chip = {
    label: "Getting GPS…",
    cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]",
    spin: true,
  };
  if (status === "weak") {
    chip = {
      label: "Weak GPS…",
      cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]",
      spin: true,
    };
  } else if (status === "ok" && inFence === true) {
    chip = {
      label: "Within premises",
      cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]",
      spin: false,
    };
  } else if (status === "ok" && inFence === false) {
    chip = {
      label: "Outside premises",
      cls: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]",
      spin: false,
    };
  } else if (status === "ok" && inFence === null) {
    chip = {
      label: "GPS ready",
      cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
      spin: false,
    };
  } else if (status === "error") {
    chip = {
      label: "GPS error",
      cls: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]",
      spin: false,
    };
  }

  let helperText = "Swiping opens your camera for a quick live face check.";
  if (status === "error") {
    helperText = errorMsg || "Enable location access to clock in.";
  } else if (status === "weak") {
    helperText = "Weak GPS signal. Move near a window or open area.";
  } else if (status === "ok" && inFence === false) {
    helperText = "Move within school premises to unlock clock-in.";
  }

  const metaParts = [];
  if (distanceMeters != null) {
    metaParts.push(`${metersToFeet(distanceMeters)} ft`);
  }
  if (accuracy != null) {
    metaParts.push(`±${metersToFeet(accuracy)} ft`);
  }
  if (metaParts.length === 0 && schedule?.clock_in_start && schedule?.clock_in_end) {
    metaParts.push(`${schedule.clock_in_start}–${schedule.clock_in_end}`);
  } else if (fenceConfig && distanceMeters != null) {
    metaParts.push(`limit ${metersToFeet(fenceConfig.radius_meters ?? 200)} ft`);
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
            className="fixed left-0 right-0 bottom-[calc(3.5rem+var(--mobile-bottom-pad,8px))] lg:bottom-6 lg:left-auto lg:right-6 lg:w-full lg:max-w-sm z-40"
          >
            <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] rounded-none px-4 py-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] truncate">
                  Swipe to start face verification
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-none px-2 py-0.5 text-[10px] leading-[14px] font-semibold uppercase tracking-[0.4px] whitespace-nowrap shrink-0 ${chip.cls}`}
                >
                  {chip.spin ? (
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  ) : (
                    <MapPin className="h-2.5 w-2.5" />
                  )}
                  {chip.label}
                </span>
              </div>

              {hasPendingApproval ? (
                <Link
                  to="/teacher/my-attendance"
                  className="block rounded-none bg-[#FEF3C7] dark:bg-[#78350F]/30 border border-[#F59E0B]/40 px-3 py-2.5 text-[12px] leading-[16px] text-[#78350F] dark:text-[#FDE68A] hover:bg-[#FDE68A]/40 transition-colors"
                >
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Clock className="h-3.5 w-3.5 shrink-0" /> Clock-in awaiting admin approval
                  </span>
                  <p className="mt-0.5 opacity-90">Tap to view your attendance status.</p>
                </Link>
              ) : inIframe ? (
                <div className="rounded-none bg-[#FEF3C7] dark:bg-[#78350F]/30 border border-[#F59E0B]/40 px-3 py-2.5 text-[12px] leading-[16px] text-[#78350F] dark:text-[#FDE68A] flex items-center justify-between gap-2">
                  <span>Open in browser to use GPS.</span>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                  >
                    <ExternalLink className="h-3 w-3" /> Open
                  </a>
                </div>
              ) : !faceReady ? (
                <Link
                  to="/teacher/my-attendance"
                  className="block rounded-none bg-[#FEF3C7] dark:bg-[#78350F]/30 border border-[#F59E0B]/40 px-3 py-2.5 text-[12px] leading-[16px] text-[#78350F] dark:text-[#FDE68A] hover:bg-[#FDE68A]/40 transition-colors"
                >
                  <span className="flex items-center gap-1.5 font-semibold">
                    <ScanFace className="h-3.5 w-3.5 shrink-0" /> Set up face recognition to clock in
                  </span>
                  <p className="mt-0.5 opacity-90">Tap to set up your reference photo.</p>
                </Link>
              ) : (
                <SlideToConfirm
                  label="Swipe to clock in"
                  completeLabel="Verifying…"
                  onComplete={handleSlideComplete}
                  disabled={busy || status !== "ok"}
                  resetTrigger={resetTrigger}
                />
              )}

              {!inIframe && faceReady && !hasPendingApproval && (
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    {helperText}
                  </p>
                  {metaParts.length > 0 && (
                    <span className="font-mono text-[11px] leading-[14px] tabular-nums text-[#6B7280] dark:text-[#9CA3AF] whitespace-nowrap">
                      {metaParts.join(" · ")}
                    </span>
                  )}
                </div>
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
        onAdminApprovalSubmitted={() => {
          setShowFaceModal(false);
          setBusy(false);
          setResetTrigger((t) => t + 1);
          qc.invalidateQueries({ queryKey: ["clock-in-approval-pending"] });
        }}
      />
    </>
  );
}
