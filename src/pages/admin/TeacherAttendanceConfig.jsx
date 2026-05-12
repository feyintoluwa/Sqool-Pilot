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
import { MapPin, Clock, Save, Locate, CheckCircle2, Lock } from "lucide-react";
import { toast } from "sonner";

const DEFAULTS = {
  latitude: "",
  longitude: "",
  radius_feet: 656,
  clock_in_start: "07:00",
  clock_in_end: "09:00",
  late_after: "08:00",
};

const metersToFeet = (m) => Math.round(m * 3.28084);
const feetToMeters = (ft) => Math.round(ft / 3.28084);

export default function TeacherAttendanceConfig() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const isGeoLocked = !canUse("geofencingClockIn");
  const [showUpgrade, setShowUpgrade] = useState(false);
  const qc = useQueryClient();
  const [form, setForm] = useState(DEFAULTS);
  const [locating, setLocating] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(null);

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
        clock_in_start: config.clock_in_start ?? "07:00",
        clock_in_end: config.clock_in_end ?? "09:00",
        late_after: config.late_after ?? "08:00",
      });
    }
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const payload = {
        ...data,
        latitude: parseFloat(data.latitude),
        longitude: parseFloat(data.longitude),
        radius_meters: feetToMeters(parseInt(data.radius_feet) || 656),
        school_id: school.id,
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
        setForm((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }));
        setLocating(false);
        toast.success("Location detected");
      },
      () => { setLocating(false); toast.error("Could not get location"); },
      { enableHighAccuracy: true }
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

  return (
    <div>
      <PageHeader title="Attendance Configuration" description="Configure geo-fence and clock-in window for teacher attendance" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
        <Card className="border-0 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">School Location</h3>
              <p className="text-xs text-muted-foreground">Centre point for geo-fence</p>
            </div>
          </div>
          <Button variant="outline" className="w-full rounded-xl" onClick={handleGPS} disabled={locating}>
            <Locate className="h-4 w-4 mr-2" />{locating ? "Detecting..." : "Use My Current Location"}
          </Button>
          <div>
            <Label>Latitude</Label>
            <Input value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="e.g. 6.5244" className="mt-1.5 h-10 rounded-xl font-mono" />
          </div>
          <div>
            <Label>Longitude</Label>
            <Input value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="e.g. 3.3792" className="mt-1.5 h-10 rounded-xl font-mono" />
          </div>
          <div>
            <Label>Geo-fence Radius (feet)</Label>
            <Input type="number" min={164} max={16404} value={form.radius_feet} onChange={(e) => setForm({ ...form, radius_feet: e.target.value })} className="mt-1.5 h-10 rounded-xl" />
            {config?.radius_meters ? <p className="text-xs text-muted-foreground mt-1">Currently saved: {metersToFeet(config.radius_meters)} ft</p> : null}
          </div>
        </Card>

        <Card className="border-0 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <Clock className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Clock-In Window</h3>
              <p className="text-xs text-muted-foreground">Allowed times for clock-in</p>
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
        disabled={saveMutation.isPending || !form.latitude || !form.longitude}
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
              <li>📍 Location: {savedSnapshot.latitude}, {savedSnapshot.longitude} (radius: {savedSnapshot.radius_feet} ft)</li>
              <li>⏰ Clock-in window: {savedSnapshot.clock_in_start} – {savedSnapshot.clock_in_end}</li>
              {savedSnapshot.late_after && <li>🕐 Late after: {savedSnapshot.late_after}</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}