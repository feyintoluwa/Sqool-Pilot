/**
 * Derives which attendance campuses are available for a school based on its
 * registered school type. There is no "default" campus — only Primary and/or
 * Secondary, determined by the school type selected during registration.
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
 * Resolves the correct geo-fence for a teacher based on their campus level.
 *
 * Uses only the campus-specific fence configured for the teacher's assigned
 * level. There is no default/general fallback — a teacher must be assigned to
 * a campus (explicitly or via their class level) and that campus must have a
 * configured fence.
 *
 * @param {Object|null} config - AttendanceConfig record
 * @param {string|null} teacherLevel - "primary" | "secondary" | null
 * @returns {{ latitude: number, longitude: number, radius_meters: number } | null}
 */
export function resolveFence(config, teacherLevel) {
  if (!config) return null;

  if (teacherLevel === "primary" && config.primary_latitude != null && config.primary_longitude != null) {
    return {
      latitude: config.primary_latitude,
      longitude: config.primary_longitude,
      radius_meters: config.primary_radius_meters ?? 200,
    };
  }

  if (teacherLevel === "secondary" && config.secondary_latitude != null && config.secondary_longitude != null) {
    return {
      latitude: config.secondary_latitude,
      longitude: config.secondary_longitude,
      radius_meters: config.secondary_radius_meters ?? 200,
    };
  }

  return null;
}

/**
 * Resolves the daily clock-in window and late threshold for a teacher's level,
 * falling back to the school-wide default fields for backward compatibility.
 *
 * @param {Object|null} config - AttendanceConfig record
 * @param {string|null} teacherLevel - "primary" | "secondary" | null
 * @returns {{ clock_in_start: string, clock_in_end: string, late_after: string } | null}
 */
export function resolveSchedule(config, teacherLevel) {
  if (!config) return null;

  if (teacherLevel === "primary") {
    return {
      clock_in_start: config.primary_clock_in_start || config.clock_in_start || "",
      clock_in_end: config.primary_clock_in_end || config.clock_in_end || "",
      late_after: config.primary_late_after || config.late_after || "",
    };
  }

  if (teacherLevel === "secondary") {
    return {
      clock_in_start: config.secondary_clock_in_start || config.clock_in_start || "",
      clock_in_end: config.secondary_clock_in_end || config.clock_in_end || "",
      late_after: config.secondary_late_after || config.late_after || "",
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
 *
 * @param {Array} classes - All classes in the school
 * @param {string} teacherId
 * @returns {string|null} "primary" | "secondary" | null
 */
export function deriveTeacherLevel(classes, teacherId) {
  const myClass = classes.find(
    (c) => c.teacher_id === teacherId || (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacherId))
  );
  return myClass?.level || null;
}