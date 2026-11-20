import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { getTeacherDescriptor } from '../../shared/faceDescriptors.ts';
import { compareDescriptor, euclideanDistance, isValidDescriptor } from '../../shared/faceVerification.ts';

// Records a teacher's clock-in only after the server has matched the live face
// capture against that teacher's own stored template.
//
// The client sends { teacher_id, embedding, clock_in_lat, clock_in_lng } and
// nothing it sends is trusted:
//   - the teacher is resolved from the signed-in account, so a teacher can only
//     ever clock in as themselves;
//   - the template is read here and never returned to the client;
//   - name, school, date, timing and status are rebuilt from server state.
// A face that does not match the signed-in teacher is rejected, which is what
// stops one teacher clocking in with another teacher's face.

const LAGOS_TZ = 'Africa/Lagos';
const DEFAULT_RADIUS_METERS = 200;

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
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
};

const minutesOf = (hhmm?: string | null) => {
  if (!hhmm) return null;
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

// Mirrors the client's campus fence resolution: only the fence configured for the
// teacher's own level counts, and there is no general fallback.
const resolveFence = (config: any, level: string | null) => {
  if (!config) return null;
  if (level === 'primary' && config.primary_latitude != null && config.primary_longitude != null) {
    return {
      latitude: config.primary_latitude,
      longitude: config.primary_longitude,
      radius_meters: config.primary_radius_meters ?? DEFAULT_RADIUS_METERS,
    };
  }
  if (level === 'secondary' && config.secondary_latitude != null && config.secondary_longitude != null) {
    return {
      latitude: config.secondary_latitude,
      longitude: config.secondary_longitude,
      radius_meters: config.secondary_radius_meters ?? DEFAULT_RADIUS_METERS,
    };
  }
  return null;
};

const resolveLevel = async (base44: any, teacher: any) => {
  if (teacher.level === 'primary' || teacher.level === 'secondary') return teacher.level;
  const classes = await base44.asServiceRole.entities.Class.filter({ school_id: teacher.school_id });
  const mine = (classes || []).find(
    (c: any) => c.teacher_id === teacher.id || (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacher.id)),
  );
  return mine?.level || null;
};

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, embedding, clock_in_lat, clock_in_lng } = await req.json().catch(() => ({}));
    if (!teacher_id) return Response.json({ error: 'Missing teacher' }, { status: 400 });

    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Identity binding: the signed-in account must be this teacher.
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json(
        { error: 'You can only clock in for your own teacher account.', code: 'not_your_account' },
        { status: 403 },
      );
    }

    if (teacher.photo_status !== 'approved' || !teacher.reference_photo_url) {
      return Response.json(
        { error: 'Your face recognition setup is not approved yet.', code: 'photo_not_approved' },
        { status: 403 },
      );
    }

    // The template belongs to this teacher and is read here only.
    const descriptor = await getTeacherDescriptor(base44, teacher.id);
    if (!descriptor || !isValidDescriptor(descriptor.embedding)) {
      return Response.json(
        {
          error: 'No face template is on file for your account yet. Please set up face recognition again.',
          code: 'no_template',
        },
        { status: 409 },
      );
    }
    if (descriptor.model && descriptor.model !== 'facenet-v1') {
      return Response.json(
        { error: 'Your face template needs to be set up again.', code: 'template_mismatch' },
        { status: 409 },
      );
    }

    if (!isValidDescriptor(embedding)) {
      return Response.json(
        { error: 'We could not read a face in that photo. Please try again in good lighting.', code: 'bad_capture' },
        { status: 400 },
      );
    }

    // The decisive check: does this live capture match this teacher's own face?
    const result = compareDescriptor(descriptor.embedding, embedding);
    if (!result.matched) {
      return Response.json(
        {
          error: 'This face does not match the account you are signed in as. Clock-in denied.',
          code: 'face_mismatch',
        },
        { status: 403 },
      );
    }

    // …and it must not be a better match for a colleague. A face that sits closer
    // to another teacher's template is that teacher's face, so it is refused even
    // when it is also close to this one.
    const schoolDescriptors = await base44.asServiceRole.entities.TeacherFaceDescriptor.filter({
      school_id: teacher.school_id,
    });
    for (const other of schoolDescriptors || []) {
      if (other.teacher_id === teacher.id) continue;
      if (!isValidDescriptor(other.embedding)) continue;
      if (other.model && other.model !== 'facenet-v1') continue;
      const otherDistance = euclideanDistance(other.embedding, embedding);
      if (otherDistance < result.distance) {
        return Response.json(
          {
            error: 'This face matches a different teacher on this account list. Clock-in denied — ask your admin to check your face setup.',
            code: 'other_teacher_face',
          },
          { status: 403 },
        );
      }
    }

    const now = lagosNow();

    const configs = await base44.asServiceRole.entities.AttendanceConfig.filter({ school_id: teacher.school_id });
    const config = configs?.[0];
    if (!config) {
      return Response.json({ error: 'Attendance is not set up by your school yet.', code: 'no_config' }, { status: 409 });
    }

    const start = minutesOf(config.clock_in_start);
    const end = minutesOf(config.clock_in_end);
    if ((start !== null && now.minutes < start) || (end !== null && now.minutes > end)) {
      return Response.json({ error: 'The clock-in window has closed.', code: 'window_closed' }, { status: 403 });
    }

    const [existingAttendance, pendingApprovals] = await Promise.all([
      base44.asServiceRole.entities.TeacherAttendance.filter({ teacher_id: teacher.id, date: now.date }),
      base44.asServiceRole.entities.ClockInApproval.filter({ teacher_id: teacher.id, date: now.date, status: 'pending' }),
    ]);
    if (existingAttendance?.[0]) {
      return Response.json({ error: 'You have already clocked in today.', code: 'already_clocked_in' }, { status: 409 });
    }
    if (pendingApprovals?.[0]) {
      return Response.json(
        { error: 'Your clock-in is already waiting for admin approval.', code: 'pending_approval' },
        { status: 409 },
      );
    }

    // Location is checked here too, against the campus fence for this teacher.
    const level = await resolveLevel(base44, teacher);
    const fence = resolveFence(config, level);
    if (!fence) {
      return Response.json(
        { error: 'Your school has not set up its location for attendance yet. Contact your admin.', code: 'no_fence' },
        { status: 409 },
      );
    }
    const lat = Number(clock_in_lat);
    const lng = Number(clock_in_lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return Response.json({ error: 'Your location is needed to clock in.', code: 'no_location' }, { status: 400 });
    }
    const distance = haversineMeters(fence.latitude, fence.longitude, lat, lng);
    if (distance > fence.radius_meters) {
      return Response.json(
        { error: 'You must be within school premises to clock in.', code: 'outside_fence' },
        { status: 403 },
      );
    }

    const lateAfter = minutesOf(config.late_after);
    const attendanceStatus = lateAfter !== null && now.minutes > lateAfter ? 'late' : 'on_time';

    const record = await base44.asServiceRole.entities.TeacherAttendance.create({
      teacher_id: teacher.id,
      teacher_name: teacher.full_name,
      school_id: teacher.school_id,
      date: now.date,
      clock_in_time: now.time,
      clock_in_lat: lat,
      clock_in_lng: lng,
      status: attendanceStatus,
      verification_method: 'face_verified',
    });

    return Response.json({
      status: 'clocked_in',
      record_id: record.id,
      attendance_status: attendanceStatus,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}