import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { MapPin, Clock, Save, CheckCircle2, Lock, School } from "lucide-react";
import { toast } from "sonner";
import GeoFenceMap from "@/components/admin/GeoFenceMap";

const DEFAULTS = {
  latitude: "",
  longitude: "",
  radius_feet: 66,
  primary_latitude: "",
  primary_longitude: "",
  primary_radius_feet: 66,
  secondary_latitude: "",
  secondary_longitude: "",
  secondary_radius_feet: 66,
  clock_in_start: "07:00",
  clock_in_end: "09:00",
  late_after: "08:00",
};

const metersToFeet = (m) => Math.round(m * 3.28084);
const feetToMeters = (ft) => Math.round(ft / 3.28084);

const FENCE_TABS = [
  { key: "default", label: "Default", hint: "Used when a teacher's campus is not set or no campus fence is configured" },
  { key: "primary", label: "Primary Campus", hint: "Used for teachers assigned to the primary campus" },
  { key: "secondary", label: "Secondary Campus", hint: "Used for teachers assigned to the secondary campus" },
];

export default function TeacherAttendanceConfig() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const isGeoLocked = !canUse("geofencingClockIn");
  const [showUpgrade, setShowUpgrade] = useState(false);
  const qc = useQueryClient();
  const [form, setForm] = useState(DEFAULTS);
  const [locating, setLocating] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [activeFence, setActiveFence] = useState("default");

  const { data: configs = [] } = useQuery({
    queryKey: ["attendance-config", school?.id],
    queryFn: () => base44.entities.AttendanceConfig.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const config = configs[0];

  useEffect(() => {
    if (config) {
      setForm({
        latitude: config.latitude ?? "",
        longitude: config.longitude ?? "",
        radius_feet: metersToFeet(config.radius_meters ?? 200),
        primary_latitude: config.primary_latitude ?? "",
        primary_longitude: config.primary_longitude ?? "",
        primary_radius_feet: metersToFeet(config.primary_radius_meters ?? 200),
        secondary_latitude: config.secondary_latitude ?? "",
        secondary_longitude: config.secondary_longitude ?? "",
        secondary_radius_feet: metersToFeet(config.secondary_radius_meters ?? 200),
        clock_in_start: config.clock_in_start ?? "07:00",
        clock_in_end: config.clock_in_end ?? "09:00",
        late_after: config.late_after ?? "08:00",
      });
    }
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const payload = {
        school_id: school.id,
        latitude: data.latitude ? parseFloat(data.latitude) : null,
        longitude: data.longitude ? parseFloat(data.longitude) : null,
        radius_meters: feetToMeters(parseInt(data.radius_feet) || 656),
        primary_latitude: data.primary_latitude ? parseFloat(data.primary_latitude) : null,
        primary_longitude: data.primary_longitude ? parseFloat(data.primary_longitude) : null,
        primary_radius_meters: feetToMeters(parseInt(data.primary_radius_feet) || 656),
        secondary_latitude: data.secondary_latitude ? parseFloat(data.secondary_latitude) : null,
        secondary_longitude: data.secondary_longitude ? parseFloat(data.secondary_longitude) : null,
        secondary_radius_meters: feetToMeters(parseInt(data.secondary_radius_feet) || 656),
        clock_in_start: data.clock_in_start,
        clock_in_end: data.clock_in_end,
        late_after: data.late_after,
      };
      return config
        ? base44.entities.AttendanceConfig.update(config.id, payload)
        : base44.entities.AttendanceConfig.create(payload);
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["attendance-config"] });
      setSavedSnapshot(variables);
      toast.success("Attendance configuration saved successfully");
    },
  });

  const handleGPS = () => {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        if (activeFence === "default") {
          setForm((f) => ({ ...f, latitude: lat, longitude: lng }));
        } else if (activeFence === "primary") {
          setForm((f) => ({ ...f, primary_latitude: lat, primary_longitude: lng }));
        } else {
          setForm((f) => ({ ...f, secondary_latitude: lat, secondary_longitude: lng }));
        }
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setLocating(false);
        toast.success("Location detected");
      },
      () => { setLocating(false); toast.error("Could not get location"); },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  };

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  if (isGeoLocked) {
    return (
      <div>
        <PageHeader title="Attendance Configuration" description="Configure geo-fence and clock-in window for teacher attendance" />
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center">
            <Lock className="h-8 w-8 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-semibold">Geofencing is a Pro Feature</h2>
          <p className="text-sm text-muted-foreground text-center max-w-sm">
            GPS-based geofencing for teacher clock-in is available on the Pro plan. Upgrade to enable location-based attendance.
          </p>
          <Button onClick={() => setShowUpgrade(true)} className="rounded-xl bg-violet-600 hover:bg-violet-700 text-white">
            <Lock className="h-4 w-4 mr-2" /> Upgrade to Pro
          </Button>
        </div>
        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          featureKey="geofencingClockIn"
          currentPlan={subscription?.current_plan}
        />
      </div>
    );
  }

  const fenceFields = {
    default: { lat: "latitude", lng: "longitude", rad: "radius_feet" },
    primary: { lat: "primary_latitude", lng: "primary_longitude", rad: "primary_radius_feet" },
    secondary: { lat: "secondary_latitude", lng: "secondary_longitude", rad: "secondary_radius_feet" },
  };
  const active = fenceFields[activeFence];
  const activeTab = FENCE_TABS.find((t) => t.key === activeFence);

  return (
    <div>
      <PageHeader title="Attendance Configuration" description="Configure geo-fence and clock-in window for teacher attendance" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
        <Card className="border shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">School Location</h3>
              <p className="text-xs text-muted-foreground">Set a fence for each campus. Teachers are matched automatically.</p>
            </div>
          </div>

          {/* Campus selector */}
          <div className="flex gap-1.5 p-1 bg-muted rounded-xl">
            {FENCE_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveFence(tab.key)}
                className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
                  activeFence === tab.key
                    ? "bg-card text-primary shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.key !== "default" && <School className="h-3.5 w-3.5" />}
                {tab.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground -mt-2">{activeTab.hint}</p>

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
          {activeFence === "default" && config?.radius_meters ? (
            <p className="text-xs text-muted-foreground">Previously saved: {metersToFeet(config.radius_meters)} ft</p>
          ) : null}
        </Card>

        <Card className="border shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <Clock className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Clock-In Window</h3>
              <p className="text-xs text-muted-foreground">Allowed times for clock-in (shared across all campuses)</p>
            </div>
          </div>
          <div>
            <Label>Clock-In Opens</Label>
            <Input type="time" value={form.clock_in_start} onChange={(e) => setForm({ ...form, clock_in_start: e.target.value })} className="mt-1.5 h-10 rounded-xl" />
          </div>
          <div>
            <Label>Clock-In Closes</Label>
            <Input type="time" value={form.clock_in_end} onChange={(e) => setForm({ ...form, clock_in_end: e.target.value })} className="mt-1.5 h-10 rounded-xl" />
          </div>
          <div>
            <Label>Late After (optional)</Label>
            <Input type="time" value={form.late_after} onChange={(e) => setForm({ ...form, late_after: e.target.value })} className="mt-1.5 h-10 rounded-xl" />
            <p className="text-xs text-muted-foreground mt-1">Clock-ins after this time are marked "Late"</p>
          </div>
        </Card>
      </div>

      <Button
        onClick={() => { setSavedSnapshot(null); saveMutation.mutate(form); }}
        disabled={saveMutation.isPending}
        className="mt-6 rounded-xl"
      >
        <Save className="h-4 w-4 mr-2" />{saveMutation.isPending ? "Saving..." : "Save Configuration"}
      </Button>

      {savedSnapshot && (
        <div className="mt-4 max-w-3xl flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold mb-1">Configuration saved successfully</p>
            <ul className="text-xs text-emerald-700 space-y-0.5">
              {savedSnapshot.latitude && <li>📍 Default: {savedSnapshot.latitude}, {savedSnapshot.longitude} (radius: {savedSnapshot.radius_feet} ft)</li>}
              {savedSnapshot.primary_latitude && <li>📍 Primary: {savedSnapshot.primary_latitude}, {savedSnapshot.primary_longitude} (radius: {savedSnapshot.primary_radius_feet} ft)</li>}
              {savedSnapshot.secondary_latitude && <li>📍 Secondary: {savedSnapshot.secondary_latitude}, {savedSnapshot.secondary_longitude} (radius: {savedSnapshot.secondary_radius_feet} ft)</li>}
              <li>⏰ Clock-in window: {savedSnapshot.clock_in_start} – {savedSnapshot.clock_in_end}</li>
              {savedSnapshot.late_after && <li>🕐 Late after: {savedSnapshot.late_after}</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}