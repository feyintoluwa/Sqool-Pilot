/**
 * Derives which attendance campuses are available for a school based on its
 * registered school type.
 *
 * @param {string|null} schoolType - School.school_type value
 * @returns {string[]} Array of campus keys: "primary" and/or "secondary"
 */
export function getAvailableCampuses(schoolType) {
  switch (schoolType) {
    case "nursery_primary":
      return ["primary"];
    case "secondary":
      return ["secondary"];
    case "nursery_primary_secondary":
    case "other":
    default:
      return ["primary", "secondary"];
  }
}

/**
 * Returns the current date, time (HH:MM:SS), and minutes-since-midnight in
 * Africa/Lagos so client window checks always match server validation regardless
 * of phone timezone or clock drift.
 */
export function getLagosNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${get("second")}`,
    minutes: hour * 60 + minute,
  };
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getFenceForCampus(config, campus) {
  if (!config) return null;
  if (campus === "primary" && config.primary_latitude != null && config.primary_longitude != null) {
    return {
      campus: "primary",
      latitude: config.primary_latitude,
      longitude: config.primary_longitude,
      radius_meters: config.primary_radius_meters ?? 200,
    };
  }
  if (campus === "secondary" && config.secondary_latitude != null && config.secondary_longitude != null) {
    return {
      campus: "secondary",
      latitude: config.secondary_latitude,
      longitude: config.secondary_longitude,
      radius_meters: config.secondary_radius_meters ?? 200,
    };
  }
  return null;
}

/**
 * Resolves all valid geo-fences for a teacher (supports "primary", "secondary", "both",
 * and automatic single-campus fallback when a school only operates one level).
 */
export function resolveFences(config, teacherLevel, schoolType = null) {
  if (!config) return [];
  const available = getAvailableCampuses(schoolType);
  const effectiveLevel =
    teacherLevel || (available.length === 1 ? available[0] : null);

  if (effectiveLevel === "both") {
    return [getFenceForCampus(config, "primary"), getFenceForCampus(config, "secondary")].filter(Boolean);
  }
  if (effectiveLevel === "primary" || effectiveLevel === "secondary") {
    const f = getFenceForCampus(config, effectiveLevel);
    return f ? [f] : [];
  }
  return [];
}

/**
 * Resolves the primary/nearest geo-fence for a teacher based on their campus level.
 * For cross-campus ("both") staff, picks the nearest configured campus if coordinates
 * are supplied (otherwise Primary, then Secondary).
 */
export function resolveFence(config, teacherLevel, schoolType = null, userCoords = null) {
  const fences = resolveFences(config, teacherLevel, schoolType);
  if (fences.length === 0) return null;
  if (fences.length === 1) return fences[0];

  if (userCoords && userCoords.lat != null && userCoords.lng != null) {
    return fences
      .map((f) => ({
        ...f,
        _dist: haversineMeters(userCoords.lat, userCoords.lng, f.latitude, f.longitude),
      }))
      .sort((a, b) => a._dist - b._dist)[0];
  }
  return fences[0];
}

function earlierTime(a, b) {
  if (!a) return b || "";
  if (!b) return a || "";
  return a <= b ? a : b;
}

function laterTime(a, b) {
  if (!a) return b || "";
  if (!b) return a || "";
  return a >= b ? a : b;
}

/**
 * Resolves the daily clock-in window and late threshold for a teacher's level,
 * supporting "primary", "secondary", "both", and single-campus school fallback.
 */
export function resolveSchedule(config, teacherLevel, schoolType = null) {
  if (!config) return null;
  const available = getAvailableCampuses(schoolType);
  const effectiveLevel =
    teacherLevel || (available.length === 1 ? available[0] : null);

  if (effectiveLevel === "primary") {
    return {
      clock_in_start: config.primary_clock_in_start || config.clock_in_start || "",
      clock_in_end: config.primary_clock_in_end || config.clock_in_end || "",
      late_after: config.primary_late_after || config.late_after || "",
    };
  }

  if (effectiveLevel === "secondary") {
    return {
      clock_in_start: config.secondary_clock_in_start || config.clock_in_start || "",
      clock_in_end: config.secondary_clock_in_end || config.clock_in_end || "",
      late_after: config.secondary_late_after || config.late_after || "",
    };
  }

  if (effectiveLevel === "both") {
    const pStart = config.primary_clock_in_start || config.clock_in_start || "";
    const sStart = config.secondary_clock_in_start || config.clock_in_start || "";
    const pEnd = config.primary_clock_in_end || config.clock_in_end || "";
    const sEnd = config.secondary_clock_in_end || config.clock_in_end || "";
    const pLate = config.primary_late_after || config.late_after || "";
    const sLate = config.secondary_late_after || config.late_after || "";
    return {
      clock_in_start: earlierTime(pStart, sStart),
      clock_in_end: laterTime(pEnd, sEnd),
      late_after: laterTime(pLate, sLate),
    };
  }

  return {
    clock_in_start: config.clock_in_start || "",
    clock_in_end: config.clock_in_end || "",
    late_after: config.late_after || "",
  };
}

/**
 * Derives a teacher's campus level from their assigned classes when no
 * explicit level is set on the teacher record.
 * If the teacher teaches in BOTH primary and secondary classes, returns "both".
 *
 * @param {Array} classes - All classes in the school
 * @param {string} teacherId
 * @returns {string|null} "primary" | "secondary" | "both" | null
 */
export function deriveTeacherLevel(classes, teacherId) {
  const myClasses = (classes || []).filter(
    (c) =>
      !c.is_archived &&
      (c.teacher_id === teacherId || (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacherId)))
  );
  const levels = new Set(
    myClasses
      .map((c) => c.level)
      .filter((lv) => lv === "primary" || lv === "secondary")
  );
  if (levels.size > 1) return "both";
  if (levels.size === 1) return [...levels][0];
  return null;
}
