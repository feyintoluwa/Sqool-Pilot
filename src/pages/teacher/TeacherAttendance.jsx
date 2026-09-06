import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { format } from "date-fns";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, Clock, CheckCircle2, AlertCircle, LogIn, LogOut, Loader2, ExternalLink } from "lucide-react";
import AppLoader from "@/components/shared/AppLoader";
import { toast } from "sonner";
import FaceCaptureModal from "@/components/teacher/FaceCaptureModal";
import SetupFaceReferenceModal from "@/components/teacher/SetupFaceReferenceModal";
import { ScanFace, ShieldCheck, AlertTriangle, RefreshCw } from "lucide-react";

// Haversine distance in meters (internal use only)
function getDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const metersToFeet = (m) => Math.round(m * 3.28084);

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
  const { school, teacher, loading: schoolLoading } = useSchoolContext();
  const qc = useQueryClient();
  const today = format(new Date(), "yyyy-MM-dd");
  const inIframe = isInIframe();

  const [gpsStatus, setGpsStatus] = useState("idle"); // idle | locating | ok | error
  const [gpsCoords, setGpsCoords] = useState(null);
  const [gpsAccuracy, setGpsAccuracy] = useState(null); // GPS error radius in meters
  const [gpsDistance, setGpsDistance] = useState(null); // stored in feet for display
  const [actionLoading, setActionLoading] = useState(false);
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [showFaceSetup, setShowFaceSetup] = useState(false);
  const [referencePhotoUrl, setReferencePhotoUrl] = useState(teacher?.reference_photo_url || "");
  const [photoStatus, setPhotoStatus] = useState(teacher?.photo_status || (teacher?.reference_photo_url ? "approved" : "none"));
  const [currentMinutes, setCurrentMinutes] = useState(nowMinutes());

  // Tick every 30 seconds so window/late status stays current
  useEffect(() => {
    const interval = setInterval(() => setCurrentMinutes(nowMinutes()), 30000);
    return () => clearInterval(interval);
  }, []);

  // Keep reference photo status in sync with teacher record
  useEffect(() => {
    setReferencePhotoUrl(teacher?.reference_photo_url || "");
    setPhotoStatus(teacher?.photo_status || (teacher?.reference_photo_url ? "approved" : "none"));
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

  const config = configs[0];
  const todayRecord = todayRecords[0];

  // Do NOT auto-locate — require explicit user tap to trigger browser permission prompt

  const locateUser = () => {
    if (!navigator.geolocation) {
      setGpsStatus("error");
      toast.error("GPS not supported by your browser.");
      return;
    }
    setGpsStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsAccuracy(pos.coords.accuracy ?? null);
        if (config?.latitude && config?.longitude) {
          const dist = getDistanceMeters(pos.coords.latitude, pos.coords.longitude, config.latitude, config.longitude);
          setGpsDistance(metersToFeet(dist));
        }
        setGpsStatus("ok");
      },
      (err) => {
        setGpsStatus("error");
        if (err.code === 1) {
          // PERMISSION_DENIED
          toast.error("Location access denied. Please enable location permissions in your browser settings and try again.");
        } else if (err.code === 2) {
          // POSITION_UNAVAILABLE
          toast.error("Location unavailable. Please check your GPS or network connection.");
        } else if (err.code === 3) {
          // TIMEOUT
          toast.error("Location request timed out. Please try again.");
        } else {
          toast.error("Could not get your location. Please allow location access and try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Recalculate distance when config loads after coords
  useEffect(() => {
    if (gpsCoords && config?.latitude && config?.longitude) {
      const dist = getDistanceMeters(gpsCoords.lat, gpsCoords.lng, config.latitude, config.longitude);
      setGpsDistance(metersToFeet(dist));
    }
  }, [config, gpsCoords]);

  const clockInMutation = useMutation({
    mutationFn: (data) => base44.entities.TeacherAttendance.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teacher-attendance-today"] });
      qc.invalidateQueries({ queryKey: ["teacher-attendance-history"] });
      toast.success("Clocked in successfully!");
    },
  });

  const clockOutMutation = useMutation({
    mutationFn: ({ id, lat, lng }) =>
      base44.entities.TeacherAttendance.update(id, {
        clock_out_time: nowTimeString(),
        clock_out_lat: lat,
        clock_out_lng: lng,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teacher-attendance-today"] });
      qc.invalidateQueries({ queryKey: ["teacher-attendance-history"] });
      toast.success("Clocked out successfully!");
    },
  });

  const handleClockIn = async () => {
    if (!config) return toast.error("Attendance not configured by admin.");
    if (!gpsCoords) return toast.error("Unable to get GPS location.");

    const dist = getDistanceMeters(gpsCoords.lat, gpsCoords.lng, config.latitude, config.longitude);
    if (dist > (config.radius_meters ?? 200) + (gpsAccuracy ?? 0)) {
      return toast.error("You must be within school premises to clock in.");
    }

    const start = timeToMinutes(config.clock_in_start);
    const end = timeToMinutes(config.clock_in_end);
    if ((start !== null && currentMinutes < start) || (end !== null && currentMinutes > end)) {
      return toast.error("Clock-in window has closed.");
    }

    // Open face verification modal before proceeding
    setShowFaceModal(true);
  };

  const doClockIn = () => {
    const lateAfter = timeToMinutes(config.late_after);
    const status = lateAfter !== null && currentMinutes > lateAfter ? "late" : "on_time";

    clockInMutation.mutate({
      teacher_id: teacher.id,
      teacher_name: teacher.full_name,
      school_id: school.id,
      date: today,
      clock_in_time: nowTimeString(),
      clock_in_lat: gpsCoords.lat,
      clock_in_lng: gpsCoords.lng,
      status,
    });
  };

  const handleClockOut = () => {
    if (!gpsCoords) return toast.error("Unable to get GPS location.");
    if (!config) return toast.error("Attendance not configured.");

    const dist = getDistanceMeters(gpsCoords.lat, gpsCoords.lng, config.latitude, config.longitude);
    if (dist > (config.radius_meters ?? 200) + (gpsAccuracy ?? 0)) {
      return toast.error("You must be within school premises to clock out.");
    }

    clockOutMutation.mutate({ id: todayRecord.id, lat: gpsCoords.lat, lng: gpsCoords.lng });
  };

  if (schoolLoading) return <AppLoader />;

  if (!teacher) {
    return (
      <div>
        <PageHeader title="My Attendance" />
        <Card className="border-0 shadow-sm p-8 text-center text-muted-foreground">No teacher profile linked to your account.</Card>
      </div>
    );
  }

  const inFence = gpsCoords && config
    ? getDistanceMeters(gpsCoords.lat, gpsCoords.lng, config.latitude, config.longitude) <= (config.radius_meters ?? 200) + (gpsAccuracy ?? 0)
    : null;

  const inWindow = config
    ? (timeToMinutes(config.clock_in_start) === null || currentMinutes >= timeToMinutes(config.clock_in_start)) &&
      (timeToMinutes(config.clock_in_end) === null || currentMinutes <= timeToMinutes(config.clock_in_end))
    : true;

  const canClockIn = !todayRecord && inFence && inWindow && gpsStatus === "ok";
  const canClockOut = todayRecord && !todayRecord.clock_out_time && inFence && gpsStatus === "ok";

  return (
    <div>
      <PageHeader title="My Attendance" description="Clock in and out using your device GPS" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
        {/* Status card */}
        <Card className="border-0 shadow-sm p-6 space-y-5">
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
              {gpsStatus === "locating" && <span className="text-xs flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Detecting…</span>}
              {gpsStatus === "ok" && inFence === true && <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">Within Premises ✓</Badge>}
              {gpsStatus === "ok" && inFence === false && <Badge className="bg-red-50 text-red-700 border-red-200 text-xs">Outside Premises</Badge>}
              {gpsStatus === "ok" && inFence === null && <Badge className="bg-secondary text-secondary-foreground text-xs">Location OK</Badge>}
              {gpsStatus === "error" && <Badge className="bg-red-50 text-red-700 border-red-200 text-xs">GPS Error</Badge>}
            </div>
            {gpsStatus === "ok" && gpsDistance !== null && (
              <p className="text-xs text-muted-foreground">
                {gpsDistance} ft from school
                {config ? ` · limit: ${metersToFeet(config.radius_meters ?? 200)} ft` : ""}
                {gpsAccuracy != null ? ` · ±${metersToFeet(gpsAccuracy)} ft accuracy` : ""}
              </p>
            )}
            {gpsStatus === "error" && (
              <p className="text-xs text-red-600">Location access denied or unavailable. Tap "Refresh Location" and allow location permission when prompted.</p>
            )}
            <button
              type="button"
              onClick={locateUser}
              disabled={gpsStatus === "locating"}
              style={{ touchAction: "manipulation" }}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-input bg-background px-3 py-2 text-sm font-medium shadow-sm hover:bg-accent hover:text-accent-foreground disabled:opacity-50 disabled:pointer-events-none transition-colors"
            >
              {gpsStatus === "locating"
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
                {config.clock_in_start} – {config.clock_in_end} {inWindow ? "✓ Open" : "✗ Closed"}
              </span>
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
          {gpsStatus === "ok" && inFence && !inWindow && !todayRecord && (
            <p className="text-sm text-amber-600 flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />Clock-in window has closed.</p>
          )}

          {/* Action buttons */}
          <div className="flex gap-3">
            {!todayRecord && (
              <Button className="flex-1 rounded-xl" onClick={handleClockIn} loading={clockInMutation.isPending} disabled={!canClockIn}>
                <LogIn className="h-4 w-4" />{clockInMutation.isPending ? "Clocking in…" : "Clock In"}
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
          onVerified={() => {
            setShowFaceModal(false);
            doClockIn();
          }}
        />

        {/* Face recognition setup card */}
        <Card className="border-0 shadow-sm p-6 space-y-4">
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
        <Card className="border-0 shadow-sm p-6">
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