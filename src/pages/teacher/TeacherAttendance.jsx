import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate, getClosedLabel } from "@/lib/schoolCalendar";
import { format } from "date-fns";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, Clock, CheckCircle2, AlertCircle, LogIn, LogOut, Loader2, ExternalLink } from "@/lib/icons";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { toast } from "sonner";
import FaceCaptureModal from "@/components/teacher/FaceCaptureModal";
import SetupFaceReferenceModal from "@/components/teacher/SetupFaceReferenceModal";
import TeacherFaceSetupGate from "@/components/attendance-setup/TeacherFaceSetupGate";
import { ScanFace, ShieldCheck, AlertTriangle, RefreshCw } from "@/lib/icons";
import { useGeolocationWatch, metersToFeet } from "@/hooks/useGeolocationWatch";
import { resolveFences, resolveSchedule } from "@/lib/teacherGeofence";
import { loadFaceModels } from "@/lib/faceRecognition";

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
  return new Date().toTimeString().slice(0, 8); // HH:MM:SS
}

const isInIframe = () => {
  try { return window.self !== window.top; } catch { return true; }
};

export default function TeacherAttendancePage() {
  const { school, teacher, teacherLevel, loading: schoolLoading } = useSchoolContext();
  const qc = useQueryClient();
  const today = format(new Date(), "yyyy-MM-dd");
  const inIframe = isInIframe();

  const [actionLoading, setActionLoading] = useState(false);
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [showFaceSetup, setShowFaceSetup] = useState(false);
  const [referencePhotoUrl, setReferencePhotoUrl] = useState(teacher?.reference_photo_url || "");
  const hasApprovedPhoto = !!teacher?.reference_photo_url && teacher?.photo_status !== "pending_approval" && teacher?.photo_status !== "rejected";
  const [photoStatus, setPhotoStatus] = useState(hasApprovedPhoto ? "approved" : (teacher?.photo_status || "none"));
  const [currentMinutes, setCurrentMinutes] = useState(nowMinutes());

  // Warm the face models while the page loads, so opening the clock-in camera
  // starts verifying straight away instead of downloading model weights.
  useEffect(() => {
    loadFaceModels().catch(() => {});
  }, []);

  // Tick every 30 seconds so window/late status stays current
  useEffect(() => {
    const interval = setInterval(() => setCurrentMinutes(nowMinutes()), 30000);
    return () => clearInterval(interval);
  }, []);

  // Keep reference photo status in sync with teacher record
  useEffect(() => {
    setReferencePhotoUrl(teacher?.reference_photo_url || "");
    const approved = !!teacher?.reference_photo_url && teacher?.photo_status !== "pending_approval" && teacher?.photo_status !== "rejected";
    setPhotoStatus(approved ? "approved" : (teacher?.photo_status || "none"));
  }, [teacher?.reference_photo_url, teacher?.photo_status]);

  const { data: configs = [] } = useQuery({
    queryKey: ["attendance-config", school?.id],
    queryFn: () => base44.entities.AttendanceConfig.filter({ school_id: school.id }),
    enabled: !!school,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { data: todayRecords = [], isLoading: recordsLoading } = useQuery({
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
    queryFn: () => base44.entities.ClockInApproval.filter({ teacher_id: teacher.id, date: today, status: "pending" }),
    enabled: !!teacher,
  });

  const { calendarData } = useSchoolCalendar();
  const todayInfo = classifyDate(today, calendarData);
  const isTodayClosed = !todayInfo.isExpectedSchoolDay;

  const config = configs.find((c) => c.setup_completed) || configs[0];
  const todayRecord = todayRecords[0];

  const fences = resolveFences(config, teacherLevel, school?.school_type);
  const schedule = resolveSchedule(config, teacherLevel, school?.school_type);
  const { accuracy: gpsAccuracy, status: gpsStatus, errorMsg, distanceMeters, inFence, matchedFence, bestCoords, start: locateUser } =
    useGeolocationWatch(fences);
  const fenceConfig = matchedFence || fences[0] || null;
  const gpsDistance = distanceMeters != null ? metersToFeet(distanceMeters) : null;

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

  if (schoolLoading)
    return <PageSkeleton variant="plain" rows={4} label="Loading my attendance" />;

  if (!teacher) {
    return (
      <div>
        <PageHeader title="My Attendance" />
        <Card className="p-8 text-center text-muted-foreground">No teacher profile linked to your account.</Card>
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

  const canClockIn = !todayRecord && inFence && inWindow && gpsStatus === "ok";
  const canClockOut = todayRecord && !todayRecord.clock_out_time && inFence && gpsStatus === "ok";

  return (
    <div>
      <PageHeader title="My Attendance" description="Clock in and out using your device GPS" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
        {/* Status card */}
        <Card className="p-6 space-y-5">
          <h3 className="font-semibold">Today — {format(new Date(), "EEEE, d MMM yyyy")}</h3>

          {/* Iframe GPS warning */}
          {inIframe && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2">
              <p className="text-sm font-medium text-amber-800 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                GPS requires opening in a full browser tab
              </p>
              <p className="text-xs text-amber-700">Location access is blocked inside embedded views. Please open this page directly in your browser.</p>
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 text-white px-4 py-2 text-sm font-medium hover:bg-amber-700 transition-colors"
              >
                <ExternalLink className="h-4 w-4" /> Open in Browser Tab
              </a>
            </div>
          )}

          {/* GPS Status */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground flex items-center gap-1.5"><MapPin className="h-4 w-4" />GPS Location</span>
              {gpsStatus === "idle" && <span className="text-xs text-muted-foreground">Tap button below</span>}
              {gpsStatus === "watching" && <span className="text-xs flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Detecting…</span>}
              {gpsStatus === "weak" && <Badge className="bg-amber-50 text-amber-800 border-amber-200 text-xs">Weak GPS — Refining…</Badge>}
              {gpsStatus === "ok" && inFence === true && <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">Within Premises ✓</Badge>}
              {gpsStatus === "ok" && inFence === false && <Badge className="bg-red-50 text-red-700 border-red-200 text-xs">Outside Premises</Badge>}
              {gpsStatus === "ok" && inFence === null && <Badge className="bg-secondary text-secondary-foreground text-xs">Location OK</Badge>}
              {gpsStatus === "error" && <Badge className="bg-red-50 text-red-700 border-red-200 text-xs">GPS Error</Badge>}
            </div>
            {gpsStatus === "weak" && (
              <p className="text-xs text-amber-700">
                Waiting for accurate GPS lock ({gpsAccuracy != null ? `±${metersToFeet(gpsAccuracy)} ft` : "weak signal"}) — move near a window or open area.
              </p>
            )}
            {gpsStatus === "ok" && gpsDistance !== null && (
              <p className="text-xs text-muted-foreground">
                {gpsDistance} ft from school
                {fenceConfig ? ` · limit: ${metersToFeet(fenceConfig.radius_meters ?? 200)} ft` : ""}
                {gpsAccuracy != null ? ` · ±${metersToFeet(gpsAccuracy)} ft accuracy` : ""}
              </p>
            )}
            {gpsStatus === "error" && (
              <p className="text-xs text-red-600">{errorMsg || "Location access denied or unavailable. Tap to refresh and allow location permission."}</p>
            )}
            <button
              type="button"
              onClick={locateUser}
              disabled={gpsStatus === "watching"}
              style={{ touchAction: "manipulation" }}
              className="w-full flex items-center justify-center gap-2 rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:opacity-50 disabled:pointer-events-none transition-colors"
            >
              {gpsStatus === "watching"
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Detecting…</>
                : <><MapPin className="h-3.5 w-3.5" />{gpsStatus === "idle" ? "Request Location Access" : "Refresh Location"}</>
              }
            </button>
          </div>

          {/* Clock-in window */}
          {config && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1.5"><Clock className="h-4 w-4" />Clock-in window</span>
              <span className={`font-medium ${inWindow ? "text-emerald-600" : "text-red-600"}`}>
                {schedule?.clock_in_start} – {schedule?.clock_in_end} {inWindow ? "✓ Open" : "✗ Closed"}
              </span>
            </div>
          )}

          {/* School Closed Banner */}
          {isTodayClosed && (
            <div className="border border-border bg-muted/50 p-3.5 text-sm">
              <p className="font-semibold text-foreground">{getClosedLabel(todayInfo)}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                School is closed today. You do not need to clock in and this day is excluded from attendance calculations.
              </p>
            </div>
          )}

          {/* Today's record */}
          {todayRecord ? (
            <div className="rounded-xl bg-muted/50 p-4 space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span className="font-semibold text-emerald-700">Clocked In</span>
                <Badge className={`text-xs ml-auto ${todayRecord.status === "on_time" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                  {todayRecord.status === "on_time" ? "On Time" : "Late"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">In: <strong className="text-foreground">{todayRecord.clock_in_time}</strong></p>
              {todayRecord.clock_out_time && <p className="text-sm text-muted-foreground">Out: <strong className="text-foreground">{todayRecord.clock_out_time}</strong></p>}
              {todayRecord.verification_method === "admin_approved" && (
                <p className="text-xs text-primary flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Admin approved</p>
              )}
            </div>
          ) : pendingApproval?.length > 0 ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-amber-600" />
                <span className="font-semibold text-amber-800">Awaiting admin approval</span>
              </div>
              <p className="text-sm text-amber-700">Your clock-in was submitted for manual approval because face verification took too long. An admin will review it shortly.</p>
            </div>
          ) : isTodayClosed ? (
            <div className="rounded-none bg-muted/40 border border-border p-4 text-sm text-muted-foreground text-center">
              School closed today — excluded from attendance
            </div>
          ) : (
            <div className="rounded-xl bg-muted/30 p-4 text-sm text-muted-foreground text-center">
              Not yet clocked in today
            </div>
          )}

          {/* Validation messages */}
          {gpsStatus === "ok" && inFence === false && (
            <p className="text-sm text-red-600 flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />You must be within school premises to clock in.</p>
          )}
          {gpsStatus === "ok" && inFence === null && (
            <p className="text-sm text-amber-600 flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />School location not configured. Contact your admin to set up GPS attendance.</p>
          )}
          {gpsStatus === "ok" && inFence && !inWindow && !todayRecord && (
            <p className="text-sm text-amber-600 flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />Clock-in window has closed.</p>
          )}

          {/* Action buttons */}
          <div className="flex gap-3">
            {!todayRecord && (
              <Button className="flex-1 rounded-xl" onClick={handleClockIn} disabled={!canClockIn}>
                <LogIn className="h-4 w-4" />Clock In
              </Button>
            )}
            {todayRecord && !todayRecord.clock_out_time && (
              <Button variant="outline" className="flex-1 rounded-xl" onClick={handleClockOut} loading={clockOutMutation.isPending} disabled={!canClockOut}>
                <LogOut className="h-4 w-4" />{clockOutMutation.isPending ? "Clocking out…" : "Clock Out"}
              </Button>
            )}
          </div>
        </Card>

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

        {/* Face recognition setup card */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ScanFace className="h-5 w-5 text-primary" />
            <h3 className="font-semibold">Face Recognition</h3>
          </div>

          {photoStatus === "pending_approval" ? (
            <>
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
                <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <p className="font-medium">Awaiting admin approval</p>
                  <p className="text-xs text-amber-700 mt-0.5">Your photo has been submitted. An admin must approve it before you can clock in with face verification.</p>
                </div>
              </div>
            </>
          ) : photoStatus === "approved" && referencePhotoUrl ? (
            <>
              <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                <div>
                  <p className="font-medium">Face recognition is set up</p>
                  <p className="text-xs text-emerald-700 mt-0.5">Your stored photo is private and used only to verify your identity when clocking in.</p>
                </div>
              </div>
              <Button variant="outline" className="w-full rounded-xl" onClick={() => setShowFaceSetup(true)}>
                <RefreshCw className="h-4 w-4 mr-2" />Update Reference Photo
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <p className="font-medium">{photoStatus === "rejected" ? "Photo was rejected" : "Face recognition not set up"}</p>
                  <p className="text-xs text-amber-700 mt-0.5">{photoStatus === "rejected" ? "Your previous submission was not approved. Please submit a new photo." : "You need a reference photo to clock in. Set it up once — it takes a few seconds."}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <p>Your photo is private and secure. It is never shared — only used to verify it's you when marking attendance.</p>
              </div>
              <Button className="w-full rounded-xl" onClick={() => setShowFaceSetup(true)}>
                <ScanFace className="h-4 w-4 mr-2" />{photoStatus === "rejected" ? "Submit New Photo" : "Set Up Face Recognition"}
              </Button>
            </>
          )}
        </Card>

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

        {/* History */}
        <Card className="p-6">
          <h3 className="font-semibold mb-4">Recent History</h3>
          {allRecords.length === 0 ? (
            <p className="text-sm text-muted-foreground">No records yet</p>
          ) : (
            <div className="space-y-3">
              {allRecords.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div>
                    <p className="text-sm font-medium">{r.date}</p>
                    <p className="text-xs text-muted-foreground">In: {r.clock_in_time}{r.clock_out_time ? ` · Out: ${r.clock_out_time}` : ""}</p>
                  </div>
                  <Badge className={`text-xs ${r.status === "on_time" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                    {r.status === "on_time" ? "On Time" : "Late"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}