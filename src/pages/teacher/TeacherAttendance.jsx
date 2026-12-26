import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate, getClosedLabel } from "@/lib/schoolCalendar";
import { format } from "date-fns";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import {
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  LogIn,
  LogOut,
  Loader2,
  ExternalLink,
  ScanFace,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
} from "@/lib/icons";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { toast } from "sonner";
import FaceCaptureModal from "@/components/teacher/FaceCaptureModal";
import SetupFaceReferenceModal from "@/components/teacher/SetupFaceReferenceModal";
import TeacherFaceSetupGate from "@/components/attendance-setup/TeacherFaceSetupGate";
import { useGeolocationWatch, metersToFeet } from "@/hooks/useGeolocationWatch";
import { resolveFences, resolveSchedule, getLagosNow } from "@/lib/teacherGeofence";
import { loadFaceModels } from "@/lib/faceRecognition";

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

export default function TeacherAttendancePage() {
  const { school, teacher, teacherLevel, loading: schoolLoading } = useSchoolContext();
  const qc = useQueryClient();
  const [lagosNow, setLagosNow] = useState(getLagosNow);
  const today = lagosNow.date;
  const currentMinutes = lagosNow.minutes;
  const inIframe = isInIframe();

  const [showFaceModal, setShowFaceModal] = useState(false);
  const [showFaceSetup, setShowFaceSetup] = useState(false);
  const [referencePhotoUrl, setReferencePhotoUrl] = useState(teacher?.reference_photo_url || "");
  const hasApprovedPhoto =
    !!teacher?.reference_photo_url &&
    teacher?.photo_status !== "pending_approval" &&
    teacher?.photo_status !== "rejected";
  const [photoStatus, setPhotoStatus] = useState(
    hasApprovedPhoto ? "approved" : teacher?.photo_status || "none"
  );

  // Warm the face models while the page loads, so opening the clock-in camera
  // starts verifying straight away instead of downloading model weights.
  useEffect(() => {
    loadFaceModels().catch(() => {});
  }, []);

  // Tick every 30 seconds using authoritative Africa/Lagos time
  useEffect(() => {
    const interval = setInterval(() => setLagosNow(getLagosNow()), 30000);
    return () => clearInterval(interval);
  }, []);

  // Keep reference photo status in sync with teacher record
  useEffect(() => {
    setReferencePhotoUrl(teacher?.reference_photo_url || "");
    const approved =
      !!teacher?.reference_photo_url &&
      teacher?.photo_status !== "pending_approval" &&
      teacher?.photo_status !== "rejected";
    setPhotoStatus(approved ? "approved" : teacher?.photo_status || "none");
  }, [teacher?.reference_photo_url, teacher?.photo_status]);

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
  });

  const { data: allRecords = [] } = useQuery({
    queryKey: ["teacher-attendance-history", teacher?.id],
    queryFn: () => base44.entities.TeacherAttendance.filter({ teacher_id: teacher.id }, "-date", 20),
    enabled: !!teacher,
  });

  const { data: pendingApproval = [] } = useQuery({
    queryKey: ["clock-in-approval-pending", teacher?.id, today],
    queryFn: () =>
      base44.entities.ClockInApproval.filter({ teacher_id: teacher.id, date: today, status: "pending" }),
    enabled: !!teacher,
  });

  const { calendarData } = useSchoolCalendar();
  const todayInfo = classifyDate(today, calendarData);
  const isTodayClosed = !todayInfo.isExpectedSchoolDay;

  const config = configs.find((c) => c.setup_completed) || configs[0];
  const todayRecord = todayRecords[0];
  const hasPendingApproval =
    (Array.isArray(pendingApproval) ? pendingApproval : pendingApproval?.items || []).length > 0;

  const fences = resolveFences(config, teacherLevel, school?.school_type);
  const schedule = resolveSchedule(config, teacherLevel, school?.school_type);
  const {
    accuracy: gpsAccuracy,
    status: gpsStatus,
    errorMsg,
    distanceMeters,
    inFence,
    matchedFence,
    bestCoords,
    start: locateUser,
    stop: stopLocate,
  } = useGeolocationWatch(fences);
  const fenceConfig = matchedFence || fences[0] || null;
  const gpsDistance = distanceMeters != null ? metersToFeet(distanceMeters) : null;

  // Auto-start GPS watch when the teacher can still clock in or out today
  const needsGps =
    !schoolLoading &&
    !!teacher &&
    hasApprovedPhoto &&
    !inIframe &&
    !isTodayClosed &&
    (!todayRecord || !todayRecord.clock_out_time);

  useEffect(() => {
    if (needsGps) locateUser();
    else stopLocate();
  }, [needsGps, locateUser, stopLocate]);

  const clockOutMutation = useMutation({
    mutationFn: async ({ id, lat, lng, accuracy }) => {
      const res = await base44.functions.invoke("clockOutTeacher", {
        teacher_id: teacher.id,
        attendance_id: id,
        clock_out_lat: lat,
        clock_out_lng: lng,
        clock_out_accuracy: accuracy ?? null,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teacher-attendance-today"] });
      qc.invalidateQueries({ queryKey: ["teacher-attendance-history"] });
      toast.success("Clocked out successfully!");
    },
    onError: (err) => {
      toast.error(err?.response?.data?.error || err?.message || "Could not clock out. Please try again.");
    },
  });

  const handleClockIn = async () => {
    if (!config) return toast.error("Attendance not set up by admin.");
    if (isTodayClosed) return toast.error("School is closed today.");
    if (hasPendingApproval) return toast.error("Your clock-in is already awaiting admin approval.");
    if (gpsStatus !== "ok" || !bestCoords) return toast.error("Unable to get GPS location. Tap to refresh.");
    if (inFence === false) return toast.error("You must be within school premises to clock in.");

    const start = timeToMinutes(schedule?.clock_in_start);
    const end = timeToMinutes(schedule?.clock_in_end);
    if ((start !== null && currentMinutes < start) || (end !== null && currentMinutes > end)) {
      return toast.error("Clock-in window has closed.");
    }

    setShowFaceModal(true);
  };

  const handleClockOut = () => {
    if (!bestCoords) return toast.error("Unable to get GPS location. Tap to refresh.");
    if (!config) return toast.error("Attendance not set up.");
    if (inFence === false) return toast.error("You must be within school premises to clock out.");

    clockOutMutation.mutate({
      id: todayRecord.id,
      lat: bestCoords.lat,
      lng: bestCoords.lng,
      accuracy: bestCoords.accuracy ?? null,
    });
  };

  if (schoolLoading) {
    return <PageSkeleton variant="plain" rows={4} label="Loading my attendance" />;
  }

  if (!teacher) {
    return (
      <div>
        <PageHeader title="My Attendance" />
        <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-8 text-center text-sm text-[#434654] dark:text-[#C3C6D7] rounded-none">
          No teacher profile linked to your account.
        </div>
      </div>
    );
  }

  // First-time face recognition setup gate — blocks attendance until photo is approved
  if (teacher.photo_status !== "approved" || !teacher.reference_photo_url) {
    return <TeacherFaceSetupGate teacher={teacher} />;
  }

  const inWindow = schedule
    ? (timeToMinutes(schedule.clock_in_start) === null || currentMinutes >= timeToMinutes(schedule.clock_in_start)) &&
      (timeToMinutes(schedule.clock_in_end) === null || currentMinutes <= timeToMinutes(schedule.clock_in_end))
    : true;

  const canClockIn = !todayRecord && !isTodayClosed && !hasPendingApproval && inFence && inWindow && gpsStatus === "ok";
  const canClockOut = todayRecord && !todayRecord.clock_out_time && inFence && gpsStatus === "ok";

  return (
    <div className="space-y-6">
      <PageHeader title="My Attendance" description="Clock in and out using your device GPS and face verification" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
        {/* Today's Status Card */}
        <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none flex flex-col">
          <div className="px-4 py-3 border-b border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                Today&apos;s shift
              </span>
              <h3 className="font-['Red_Hat_Text',sans-serif] text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                {format(new Date(`${today}T00:00:00`), "EEEE, d MMM yyyy")}
              </h3>
            </div>
            <span className="font-mono text-[13px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF]">
              {lagosNow.time.slice(0, 5)}
            </span>
          </div>

          <div className="p-4 space-y-4 flex-1 flex flex-col">
            {/* Iframe GPS warning */}
            {inIframe && (
              <div className="rounded-none bg-[#FEF3C7] dark:bg-[#78350F]/30 border border-[#F59E0B]/50 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-[#78350F] dark:text-[#FDE68A] flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  GPS requires opening in a full browser tab
                </p>
                <p className="text-xs text-[#78350F]/90 dark:text-[#FDE68A]/90">
                  Location access is blocked inside embedded views. Open this page directly in your browser.
                </p>
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-none bg-[#0A52D4] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[#003CA4] transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open in Browser Tab
                </a>
              </div>
            )}

            {/* GPS Status */}
            <div className="space-y-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 rounded-none">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7] flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> GPS Location
                </span>
                {gpsStatus === "idle" && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none bg-[#E7E7F2] text-[#434654] dark:bg-[#282A32] dark:text-[#C3C6D7]">
                    Idle
                  </span>
                )}
                {gpsStatus === "watching" && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none bg-[#FEF3C7] text-[#78350F]">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" /> Detecting…
                  </span>
                )}
                {gpsStatus === "weak" && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none bg-[#FEF3C7] text-[#78350F]">
                    Weak GPS
                  </span>
                )}
                {gpsStatus === "ok" && inFence === true && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]">
                    Within premises
                  </span>
                )}
                {gpsStatus === "ok" && inFence === false && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]">
                    Outside premises
                  </span>
                )}
                {gpsStatus === "ok" && inFence === null && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none bg-[#DBE1FF] text-[#1B2E5F]">
                    Location OK
                  </span>
                )}
                {gpsStatus === "error" && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none bg-[#FFDAD6] text-[#93000A]">
                    GPS error
                  </span>
                )}
              </div>

              {gpsStatus === "weak" && (
                <p className="text-xs text-[#78350F] dark:text-[#FDE68A]">
                  Waiting for accurate GPS lock ({gpsAccuracy != null ? `±${metersToFeet(gpsAccuracy)} ft` : "weak signal"}) — move near a window or open area.
                </p>
              )}
              {gpsStatus === "ok" && gpsDistance !== null && (
                <p className="font-mono text-[11px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                  {gpsDistance} ft from school
                  {fenceConfig ? ` · limit ${metersToFeet(fenceConfig.radius_meters ?? 200)} ft` : ""}
                  {gpsAccuracy != null ? ` · ±${metersToFeet(gpsAccuracy)} ft` : ""}
                </p>
              )}
              {gpsStatus === "error" && (
                <p className="text-xs text-[#93000A] dark:text-[#FFB4AB]">
                  {errorMsg || "Location access denied or unavailable. Tap to refresh and allow location permission."}
                </p>
              )}

              <button
                type="button"
                onClick={locateUser}
                disabled={gpsStatus === "watching"}
                style={{ touchAction: "manipulation" }}
                className="w-full flex items-center justify-center gap-2 rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2 text-xs font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4] hover:text-[#0A52D4] disabled:opacity-50 disabled:pointer-events-none transition-colors"
              >
                {gpsStatus === "watching" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Detecting…
                  </>
                ) : (
                  <>
                    <MapPin className="h-3.5 w-3.5" /> {gpsStatus === "idle" ? "Request Location Access" : "Refresh Location"}
                  </>
                )}
              </button>
            </div>

            {/* Clock-in window */}
            {config && (
              <div className="flex items-center justify-between text-xs border-b border-[#C3C6D7] dark:border-[#434654] pb-3">
                <span className="text-[#434654] dark:text-[#C3C6D7] uppercase font-semibold tracking-[0.5px] flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Clock-in window
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    inWindow ? "text-[#15803D] dark:text-[#86EFAC]" : "text-[#93000A] dark:text-[#FFB4AB]"
                  }`}
                >
                  {schedule?.clock_in_start} – {schedule?.clock_in_end} · {inWindow ? "OPEN" : "CLOSED"}
                </span>
              </div>
            )}

            {/* School Closed Banner */}
            {isTodayClosed && (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#EDEDF8] dark:bg-[#191B23] p-3 text-xs rounded-none">
                <p className="font-semibold text-[#191B23] dark:text-[#E1E2ED]">{getClosedLabel(todayInfo)}</p>
                <p className="text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                  School is closed today. You do not need to clock in and this day is excluded from attendance calculations.
                </p>
              </div>
            )}

            {/* Today's record */}
            {todayRecord ? (
              <div className="border border-[#15803D]/40 bg-[#DCFCE7]/60 dark:bg-[#14532D]/30 p-3.5 space-y-2 rounded-none">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#15803D] dark:text-[#86EFAC]" />
                  <span className="text-sm font-semibold text-[#14532D] dark:text-[#86EFAC]">Clocked In</span>
                  <span
                    className={`ml-auto px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded-none ${
                      todayRecord.status === "on_time"
                        ? "bg-[#DCFCE7] text-[#14532D] border border-[#15803D]/30"
                        : "bg-[#FEF3C7] text-[#78350F] border border-[#D97706]/30"
                    }`}
                  >
                    {todayRecord.status === "on_time" ? "On time" : "Late"}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-xs tabular-nums text-[#191B23] dark:text-[#E1E2ED]">
                  <span>In: <strong>{todayRecord.clock_in_time}</strong></span>
                  {todayRecord.clock_out_time && (
                    <span>Out: <strong>{todayRecord.clock_out_time}</strong></span>
                  )}
                </div>
                {todayRecord.verification_method === "admin_approved" && (
                  <p className="text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" /> Admin approved
                  </p>
                )}
              </div>
            ) : hasPendingApproval ? (
              <div className="rounded-none bg-[#FEF3C7] dark:bg-[#78350F]/30 border border-[#F59E0B]/50 p-3.5 space-y-1">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#78350F] dark:text-[#FDE68A]" />
                  <span className="text-sm font-semibold text-[#78350F] dark:text-[#FDE68A]">
                    Awaiting admin approval
                  </span>
                </div>
                <p className="text-xs text-[#78350F]/90 dark:text-[#FDE68A]/90">
                  Your clock-in was submitted for manual approval. An admin will review it shortly.
                </p>
              </div>
            ) : isTodayClosed ? (
              <div className="rounded-none bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] p-3.5 text-xs text-[#434654] dark:text-[#C3C6D7] text-center">
                School closed today — excluded from attendance
              </div>
            ) : (
              <div className="rounded-none bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] p-3.5 text-xs text-[#434654] dark:text-[#C3C6D7] text-center">
                Not yet clocked in today
              </div>
            )}

            {/* Validation messages */}
            {gpsStatus === "ok" && inFence === false && !isTodayClosed && (
              <p className="text-xs text-[#93000A] dark:text-[#FFB4AB] flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> You must be within school premises to clock in.
              </p>
            )}
            {gpsStatus === "ok" && inFence === null && !isTodayClosed && (
              <p className="text-xs text-[#78350F] dark:text-[#FDE68A] flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> School location not configured. Contact your admin.
              </p>
            )}
            {gpsStatus === "ok" && inFence && !inWindow && !todayRecord && !isTodayClosed && (
              <p className="text-xs text-[#78350F] dark:text-[#FDE68A] flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> Clock-in window has closed.
              </p>
            )}

            {/* Action buttons */}
            <div className="mt-auto flex gap-2.5 pt-1">
              {!todayRecord && (
                <Button
                  className="flex-1 rounded-none h-11 bg-[#0A52D4] hover:bg-[#003CA4] text-white font-semibold text-sm gap-2"
                  onClick={handleClockIn}
                  disabled={!canClockIn}
                >
                  <LogIn className="h-4 w-4" /> Clock in
                </Button>
              )}
              {todayRecord && !todayRecord.clock_out_time && (
                <Button
                  variant="outline"
                  className="flex-1 rounded-none h-11 border-[#C3C6D7] dark:border-[#434654] font-semibold text-sm gap-2"
                  onClick={handleClockOut}
                  loading={clockOutMutation.isPending}
                  disabled={!canClockOut}
                >
                  <LogOut className="h-4 w-4" />
                  {clockOutMutation.isPending ? "Clocking out…" : "Clock out"}
                </Button>
              )}
            </div>
          </div>
        </section>

        <FaceCaptureModal
          open={showFaceModal}
          onClose={() => setShowFaceModal(false)}
          teacher={teacher}
          clockInLat={bestCoords?.lat ?? null}
          clockInLng={bestCoords?.lng ?? null}
          clockInAccuracy={bestCoords?.accuracy ?? null}
          onVerified={() => {
            setShowFaceModal(false);
            qc.invalidateQueries({ queryKey: ["teacher-attendance-today"] });
            qc.invalidateQueries({ queryKey: ["teacher-attendance-history"] });
          }}
          onAdminApprovalSubmitted={() => {
            setShowFaceModal(false);
            qc.invalidateQueries({ queryKey: ["clock-in-approval-pending"] });
            toast.info("Your clock-in has been sent to an admin for approval.");
          }}
        />

        {/* Face Recognition Setup Card */}
        <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none flex flex-col">
          <div className="px-4 py-3 border-b border-[#C3C6D7] dark:border-[#434654] flex items-center gap-2">
            <ScanFace className="h-4 w-4 text-[#0A52D4] dark:text-[#B4C5FF]" />
            <h3 className="font-['Red_Hat_Text',sans-serif] text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
              Face Recognition
            </h3>
          </div>

          <div className="p-4 space-y-4 flex-1 flex flex-col">
            {photoStatus === "pending_approval" ? (
              <div className="flex items-start gap-2 rounded-none bg-[#FEF3C7] dark:bg-[#78350F]/30 border border-[#F59E0B]/50 p-3 text-xs text-[#78350F] dark:text-[#FDE68A]">
                <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Awaiting admin approval</p>
                  <p className="mt-0.5 opacity-90">
                    Your photo has been submitted. An admin must approve it before you can clock in with face verification.
                  </p>
                </div>
              </div>
            ) : photoStatus === "approved" && referencePhotoUrl ? (
              <>
                <div className="flex items-start gap-2 rounded-none bg-[#DCFCE7]/70 dark:bg-[#14532D]/30 border border-[#15803D]/30 p-3 text-xs text-[#14532D] dark:text-[#86EFAC]">
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Face recognition is active</p>
                    <p className="mt-0.5 opacity-90">
                      Your stored photo is private and used only to verify your identity when clocking in.
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  className="mt-auto w-full rounded-none h-11 border-[#C3C6D7] dark:border-[#434654] font-semibold text-sm gap-2"
                  onClick={() => setShowFaceSetup(true)}
                >
                  <RefreshCw className="h-4 w-4" /> Update Reference Photo
                </Button>
              </>
            ) : (
              <>
                <div className="flex items-start gap-2 rounded-none bg-[#FEF3C7] dark:bg-[#78350F]/30 border border-[#F59E0B]/50 p-3 text-xs text-[#78350F] dark:text-[#FDE68A]">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {photoStatus === "rejected" ? "Photo was rejected" : "Face recognition not set up"}
                    </p>
                    <p className="mt-0.5 opacity-90">
                      {photoStatus === "rejected"
                        ? "Your previous submission was not approved. Please submit a new photo."
                        : "You need a reference photo to clock in. Set it up once — it takes a few seconds."}
                    </p>
                  </div>
                </div>
                <Button
                  className="mt-auto w-full rounded-none h-11 bg-[#0A52D4] hover:bg-[#003CA4] text-white font-semibold text-sm gap-2"
                  onClick={() => setShowFaceSetup(true)}
                >
                  <ScanFace className="h-4 w-4" />
                  {photoStatus === "rejected" ? "Submit New Photo" : "Set Up Face Recognition"}
                </Button>
              </>
            )}
          </div>
        </section>

        <SetupFaceReferenceModal
          open={showFaceSetup}
          onClose={() => setShowFaceSetup(false)}
          teacher={teacher}
          onSaved={(result) => {
            if (result.status === "pending_approval") {
              setPhotoStatus("pending_approval");
            } else if (result.status === "updated") {
              setReferencePhotoUrl(result.url);
              setPhotoStatus("approved");
            }
          }}
        />

        {/* Recent History */}
        <section className="md:col-span-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none">
          <div className="px-4 py-3 border-b border-[#C3C6D7] dark:border-[#434654]">
            <h3 className="font-['Red_Hat_Text',sans-serif] text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
              Recent History
            </h3>
          </div>
          {allRecords.length === 0 ? (
            <p className="p-4 text-sm text-[#434654] dark:text-[#C3C6D7]">No attendance records yet.</p>
          ) : (
            <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {allRecords.map((r) => (
                <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#191B23] dark:text-[#E1E2ED]">{r.date}</p>
                    <p className="font-mono text-xs tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                      In: {r.clock_in_time}
                      {r.clock_out_time ? ` · Out: ${r.clock_out_time}` : ""}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.4px] rounded-none shrink-0 ${
                      r.status === "on_time"
                        ? "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]"
                        : "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]"
                    }`}
                  >
                    {r.status === "on_time" ? "On time" : "Late"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
