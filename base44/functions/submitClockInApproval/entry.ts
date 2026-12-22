import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { notifySchoolAdmins } from '../../shared/webPush.ts';
import { isR2Key, keyBelongsTo } from '../../shared/r2Storage.ts';

// Teacher submits a pending clock-in approval request when face verification
// times out (>10s). The client uploads the captured selfie straight to private
// photo storage and passes the stored object key here (older requests carry a
// Base44 private file_uri instead). This function:
// 1. Verifies the caller owns the teacher record
// 2. Prevents duplicates (existing pending approval or already-clocked-in today)
// 3. Creates a ClockInApproval record
// 4. Notifies all school admins in-app

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, photo_uri, date, requested_time, clock_in_lat, clock_in_lng } = await req.json();
    if (!teacher_id || !photo_uri || !date || !requested_time) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Fetch teacher record
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Security: verify the caller owns this teacher record
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json({ error: 'Not authorized' }, { status: 403 });
    }

    // A stored photo key must live in this teacher's own folder
    if (isR2Key(photo_uri) && !keyBelongsTo(photo_uri, teacher.school_id, teacher.id)) {
      return Response.json({ error: 'Invalid photo' }, { status: 400 });
    }

    // Prevent duplicate: check for existing pending approval today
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
      return Response.json({
        error: 'You already have a pending clock-in approval request for today. Please wait for an admin to review it.',
        status: 'pending',
      }, { status: 409 });
    }

    if (existingAttendance[0]) {
      return Response.json({
        error: 'You have already clocked in today.',
        status: 'already_clocked_in',
      }, { status: 409 });
    }

    // Resolve teacher campus level for reviewer clarity
    let teacherLevel: string | null =
      teacher.level === 'primary' || teacher.level === 'secondary' || teacher.level === 'both'
        ? teacher.level
        : null;
    if (!teacherLevel) {
      const classes = await base44.asServiceRole.entities.Class.filter({ school_id: teacher.school_id }).catch(() => []);
      const list = Array.isArray(classes) ? classes : classes?.items || [];
      const myLevels = new Set(
        list
          .filter((c: any) => !c.is_archived && (c.teacher_id === teacher.id || (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacher.id))))
          .map((c: any) => c.level)
          .filter((lv: any) => lv === 'primary' || lv === 'secondary')
      );
      if (myLevels.size > 1) teacherLevel = 'both';
      else if (myLevels.size === 1) teacherLevel = [...myLevels][0] as string;
    }

    const levelTag =
      teacherLevel === 'primary'
        ? ' [Primary Campus]'
        : teacherLevel === 'secondary'
          ? ' [Secondary Campus]'
          : teacherLevel === 'both'
            ? ' [Both Campuses]'
            : '';

    // Create the pending approval record
    const approval = await base44.asServiceRole.entities.ClockInApproval.create({
      teacher_id: teacher.id,
      teacher_name: teacher.full_name,
      ...(teacherLevel ? { teacher_level: teacherLevel } : {}),
      school_id: teacher.school_id,
      date,
      requested_time,
      photo_uri,
      clock_in_lat: clock_in_lat ?? null,
      clock_in_lng: clock_in_lng ?? null,
      status: 'pending',
    });

    // Notify all school admins immediately (in-app + high-urgency Web Push)
    await notifySchoolAdmins(base44.asServiceRole, {
      schoolId: teacher.school_id,
      type: 'attendance',
      title: `Clock-in approval needed${levelTag}`,
      message: `${teacher.full_name}${levelTag} could not verify their face in time and requested manual clock-in approval for ${date} at ${requested_time}.`,
      refId: approval.id,
      link: '/admin/teacher-attendance',
      tag: `clock-in-approval-${approval.id}`,
    }).catch((e) => console.warn(`Admin notification failed: ${e.message}`));

    return Response.json({ status: 'pending', approval_id: approval.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}