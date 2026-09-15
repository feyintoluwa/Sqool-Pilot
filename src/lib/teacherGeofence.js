/**
 * Resolves the correct geo-fence for a teacher based on their campus level.
 *
 * Priority:
 * 1. If the teacher has an explicit level ("primary" / "secondary") and a
 *    level-specific fence is configured, use it.
 * 2. Otherwise fall back to the default (general) fence.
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
      radius_meters: config.primary_radius_meters ?? config.radius_meters ?? 200,
    };
  }

  if (teacherLevel === "secondary" && config.secondary_latitude != null && config.secondary_longitude != null) {
    return {
      latitude: config.secondary_latitude,
      longitude: config.secondary_longitude,
      radius_meters: config.secondary_radius_meters ?? config.radius_meters ?? 200,
    };
  }

  // Default / general fence
  if (config.latitude != null && config.longitude != null) {
    return {
      latitude: config.latitude,
      longitude: config.longitude,
      radius_meters: config.radius_meters ?? 200,
    };
  }

  return null;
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