import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Clock, MapPin, CheckCircle2, ArrowLeft, ArrowRight, School, AlertCircle, Edit, Info } from "@/lib/icons";
import { toast } from "sonner";
import GeoFenceMap from "@/components/admin/GeoFenceMap";
import { getAvailableCampuses } from "@/lib/teacherGeofence";

const metersToFeet = (m) => Math.round(m * 3.28084);
const feetToMeters = (ft) => Math.round(ft / 3.28084);
const DEFAULT_RADIUS_FEET = 95; // 29 metres

const CAMPUS_LABELS = {
  primary: { label: "Primary Campus", short: "Primary" },
  secondary: { label: "Secondary Campus", short: "Secondary" },
};

const STEPS = [
  { key: "time", label: "Attendance Time", icon: Clock },
  { key: "geofence", label: "Campus Geofencing", icon: MapPin },
  { key: "review", label: "Review & Complete", icon: CheckCircle2 },
];

export default function AdminAttendanceSetupWizard({ school, config, onComplete }) {
  const qc = useQueryClient();
  const availableCampuses = getAvailableCampuses(school?.school_type);

  const [step, setStep] = useState(config?.setup_step || "time");
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [configId, setConfigId] = useState(config?.id || null);
  const [activeCampus, setActiveCampus] = useState(availableCampuses[0]);

  const [form, setForm] = useState({
    clock_in_start: config?.clock_in_start || "07:00",
    clock_in_end: config?.clock_in_end || "09:00",
    late_after: config?.late_after || "08:00",
    primary_latitude: config?.primary_latitude || "",
    primary_longitude: config?.primary_longitude || "",
    primary_radius_feet: config?.primary_radius_meters ? metersToFeet(config.primary_radius_meters) : DEFAULT_RADIUS_FEET,
    secondary_latitude: config?.secondary_latitude || "",
    secondary_longitude: config?.secondary_longitude || "",
    secondary_radius_feet: config?.secondary_radius_meters ? metersToFeet(config.secondary_radius_meters) : DEFAULT_RADIUS_FEET,
  });

  useEffect(() => {
    if (!availableCampuses.includes(activeCampus)) {
      setActiveCampus(availableCampuses[0]);
    }
  }, [school?.school_type]);

  if (!school) {
    return (
      <Card className="p-8 text-center space-y-2">
        <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto" />
        <p className="text-sm text-muted-foreground">
          School not found. Please complete your school registration first.
        </p>
      </Card>
    );
  }

  const isCampusConfigured = (campus) => {
    if (campus === "primary") return !!form.primary_latitude && !!form.primary_longitude;
    if (campus === "secondary") return !!form.secondary_latitude && !!form.secondary_longitude;
    return false;
  };

  const allCampusesConfigured = availableCampuses.every(isCampusConfigured);

  const saveProgress = async (newStep, isCompleted = false) => {
    setSaving(true);
    const payload = {
      school_id: school.id,
      clock_in_start: form.clock_in_start,
      clock_in_end: form.clock_in_end,
      late_after: form.late_after,
      primary_latitude: form.primary_latitude ? parseFloat(form.primary_latitude) : null,
      primary_longitude: form.primary_longitude ? parseFloat(form.primary_longitude) : null,
      primary_radius_meters: feetToMeters(parseInt(form.primary_radius_feet) || DEFAULT_RADIUS_FEET),
      secondary_latitude: form.secondary_latitude ? parseFloat(form.secondary_latitude) : null,
      secondary_longitude: form.secondary_longitude ? parseFloat(form.secondary_longitude) : null,
      secondary_radius_meters: feetToMeters(parseInt(form.secondary_radius_feet) || DEFAULT_RADIUS_FEET),
      setup_step: isCompleted ? null : newStep,
      setup_completed: isCompleted,
    };
    try {
      if (configId) {
        await base44.entities.AttendanceConfig.update(configId, payload);
      } else {
        const created = await base44.entities.AttendanceConfig.create(payload);
        setConfigId(created.id);
      }
      qc.invalidateQueries({ queryKey: ["attendance-config"] });
      if (isCompleted) {
        setCompleted(true);
        onComplete?.();
      } else {
        setStep(newStep);
      }
    } catch (err) {
      toast.error("Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleGPS = () => {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        if (activeCampus === "primary") {
          setForm((f) => ({ ...f, primary_latitude: lat, primary_longitude: lng }));
        } else {
          setForm((f) => ({ ...f, secondary_latitude: lat, secondary_longitude: lng }));
        }
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setLocating(false);
        toast.success("Location captured");
      },
      () => {
        setLocating(false);
        toast.error("Could not get location. Make sure location services are enabled.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  };

  const fenceFields = {
    primary: { lat: "primary_latitude", lng: "primary_longitude", rad: "primary_radius_feet" },
    secondary: { lat: "secondary_latitude", lng: "secondary_longitude", rad: "secondary_radius_feet" },
  };
  const active = fenceFields[activeCampus];
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  if (completed) {
    return (
      <div className="max-w-2xl">
        <Card className="p-8 text-center space-y-3">
          <div className="h-14 w-14 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </div>
          <h2 className="text-lg font-semibold">Setup Complete!</h2>
          <p className="text-sm text-muted-foreground">Loading your attendance dashboard...</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      {/* Incomplete banner */}
      <div className="flex items-center gap-2 p-3 mb-6 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>Attendance setup is incomplete — Step {stepIndex + 1} of {STEPS.length}</span>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-1 mb-8">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const isCurrent = s.key === step;
          const isDone = i < stepIndex;
          return (
            <div key={s.key} className="flex items-center">
              <div
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium ${
                  isCurrent
                    ? "bg-primary text-primary-foreground"
                    : isDone
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                <span className="hidden sm:inline">{s.label}</span>
                <span className="sm:hidden">{i + 1}</span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`h-px w-3 ${isDone ? "bg-emerald-300" : "bg-border"}`} />
              )}
            </div>
          );
        })}
      </div>

      {/* ── Step 1: Time ── */}
      {step === "time" && (
        <Card className="border shadow-sm p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Clock className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Attendance Time</h3>
              <p className="text-xs text-muted-foreground">Set when teachers can clock in and when they're marked late</p>
            </div>
          </div>

          <div className="space-y-2 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
            <p>
              <strong className="text-foreground">Clock-In Opens</strong> — the earliest time a teacher
              can clock in each day. Teachers who arrive before this must wait.
            </p>
            <p>
              <strong className="text-foreground">Clock-In Closes</strong> — the latest time a teacher
              can clock in. After this the window locks for the day.
            </p>
            <p>
              <strong className="text-foreground">Late After</strong> — any teacher who clocks in after
              this time is marked <strong className="text-foreground">Late</strong> in their records.
            </p>
          </div>

          <div>
            <Label>Clock-In Opens</Label>
            <Input
              type="time"
              value={form.clock_in_start}
              onChange={(e) => setForm({ ...form, clock_in_start: e.target.value })}
              className="mt-1.5 h-10 rounded-xl"
            />
          </div>
          <div>
            <Label>Clock-In Closes</Label>
            <Input
              type="time"
              value={form.clock_in_end}
              onChange={(e) => setForm({ ...form, clock_in_end: e.target.value })}
              className="mt-1.5 h-10 rounded-xl"
            />
          </div>
          <div>
            <Label>Late After</Label>
            <Input
              type="time"
              value={form.late_after}
              onChange={(e) => setForm({ ...form, late_after: e.target.value })}
              className="mt-1.5 h-10 rounded-xl"
            />
            <p className="text-xs text-muted-foreground mt-1">Clock-ins after this time are marked "Late"</p>
          </div>
        </Card>
      )}

      {/* ── Step 2: Geofence ── */}
      {step === "geofence" && (
        <Card className="border shadow-sm p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Campus Geofencing</h3>
              <p className="text-xs text-muted-foreground">
                Set the GPS boundary for each campus ({availableCampuses.length}{" "}
                {availableCampuses.length === 1 ? "campus" : "campuses"})
              </p>
            </div>
          </div>

          {/* Campus selector + checklist */}
          <div className="flex flex-wrap gap-2">
            {availableCampuses.map((campus) => {
              const configured = isCampusConfigured(campus);
              const isActive = activeCampus === campus;
              return (
                <button
                  key={campus}
                  onClick={() => setActiveCampus(campus)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : configured
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-muted text-muted-foreground border border-border"
                  }`}
                >
                  {configured ? <CheckCircle2 className="h-3.5 w-3.5" /> : <School className="h-3.5 w-3.5" />}
                  {CAMPUS_LABELS[campus].short}
                </button>
              );
            })}
          </div>

          {/* Location instructions */}
          <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 space-y-2">
            <p className="text-sm font-medium text-blue-900 flex items-center gap-2">
              <Info className="h-4 w-4" />Before capturing location:
            </p>
            <ul className="text-sm text-blue-800 space-y-1 ml-6 list-disc">
              <li>You must be physically inside the selected school campus.</li>
              <li>For the most accurate results, stand near the center of the school compound.</li>
              <li>
                Allow <strong>Precise Location</strong> when prompted.
              </li>
              <li>Make sure Location Services are turned on.</li>
            </ul>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
            <strong>Important:</strong> Capture the location from the center of the school compound, not
            from the gate or outside the campus.
          </div>

          {/* Active campus geofence map */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium">{CAMPUS_LABELS[activeCampus].label}</h4>
            <GeoFenceMap
              latitude={form[active.lat]}
              longitude={form[active.lng]}
              radiusFeet={form[active.rad]}
              onLocate={handleGPS}
              locating={locating}
              onChange={(partial) => {
                const mapped = {};
                if (partial.latitude != null) mapped[active.lat] = partial.latitude;
                if (partial.longitude != null) mapped[active.lng] = partial.longitude;
                if (partial.radius_feet != null) mapped[active.rad] = partial.radius_feet;
                setForm((f) => ({ ...f, ...mapped }));
              }}
              gpsAccuracyMeters={gpsAccuracy}
            />
          </div>

          {!allCampusesConfigured && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p>
                Configure all campuses before continuing:{" "}
                {availableCampuses
                  .filter((c) => !isCampusConfigured(c))
                  .map((c) => CAMPUS_LABELS[c].short)
                  .join(", ")}
              </p>
            </div>
          )}
        </Card>
      )}

      {/* ── Step 3: Review ── */}
      {step === "review" && (
        <Card className="border shadow-sm p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Review & Complete</h3>
              <p className="text-xs text-muted-foreground">Check your settings before finishing</p>
            </div>
          </div>

          {/* Time summary */}
          <div className="rounded-xl border border-border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                Attendance Time
              </h4>
              <Button variant="ghost" size="sm" onClick={() => setStep("time")}>
                <Edit className="h-3.5 w-3.5 mr-1" />Edit
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Opens</p>
                <p className="font-medium">{form.clock_in_start}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Closes</p>
                <p className="font-medium">{form.clock_in_end}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Late after</p>
                <p className="font-medium">{form.late_after || "—"}</p>
              </div>
            </div>
          </div>

          {/* Geofence summary */}
          <div className="rounded-xl border border-border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" />
                Campus Geofences
              </h4>
              <Button variant="ghost" size="sm" onClick={() => setStep("geofence")}>
                <Edit className="h-3.5 w-3.5 mr-1" />Edit
              </Button>
            </div>
            {availableCampuses.map((campus) => {
              const lat = campus === "primary" ? form.primary_latitude : form.secondary_latitude;
              const lng = campus === "primary" ? form.primary_longitude : form.secondary_longitude;
              const rad = campus === "primary" ? form.primary_radius_feet : form.secondary_radius_feet;
              return (
                <div key={campus} className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">{CAMPUS_LABELS[campus].label}</p>
                    <p className="text-xs text-muted-foreground font-mono">
                      {lat}, {lng} · {feetToMeters(rad)}m ({rad} ft) radius
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Navigation */}
      <div className="flex justify-between mt-6">
        {stepIndex > 0 && (
          <Button
            variant="outline"
            onClick={() => saveProgress(STEPS[stepIndex - 1].key)}
            disabled={saving}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        )}
        {step === "time" && (
          <Button
            onClick={() => saveProgress("geofence")}
            disabled={saving || !form.clock_in_start || !form.clock_in_end}
            className="ml-auto"
          >
            {saving ? "Saving..." : "Continue"}
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        )}
        {step === "geofence" && (
          <Button
            onClick={() => saveProgress("review")}
            disabled={saving || !allCampusesConfigured}
            className="ml-auto"
          >
            {saving ? "Saving..." : "Continue"}
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        )}
        {step === "review" && (
          <Button onClick={() => saveProgress(null, true)} disabled={saving} className="ml-auto">
            {saving ? "Completing..." : "Complete Setup"}
            <CheckCircle2 className="h-4 w-4 ml-2" />
          </Button>
        )}
      </div>
    </div>
  );
}