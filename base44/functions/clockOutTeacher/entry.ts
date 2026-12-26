import { createClientFromRequest } from 'npm:@base44/sdk@0.8.71';
import {
  MAX_ACCEPTABLE_ACCURACY_METERS,
  MAX_TOLERANCE_BUFFER_METERS,
  MIN_CLOCK_OUT_MINUTES,
  toList,
  lagosNow,
  minutesOf,
  haversineMeters,
  isTeacherBlocked,
  getActiveAttendanceConfig,
  resolveLevel,
  resolveFences,
} from '../../shared/attendanceHelpers.ts';

/**
 * Server-side teacher clock-out with authoritative Africa/Lagos timestamp,
 * minimum shift-duration guard, capped-tolerance geofence verification
 * matching clockInWithFace, and full AuditLog trail.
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

    const blockedReason = isTeacherBlocked(teacher);
    if (blockedReason) {
      return Response.json({ error: blockedReason, code: 'teacher_inactive' }, { status: 403 });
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

    // Prevent instant clock-out immediately after clocking in
    if (record.date === now.date && record.clock_in_time) {
      const clockInMins = minutesOf(record.clock_in_time);
      if (clockInMins !== null && now.minutes - clockInMins < MIN_CLOCK_OUT_MINUTES) {
        return Response.json(
          {
            error: `You just clocked in. Please wait at least ${MIN_CLOCK_OUT_MINUTES} minutes before clocking out.`,
            code: 'too_early_clock_out',
          },
          { status: 409 },
        );
      }
    }

    const config = await getActiveAttendanceConfig(base44, teacher.school_id);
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
    const matchedDistance = haversineMeters(matchedFence.latitude, matchedFence.longitude, lat, lng);

    await base44.asServiceRole.entities.TeacherAttendance.update(record.id, {
      clock_out_time: now.time,
      clock_out_lat: lat,
      clock_out_lng: lng,
    });

    const forwarded = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '';
    await base44.asServiceRole.entities.AuditLog.create({
      school_id: teacher.school_id,
      actor_id: user.id,
      actor_name: user.full_name || user.email,
      actor_email: user.email,
      action: 'TEACHER_CLOCK_OUT',
      target_type: 'TeacherAttendance',
      target_id: record.id,
      target_name: teacher.full_name,
      details: JSON.stringify({
        date: record.date,
        clock_out_time: now.time,
        campus: matchedFence.campus,
        declared_location: {
          lat,
          lng,
          accuracy_meters: Number.isFinite(rawAcc) ? Math.round(rawAcc) : null,
          distance_meters: Math.round(matchedDistance),
        },
        request_ip: forwarded.split(',')[0].trim(),
      }),
    }).catch((e: any) => console.warn(`Clock-out audit log failed: ${e.message}`));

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
