// Shared server-side helpers for teacher attendance, geofencing, scheduling,
// school-day checks, and staff eligibility. Keeping all rules here prevents
// drift between clockInWithFace, clockOutTeacher, submitClockInApproval, and
// reviewClockInApproval.

export const LAGOS_TZ = 'Africa/Lagos';
export const DEFAULT_RADIUS_METERS = 200;
export const MAX_ACCEPTABLE_ACCURACY_METERS = 100;
export const MAX_TOLERANCE_BUFFER_METERS = 25;
export const MIN_CLOCK_OUT_MINUTES = 15;

const CLOSED_EVENT_TYPES = new Set([
  'holiday',
  'school_holiday',
  'mid_term_break',
  'emergency_closure',
]);

export const toList = (res: any): any[] =>
  Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];

export const lagosNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${get('second')}`,
    minutes: hour * 60 + minute,
  };
};

export const minutesOf = (hhmm?: string | null): number | null => {
  if (!hhmm) return null;
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

export const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

/**
 * Returns an error message when a teacher account is archived, inactive, or
 * suspended and must not be allowed to clock in or out; otherwise null.
 */
export const isTeacherBlocked = (teacher: any): string | null => {
  if (!teacher) return 'Teacher not found.';
  if (teacher.is_archived === true) {
    return 'Your staff profile has been archived. Contact your school administrator.';
  }
  const status = String(teacher.status || '').trim().toLowerCase();
  if (status === 'suspended') {
    return 'Your staff account is currently suspended. Contact your school administrator.';
  }
  if (status === 'inactive') {
    return 'Your staff account is inactive. Contact your school administrator.';
  }
  return null;
};

/**
 * Always selects the completed AttendanceConfig when multiple records exist,
 * matching the frontend's config resolution.
 */
export const getActiveAttendanceConfig = async (base44: any, schoolId: string): Promise<any | null> => {
  const svc = base44.asServiceRole || base44;
  const configs = toList(await svc.entities.AttendanceConfig.filter({ school_id: schoolId }));
  return configs.find((c: any) => c?.setup_completed) || configs[0] || null;
};

/**
 * Resolves a teacher's campus level: explicit teacher.level, derived from
 * assigned classes, or single-campus school fallback.
 */
export const resolveLevel = async (base44: any, teacher: any): Promise<string | null> => {
  if (teacher?.level === 'primary' || teacher?.level === 'secondary' || teacher?.level === 'both') {
    return teacher.level;
  }
  const svc = base44.asServiceRole || base44;
  const [classesRes, schoolsRes] = await Promise.all([
    svc.entities.Class.filter({ school_id: teacher.school_id }).catch(() => []),
    svc.entities.School.filter({ id: teacher.school_id }).catch(() => []),
  ]);
  const classes = toList(classesRes);
  const levels = new Set(
    classes
      .filter(
        (c: any) =>
          !c.is_archived &&
          (c.teacher_id === teacher.id || (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacher.id)))
      )
      .map((c: any) => c.level)
      .filter((lv: any) => lv === 'primary' || lv === 'secondary')
  );
  if (levels.size > 1) return 'both';
  if (levels.size === 1) return [...levels][0] as string;

  const school = toList(schoolsRes)[0];
  if (school?.school_type === 'nursery_primary') return 'primary';
  if (school?.school_type === 'secondary') return 'secondary';
  return null;
};

export interface CampusFence {
  campus: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
}

export const resolveFences = (config: any, level: string | null): CampusFence[] => {
  if (!config) return [];
  const list: CampusFence[] = [];
  if ((level === 'primary' || level === 'both') && config.primary_latitude != null && config.primary_longitude != null) {
    list.push({
      campus: 'primary',
      latitude: config.primary_latitude,
      longitude: config.primary_longitude,
      radius_meters: config.primary_radius_meters ?? DEFAULT_RADIUS_METERS,
    });
  }
  if ((level === 'secondary' || level === 'both') && config.secondary_latitude != null && config.secondary_longitude != null) {
    list.push({
      campus: 'secondary',
      latitude: config.secondary_latitude,
      longitude: config.secondary_longitude,
      radius_meters: config.secondary_radius_meters ?? DEFAULT_RADIUS_METERS,
    });
  }
  return list;
};

export const resolveSchedule = (config: any, level: string | null) => {
  if (!config) return { clock_in_start: '', clock_in_end: '', late_after: '' };
  if (level === 'primary') {
    return {
      clock_in_start: config.primary_clock_in_start || config.clock_in_start || '',
      clock_in_end: config.primary_clock_in_end || config.clock_in_end || '',
      late_after: config.primary_late_after || config.late_after || '',
    };
  }
  if (level === 'secondary') {
    return {
      clock_in_start: config.secondary_clock_in_start || config.clock_in_start || '',
      clock_in_end: config.secondary_clock_in_end || config.clock_in_end || '',
      late_after: config.secondary_late_after || config.late_after || '',
    };
  }
  if (level === 'both') {
    const pStart = config.primary_clock_in_start || config.clock_in_start || '';
    const sStart = config.secondary_clock_in_start || config.clock_in_start || '';
    const pEnd = config.primary_clock_in_end || config.clock_in_end || '';
    const sEnd = config.secondary_clock_in_end || config.clock_in_end || '';
    const pLate = config.primary_late_after || config.late_after || '';
    const sLate = config.secondary_late_after || config.late_after || '';
    return {
      clock_in_start: !pStart ? sStart : !sStart ? pStart : pStart <= sStart ? pStart : sStart,
      clock_in_end: !pEnd ? sEnd : !sEnd ? pEnd : pEnd >= sEnd ? pEnd : sEnd,
      late_after: !pLate ? sLate : !sLate ? pLate : pLate >= sLate ? pLate : sLate,
    };
  }
  return {
    clock_in_start: config.clock_in_start || '',
    clock_in_end: config.clock_in_end || '',
    late_after: config.late_after || '',
  };
};

/**
 * Checks whether a given YYYY-MM-DD date is an expected open school day
 * considering CalendarOverride, PublicHoliday, CalendarEvent closures, and
 * weekends (Sat/Sun).
 */
export const isExpectedSchoolDay = async (
  base44: any,
  schoolId: string,
  dateStr: string
): Promise<boolean> => {
  if (!schoolId || !dateStr) return true;
  const svc = base44.asServiceRole || base44;
  const [holidaysRes, eventsRes, overridesRes] = await Promise.all([
    svc.entities.PublicHoliday.filter({ school_id: schoolId }).catch(() => []),
    svc.entities.CalendarEvent.filter({ school_id: schoolId }).catch(() => []),
    svc.entities.CalendarOverride.filter({ school_id: schoolId }).catch(() => []),
  ]);
  const holidays = toList(holidaysRes);
  const events = toList(eventsRes);
  const overrides = toList(overridesRes);

  const override = overrides.find((o: any) => o?.date === dateStr);
  if (override) return override.operating_status === 'open';

  if (holidays.some((h: any) => h?.date === dateStr)) return false;

  const closureEvent = events.find((e: any) => {
    if (!e?.date) return false;
    const start = String(e.date).slice(0, 10);
    const end = e.end_date ? String(e.end_date).slice(0, 10) : start;
    if (dateStr < start || dateStr > end) return false;
    return e.is_school_open === false || (e.is_school_open == null && CLOSED_EVENT_TYPES.has(e.type));
  });
  if (closureEvent) return false;

  const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  if (dow === 0 || dow === 6) return false;

  return true;
};
