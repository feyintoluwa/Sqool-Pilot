import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import BackLink from "@/components/shared/BackLink";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { useSubscription } from "@/hooks/useSubscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import Icon from "@/components/ui/icon";
import { Lock, Loader2 } from "@/lib/icons";
import { toast } from "sonner";
import GeoFenceMap from "@/components/admin/GeoFenceMap";
import { getAvailableCampuses } from "@/lib/teacherGeofence";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_MONO_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 py-2 text-[13px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none tabular-nums";

const DEFAULTS = {
  primary_latitude: "",
  primary_longitude: "",
  primary_radius_feet: 492, // 150 m
  secondary_latitude: "",
  secondary_longitude: "",
  secondary_radius_feet: 492, // 150 m
  primary_clock_in_start: "07:00",
  primary_clock_in_end: "10:30",
  primary_late_after: "08:15",
  secondary_clock_in_start: "07:00",
  secondary_clock_in_end: "10:30",
  secondary_late_after: "08:15",
  enforce_geofence: true,
};

const metersToFeet = (m) => Math.round(m * 3.28084);
const feetToMeters = (ft) => Math.max(50, Math.min(500, Math.round(ft / 3.28084)));

const CAMPUS_LABELS = {
  primary: { label: "Primary Campus", short: "Primary", hint: "Used for staff assigned to the primary campus" },
  secondary: { label: "Secondary Campus", short: "Secondary", hint: "Used for staff assigned to the secondary campus" },
};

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

  const availableCampuses = getAvailableCampuses(school?.school_type);
  const [activeFence, setActiveFence] = useState(availableCampuses[0] || "primary");
  const [activeScheduleLevel, setActiveScheduleLevel] = useState(availableCampuses[0] || "primary");

  useEffect(() => {
    if (!availableCampuses.includes(activeFence)) {
      setActiveFence(availableCampuses[0] || "primary");
    }
    if (!availableCampuses.includes(activeScheduleLevel)) {
      setActiveScheduleLevel(availableCampuses[0] || "primary");
    }
  }, [school?.school_type]);

  const fenceTabs = availableCampuses.map((key) => ({ key, ...CAMPUS_LABELS[key] }));

  const { data: configs = [] } = useQuery({
    queryKey: ["attendance-config", school?.id],
    queryFn: () => base44.entities.AttendanceConfig.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const config = configs[0];

  useEffect(() => {
    if (config) {
      const baseStart = config.clock_in_start ?? "07:00";
      const baseEnd = config.clock_in_end ?? "10:30";
      const baseLate = config.late_after ?? "08:15";
      setForm({
        primary_latitude: config.primary_latitude ?? "",
        primary_longitude: config.primary_longitude ?? "",
        primary_radius_feet: metersToFeet(config.primary_radius_meters ?? 150),
        secondary_latitude: config.secondary_latitude ?? "",
        secondary_longitude: config.secondary_longitude ?? "",
        secondary_radius_feet: metersToFeet(config.secondary_radius_meters ?? 150),
        primary_clock_in_start: config.primary_clock_in_start || baseStart,
        primary_clock_in_end: config.primary_clock_in_end || baseEnd,
        primary_late_after: config.primary_late_after || baseLate,
        secondary_clock_in_start: config.secondary_clock_in_start || baseStart,
        secondary_clock_in_end: config.secondary_clock_in_end || baseEnd,
        secondary_late_after: config.secondary_late_after || baseLate,
        enforce_geofence: config.enforce_geofence !== false,
      });
    }
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const defaultKey = availableCampuses[0] || "primary";
      const payload = {
        school_id: school.id,
        primary_latitude: data.primary_latitude ? parseFloat(data.primary_latitude) : null,
        primary_longitude: data.primary_longitude ? parseFloat(data.primary_longitude) : null,
        primary_radius_meters: feetToMeters(parseInt(data.primary_radius_feet, 10) || 492),
        secondary_latitude: data.secondary_latitude ? parseFloat(data.secondary_latitude) : null,
        secondary_longitude: data.secondary_longitude ? parseFloat(data.secondary_longitude) : null,
        secondary_radius_meters: feetToMeters(parseInt(data.secondary_radius_feet, 10) || 492),
        primary_clock_in_start: data.primary_clock_in_start,
        primary_clock_in_end: data.primary_clock_in_end,
        primary_late_after: data.primary_late_after,
        secondary_clock_in_start: data.secondary_clock_in_start,
        secondary_clock_in_end: data.secondary_clock_in_end,
        secondary_late_after: data.secondary_late_after,
        // Keep legacy default fields populated from the first available campus
        clock_in_start:
          defaultKey === "secondary" ? data.secondary_clock_in_start : data.primary_clock_in_start,
        clock_in_end:
          defaultKey === "secondary" ? data.secondary_clock_in_end : data.primary_clock_in_end,
        late_after:
          defaultKey === "secondary" ? data.secondary_late_after : data.primary_late_after,
      };
      return config
        ? base44.entities.AttendanceConfig.update(config.id, payload)
        : base44.entities.AttendanceConfig.create(payload);
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["attendance-config"] });
      const activeStart =
        activeScheduleLevel === "secondary"
          ? variables.secondary_clock_in_start
          : variables.primary_clock_in_start;
      const activeEnd =
        activeScheduleLevel === "secondary"
          ? variables.secondary_clock_in_end
          : variables.primary_clock_in_end;
      setSavedSnapshot({
        ...variables,
        clock_in_start: activeStart,
        clock_in_end: activeEnd,
        campusLabel: CAMPUS_LABELS[activeFence]?.label || "Primary Campus",
        radiusMeters: feetToMeters(
          parseInt(
            activeFence === "primary" ? variables.primary_radius_feet : variables.secondary_radius_feet,
            10
          ) || 492
        ),
      });
      toast.success("Attendance setup saved");
    },
    onError: (err) => {
      toast.error(err?.message || "Could not save attendance setup.");
    },
  });

  const handleGPS = () => {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        if (activeFence === "primary") {
          setForm((f) => ({ ...f, primary_latitude: lat, primary_longitude: lng }));
        } else {
          setForm((f) => ({ ...f, secondary_latitude: lat, secondary_longitude: lng }));
        }
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setLocating(false);
        toast.success("Campus location detected");
      },
      () => {
        setLocating(false);
        toast.error("Could not detect location. Allow location permission or tap on the map.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  };

  if (schoolLoading) {
    return <PageSkeleton variant="band" rows={4} label="Loading attendance setup" />;
  }

  const fenceFields = {
    primary: { lat: "primary_latitude", lng: "primary_longitude", rad: "primary_radius_feet" },
    secondary: { lat: "secondary_latitude", lng: "secondary_longitude", rad: "secondary_radius_feet" },
  };
  const active = fenceFields[activeFence] || fenceFields.primary;
  const activeMeters = feetToMeters(parseInt(form[active.rad], 10) || 492);

  return (
    <div
      className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
      style={FONT_BODY}
    >
      {/* Top Royal Blue Administrative Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="hidden lg:flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
              {school?.name || "SQOOL PILOT"}
            </span>
            <span className="text-[14px] leading-[20px] font-normal text-white/95 truncate">
              Administration
            </span>
          </div>
          <BackLink
            to="/admin/teacher-attendance"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="arrow_back" style={{ fontSize: "16px" }} />
            <span>Back</span>
          </BackLink>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90">Staff &amp; Faculty Rules</span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white text-balance"
          >
            Attendance setup
          </h1>
        </div>
      </header>

      {isGeoLocked ? (
        <main className="flex-1 flex flex-col lg:px-6 lg:pt-4 max-w-3xl w-full lg:mx-auto">
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-12 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center rounded-none">
              <Lock className="h-6 w-6 text-[#0A52D4]" />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                Geofencing is a Pro Feature
              </h2>
              <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                GPS-based geofencing and campus clock-in rules for staff attendance are available on the Pro plan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowUpgrade(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4]"
            >
              <Lock className="h-4 w-4" />
              <span>Upgrade to Pro</span>
            </button>
          </section>

          <UpgradeModal
            open={showUpgrade}
            onClose={() => setShowUpgrade(false)}
            featureKey="geofencingClockIn"
            currentPlan={subscription?.current_plan}
          />
        </main>
      ) : (
        <main className="flex-1 flex flex-col lg:px-6 lg:pt-4 max-w-3xl lg:max-w-4xl w-full lg:mx-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSavedSnapshot(null);
              saveMutation.mutate(form);
            }}
            className="flex-1 flex flex-col gap-3"
          >
            {/* Section 1: Clock-In Window (Per-Level Daily Schedule) */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className={LABEL_CLS}>CLOCK-IN WINDOW</span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Daily schedule
                  </h2>
                </div>
                {availableCampuses.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeScheduleLevel === "primary") {
                        setForm((f) => ({
                          ...f,
                          secondary_clock_in_start: f.primary_clock_in_start,
                          secondary_late_after: f.primary_late_after,
                          secondary_clock_in_end: f.primary_clock_in_end,
                        }));
                        toast.info("Copied Primary schedule to Secondary");
                      } else {
                        setForm((f) => ({
                          ...f,
                          primary_clock_in_start: f.secondary_clock_in_start,
                          primary_late_after: f.secondary_late_after,
                          primary_clock_in_end: f.secondary_clock_in_end,
                        }));
                        toast.info("Copied Secondary schedule to Primary");
                      }
                    }}
                    className="px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#DBE1FF]/40 rounded-none"
                  >
                    Copy to {activeScheduleLevel === "primary" ? "Secondary" : "Primary"}
                  </button>
                )}
              </div>

              {availableCampuses.length > 1 && (
                <div
                  className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                  role="tablist"
                  aria-label="Select school level schedule"
                >
                  {fenceTabs.map((tab) => {
                    const selected = activeScheduleLevel === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveScheduleLevel(tab.key)}
                        className={`py-2 px-3 text-[12px] font-semibold uppercase tracking-[0.5px] rounded-none transition-colors duration-100 ${
                          selected
                            ? "bg-[#0A52D4] text-white"
                            : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                        }`}
                      >
                        {tab.short} Schedule
                      </button>
                    );
                  })}
                </div>
              )}

              {(() => {
                const startKey =
                  activeScheduleLevel === "secondary"
                    ? "secondary_clock_in_start"
                    : "primary_clock_in_start";
                const lateKey =
                  activeScheduleLevel === "secondary"
                    ? "secondary_late_after"
                    : "primary_late_after";
                const endKey =
                  activeScheduleLevel === "secondary"
                    ? "secondary_clock_in_end"
                    : "primary_clock_in_end";
                return (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="clock-opens" className={LABEL_CLS}>
                        OPENS
                      </label>
                      <input
                        id="clock-opens"
                        type="time"
                        value={form[startKey]}
                        onChange={(e) => setForm((f) => ({ ...f, [startKey]: e.target.value }))}
                        style={FONT_MONO}
                        className={INPUT_MONO_CLS}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="clock-late" className={LABEL_CLS}>
                        LATE AFTER
                      </label>
                      <input
                        id="clock-late"
                        type="time"
                        value={form[lateKey]}
                        onChange={(e) => setForm((f) => ({ ...f, [lateKey]: e.target.value }))}
                        style={FONT_MONO}
                        className={INPUT_MONO_CLS}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="clock-closes" className={LABEL_CLS}>
                        CLOSES
                      </label>
                      <input
                        id="clock-closes"
                        type="time"
                        value={form[endKey]}
                        onChange={(e) => setForm((f) => ({ ...f, [endKey]: e.target.value }))}
                        style={FONT_MONO}
                        className={INPUT_MONO_CLS}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Live Window Summary Strip */}
              <div className="p-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex flex-col gap-1.5 rounded-none">
                {availableCampuses.map((lvl) => {
                  const s = lvl === "secondary" ? form.secondary_clock_in_start : form.primary_clock_in_start;
                  const l = lvl === "secondary" ? form.secondary_late_after : form.primary_late_after;
                  const e = lvl === "secondary" ? form.secondary_clock_in_end : form.primary_clock_in_end;
                  return (
                    <div key={lvl} className="flex items-center gap-2">
                      <Icon name="schedule" className="text-[#0A52D4] shrink-0" style={{ fontSize: "16px" }} />
                      <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                        {availableCampuses.length > 1 && (
                          <strong className="text-[#191B23] dark:text-[#E1E2ED] mr-1.5">
                            {CAMPUS_LABELS[lvl]?.short}:
                          </strong>
                        )}
                        On-time {s || "07:00"}–{l || "08:15"} · Late {l || "08:15"}–{e || "10:30"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 2: Campus Geofence Setup & OpenStreetMap Preview */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3.5">
              <div className="flex items-end justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className={LABEL_CLS}>GEOFENCE SETUP</span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Campus boundary
                  </h2>
                </div>
                <span
                  style={FONT_MONO}
                  className="px-2.5 py-1 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[13px] leading-[18px] font-semibold tabular-nums rounded-none shrink-0"
                >
                  {activeMeters} m
                </span>
              </div>

              {/* Primary / Secondary Campus Selector */}
              {fenceTabs.length > 1 && (
                <div
                  className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                  role="tablist"
                  aria-label="Select campus"
                >
                  {fenceTabs.map((tab) => {
                    const selected = activeFence === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveFence(tab.key)}
                        className={`py-2 text-center text-[11px] leading-[14px] tracking-[0.6px] font-semibold transition-colors duration-100 rounded-none ${
                          selected
                            ? "bg-[#0A52D4] text-white"
                            : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Interactive OpenStreetMap Geofence Map */}
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-2 rounded-none">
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

              {/* Geofence Radius Slider (50 m – 500 m) */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="geofence-radius" className={LABEL_CLS}>
                    GEOFENCE RADIUS
                  </label>
                  <span
                    style={FONT_MONO}
                    className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                  >
                    {activeMeters} meters
                  </span>
                </div>
                <input
                  id="geofence-radius"
                  type="range"
                  min={50}
                  max={500}
                  step={25}
                  value={activeMeters}
                  onChange={(e) => {
                    const meters = parseInt(e.target.value, 10) || 150;
                    setForm((f) => ({ ...f, [active.rad]: metersToFeet(meters) }));
                  }}
                  className="w-full accent-[#0A52D4] cursor-pointer"
                />
                <div className="flex items-center justify-between text-[12px] text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                  <span>50 m</span>
                  <span>500 m</span>
                </div>
              </div>

              {/* Latitude & Longitude */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="campus-lat" className={LABEL_CLS}>
                    LATITUDE
                  </label>
                  <input
                    id="campus-lat"
                    type="text"
                    value={form[active.lat]}
                    onChange={(e) => setForm((f) => ({ ...f, [active.lat]: e.target.value }))}
                    placeholder="e.g. 6.524379"
                    style={FONT_MONO}
                    className={INPUT_MONO_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="campus-lng" className={LABEL_CLS}>
                    LONGITUDE
                  </label>
                  <input
                    id="campus-lng"
                    type="text"
                    value={form[active.lng]}
                    onChange={(e) => setForm((f) => ({ ...f, [active.lng]: e.target.value }))}
                    placeholder="e.g. 3.379206"
                    style={FONT_MONO}
                    className={INPUT_MONO_CLS}
                  />
                </div>
              </div>

              {/* Enforce Geofence Toggle */}
              <label className="p-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex items-center justify-between gap-3 cursor-pointer rounded-none">
                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                  <span
                    style={FONT_HEADLINE}
                    className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Require GPS check-in
                  </span>
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Block staff clock-in outside campus radius
                  </span>
                </div>
                <input
                  id="enforce-geofence"
                  type="checkbox"
                  checked={form.enforce_geofence}
                  onChange={(e) => setForm((f) => ({ ...f, enforce_geofence: e.target.checked }))}
                  className="w-5 h-5 border-[#C3C6D7] text-[#0A52D4] accent-[#0A52D4] focus:ring-0 rounded-none shrink-0"
                />
              </label>

              {/* Confirmation Banner */}
              {savedSnapshot && (
                <div className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1 rounded-none">
                  <div className="flex items-center gap-2">
                    <Icon name="check_circle" className="text-[#0A52D4] shrink-0" style={{ fontSize: "20px" }} />
                    <span
                      style={FONT_HEADLINE}
                      className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      Setup saved
                    </span>
                  </div>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    {savedSnapshot.campusLabel} clock-in window ({savedSnapshot.clock_in_start}–
                    {savedSnapshot.clock_in_end}) and {savedSnapshot.radiusMeters} m geofence updated.
                  </p>
                </div>
              )}

              {/* Form Actions */}
              <div className="pt-3 border-t border-[#C3C6D7] dark:border-[#434654] grid grid-cols-2 gap-2.5">
                <Link
                  to="/admin/teacher-attendance"
                  className="inline-flex items-center justify-center px-3 py-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-60"
                >
                  {saveMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save setup</span>
                  )}
                </button>
              </div>
            </section>
          </form>
        </main>
      )}
    </div>
  );
}
