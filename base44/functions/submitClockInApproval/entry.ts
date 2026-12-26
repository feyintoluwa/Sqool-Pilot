import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { notifySchoolAdmins } from '../../shared/webPush.ts';
import { isR2Key, keyBelongsTo, headObject } from '../../shared/r2Storage.ts';
import {
  MAX_TOLERANCE_BUFFER_METERS,
  lagosNow,
  minutesOf,
  haversineMeters,
  isTeacherBlocked,
  getActiveAttendanceConfig,
  resolveLevel,
  resolveFences,
  resolveSchedule,
  isExpectedSchoolDay,
} from '../../shared/attendanceHelpers.ts';

// Teacher submits a pending clock-in approval request when face verification
// times out (>10s) or server verification is unavailable. Always uses server
// Africa/Lagos date & time (never trusts client-supplied date/time), confirms
// the uploaded photo exists in R2, checks the school calendar & clock-in window,
// and attaches geofence status for admin reviewers.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, photo_uri, clock_in_lat, clock_in_lng, clock_in_accuracy } =
      await req.json().catch(() => ({}));
    if (!teacher_id || !photo_uri) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json({ error: 'Not authorized' }, { status: 403 });
    }

    const blockedReason = isTeacherBlocked(teacher);
    if (blockedReason) {
      return Response.json({ error: blockedReason, code: 'teacher_inactive' }, { status: 403 });
    }

    // Stored photo key must live in this teacher's own folder and actually exist
    if (isR2Key(photo_uri)) {
      if (!keyBelongsTo(photo_uri, teacher.school_id, teacher.id)) {
        return Response.json({ error: 'Invalid photo' }, { status: 400 });
      }
      const head = await headObject(photo_uri).catch(() => null);
      if (!head?.exists || head.size === 0) {
        return Response.json({ error: 'Your captured photo was not found. Please try again.' }, { status: 400 });
      }
    }

    // Authoritative Africa/Lagos timestamp — never trust client date/time
    const now = lagosNow();
    const date = now.date;
    const requested_time = now.time;

    const schoolOpen = await isExpectedSchoolDay(base44, teacher.school_id, date);
    if (!schoolOpen) {
      return Response.json(
        { error: 'School is closed today. Clock-in approval cannot be submitted.', code: 'school_closed' },
        { status: 403 },
      );
    }

    const teacherLevel = await resolveLevel(base44, teacher);
    const config = await getActiveAttendanceConfig(base44, teacher.school_id);
    const schedule = resolveSchedule(config, teacherLevel);
    const start = minutesOf(schedule.clock_in_start);
    const end = minutesOf(schedule.clock_in_end);
    if ((start !== null && now.minutes < start) || (end !== null && now.minutes > end)) {
      return Response.json({ error: 'The clock-in window is currently closed.', code: 'window_closed' }, { status: 403 });
    }

    // Prevent duplicates
    const [existingApprovals, existingAttendance] = await Promise.all([
      base44.asServiceRole.entities.ClockInApproval.filter({
        teacher_id: teacher.id,
        date,
        status: 'pending',
      }),
      base44.asServiceRole.entities.TeacherAttendance.filter({
        teacher_id: teacher.id,
        date,
      }),
    ]);

    if (existingApprovals[0]) {
      return Response.json(
        {
          error: 'You already have a pending clock-in approval request for today. Please wait for an admin to review it.',
          status: 'pending',
        },
        { status: 409 },
      );
    }

    if (existingAttendance[0]) {
      return Response.json(
        {
          error: 'You have already clocked in today.',
          status: 'already_clocked_in',
        },
        { status: 409 },
      );
    }

    // Check geofence status so admin reviewers can verify location at a glance
    const lat = clock_in_lat != null ? Number(clock_in_lat) : NaN;
    const lng = clock_in_lng != null ? Number(clock_in_lng) : NaN;
    const rawAcc = clock_in_accuracy != null ? Number(clock_in_accuracy) : NaN;
    const fences = resolveFences(config, teacherLevel);
    let locationNote = 'Location unavailable';
    if (Number.isFinite(lat) && Number.isFinite(lng) && fences.length > 0) {
      const buffer = Number.isFinite(rawAcc) && rawAcc > 0 ? Math.min(rawAcc, MAX_TOLERANCE_BUFFER_METERS) : 0;
      let nearestDist = Infinity;
      let inside = false;
      for (const f of fences) {
        const d = haversineMeters(f.latitude, f.longitude, lat, lng);
        if (d < nearestDist) nearestDist = d;
        if (d <= f.radius_meters + buffer) inside = true;
      }
      const feet = Math.round(nearestDist * 3.28084);
      locationNote = inside ? `On premises (${feet} ft)` : `Outside premises (${feet} ft)`;
    }

    const levelTag =
      teacherLevel === 'primary'
        ? ' [Primary Campus]'
        : teacherLevel === 'secondary'
          ? ' [Secondary Campus]'
          : teacherLevel === 'both'
            ? ' [Both Campuses]'
            : '';

    const approval = await base44.asServiceRole.entities.ClockInApproval.create({
      teacher_id: teacher.id,
      teacher_name: teacher.full_name,
      ...(teacherLevel ? { teacher_level: teacherLevel } : {}),
      school_id: teacher.school_id,
      date,
      requested_time,
      photo_uri,
      clock_in_lat: Number.isFinite(lat) ? lat : null,
      clock_in_lng: Number.isFinite(lng) ? lng : null,
      status: 'pending',
    });

    await notifySchoolAdmins(base44.asServiceRole, {
      schoolId: teacher.school_id,
      type: 'attendance',
      title: `Clock-in approval needed${levelTag}`,
      message: `${teacher.full_name}${levelTag} requested manual clock-in approval for ${date} at ${requested_time.slice(0, 5)} · ${locationNote}.`,
      refId: approval.id,
      link: '/admin/teacher-attendance',
      tag: `clock-in-approval-${approval.id}`,
    }).catch((e) => console.warn(`Admin notification failed: ${e.message}`));

    return Response.json({ status: 'pending', approval_id: approval.id, date, requested_time });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
