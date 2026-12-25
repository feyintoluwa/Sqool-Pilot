import { createClientFromRequest } from 'npm:@base44/sdk@0.8.71';

const LAGOS_TZ = 'Africa/Lagos';
const DEFAULT_RADIUS_METERS = 200;
const MAX_ACCEPTABLE_ACCURACY_METERS = 100;
const MAX_TOLERANCE_BUFFER_METERS = 25;

const toList = (res: any): any[] => (Array.isArray(res) ? res : res?.items || []);

const lagosNow = () => {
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
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}:${get('second')}`,
  };
};

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLngRad(dLon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

const dLngRad = (rad: number) => rad;

const resolveLevel = async (base44: any, teacher: any) => {
  if (teacher.level === 'primary' || teacher.level === 'secondary' || teacher.level === 'both') {
    return teacher.level;
  }
  const [classesRes, schoolsRes] = await Promise.all([
    base44.asServiceRole.entities.Class.filter({ school_id: teacher.school_id }).catch(() => []),
    base44.asServiceRole.entities.School.filter({ id: teacher.school_id }).catch(() => []),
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

const resolveFences = (config: any, level: string | null) => {
  if (!config) return [];
  const list: Array<{ campus: string; latitude: number; longitude: number; radius_meters: number }> = [];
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

/**
 * Server-side teacher clock-out with authoritative Africa/Lagos timestamp and
 * capped-tolerance geofence verification matching clockInWithFace.
 */
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, attendance_id, clock_out_lat, clock_out_lng, clock_out_accuracy } =
      await req.json().catch(() => ({}));
    if (!teacher_id) return Response.json({ error: 'Missing teacher' }, { status: 400 });

    const teachers = toList(await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id }));
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json(
        { error: 'You can only clock out for your own teacher account.', code: 'not_your_account' },
        { status: 403 },
      );
    }

    const now = lagosNow();
    const recordQuery = attendance_id
      ? { id: attendance_id, teacher_id: teacher.id }
      : { teacher_id: teacher.id, date: now.date };
    const records = toList(await base44.asServiceRole.entities.TeacherAttendance.filter(recordQuery));
    const record = records[0];
    if (!record) {
      return Response.json({ error: 'No clock-in record found for today.', code: 'not_clocked_in' }, { status: 404 });
    }
    if (record.clock_out_time) {
      return Response.json({ error: 'You have already clocked out today.', code: 'already_clocked_out' }, { status: 409 });
    }

    const configs = toList(await base44.asServiceRole.entities.AttendanceConfig.filter({ school_id: teacher.school_id }));
    const config = configs.find((c: any) => c.setup_completed) || configs[0];
    if (!config) {
      return Response.json({ error: 'Attendance is not set up by your school yet.', code: 'no_config' }, { status: 409 });
    }

    const level = await resolveLevel(base44, teacher);
    const fences = resolveFences(config, level);
    if (fences.length === 0) {
      return Response.json(
        { error: 'Your school has not set up its location for attendance yet.', code: 'no_fence' },
        { status: 409 },
      );
    }

    const lat = Number(clock_out_lat);
    const lng = Number(clock_out_lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return Response.json({ error: 'Your location is needed to clock out.', code: 'no_location' }, { status: 400 });
    }

    const rawAcc = clock_out_accuracy != null ? Number(clock_out_accuracy) : NaN;
    if (Number.isFinite(rawAcc) && rawAcc > MAX_ACCEPTABLE_ACCURACY_METERS) {
      return Response.json(
        {
          error: 'GPS signal is too weak to verify your location. Move to an open area and try again.',
          code: 'weak_gps',
        },
        { status: 400 },
      );
    }

    const accuracyBuffer =
      Number.isFinite(rawAcc) && rawAcc > 0 ? Math.min(rawAcc, MAX_TOLERANCE_BUFFER_METERS) : 0;
    const matchedFence = fences.find(
      (f) => haversineMeters(f.latitude, f.longitude, lat, lng) <= f.radius_meters + accuracyBuffer
    );
    if (!matchedFence) {
      return Response.json(
        { error: 'You must be within school premises to clock out.', code: 'outside_fence' },
        { status: 403 },
      );
    }

    await base44.asServiceRole.entities.TeacherAttendance.update(record.id, {
      clock_out_time: now.time,
      clock_out_lat: lat,
      clock_out_lng: lng,
    });

    return Response.json({
      status: 'clocked_out',
      clock_out_time: now.time,
      campus: matchedFence.campus,
    });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not clock out. Please try again.' },
      { status: 500 },
    );
  }
}
