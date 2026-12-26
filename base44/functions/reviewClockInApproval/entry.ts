import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { canManageTeachers } from '../../shared/schoolAdminAccess.ts';
import {
  getActiveAttendanceConfig,
  resolveLevel,
  resolveSchedule,
  minutesOf,
} from '../../shared/attendanceHelpers.ts';

// Admin or permitted sub-admin (can_manage_teachers): approves or rejects a
// pending clock-in approval request. Uses shared schedule/level resolution so
// cross-campus ("both") and single-campus fallback staff are scored accurately.

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { approval_id, action, admin_notes } = await req.json();
    if (!approval_id || !['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'Invalid request' }, { status: 400 });
    }

    const approvals = await base44.asServiceRole.entities.ClockInApproval.filter({ id: approval_id });
    const approval = approvals[0];
    if (!approval) return Response.json({ error: 'Approval request not found' }, { status: 404 });

    const allowed = await canManageTeachers(base44, user, approval.school_id);
    if (!allowed) {
      return Response.json({ error: 'You do not have permission to review clock-in approvals.' }, { status: 403 });
    }

    if (approval.status !== 'pending') {
      return Response.json({ error: 'This request has already been reviewed' }, { status: 400 });
    }

    const [teachers, schools] = await Promise.all([
      base44.asServiceRole.entities.Teacher.filter({ id: approval.teacher_id }),
      base44.asServiceRole.entities.School.filter({ id: approval.school_id }),
    ]);
    const teacher = teachers[0];
    const schoolName = schools[0]?.name || 'your school';

    if (action === 'approve') {
      const existing = await base44.asServiceRole.entities.TeacherAttendance.filter({
        teacher_id: approval.teacher_id,
        date: approval.date,
      });
      if (existing[0]) {
        await base44.asServiceRole.entities.ClockInApproval.update(approval.id, {
          status: 'approved',
          approver_id: user.id,
          approver_name: user.full_name || user.email,
          admin_notes: admin_notes || null,
        });
        return Response.json({ status: 'approved', message: 'Teacher was already clocked in' });
      }

      const config = await getActiveAttendanceConfig(base44, approval.school_id);
      const teacherLevel = teacher ? await resolveLevel(base44, teacher) : approval.teacher_level || null;
      const schedule = resolveSchedule(config, teacherLevel);
      const lateMinutes = minutesOf(schedule.late_after);
      const reqMinutes = minutesOf(approval.requested_time);
      const attendanceStatus =
        lateMinutes !== null && reqMinutes !== null && reqMinutes > lateMinutes ? 'late' : 'on_time';

      await base44.asServiceRole.entities.TeacherAttendance.create({
        teacher_id: approval.teacher_id,
        teacher_name: approval.teacher_name,
        school_id: approval.school_id,
        date: approval.date,
        clock_in_time: approval.requested_time,
        clock_in_lat: approval.clock_in_lat ?? null,
        clock_in_lng: approval.clock_in_lng ?? null,
        status: attendanceStatus,
        verification_method: 'admin_approved',
      });

      await base44.asServiceRole.entities.ClockInApproval.update(approval.id, {
        status: 'approved',
        approver_id: user.id,
        approver_name: user.full_name || user.email,
        admin_notes: admin_notes || null,
      });

      await base44.asServiceRole.entities.AuditLog.create({
        school_id: approval.school_id,
        actor_id: user.id,
        actor_name: user.full_name || user.email,
        actor_email: user.email,
        action: 'APPROVE_CLOCK_IN',
        target_type: 'Teacher',
        target_id: approval.teacher_id,
        target_name: approval.teacher_name,
        details: JSON.stringify({ approval_id: approval.id, date: approval.date, time: approval.requested_time }),
      });

      if (teacher?.email) {
        await base44.asServiceRole.entities.Notification.create({
          school_id: approval.school_id,
          recipient_email: teacher.email,
          recipient_role: 'teacher',
          type: 'attendance',
          title: 'Clock-in approved',
          message: `Your clock-in for ${approval.date} at ${approval.requested_time} was approved by ${schoolName}. You are marked as ${attendanceStatus === 'on_time' ? 'On Time' : 'Late'}.`,
          ref_id: approval.id,
          link: '/teacher/my-attendance',
          is_read: false,
        }).catch((e) => console.warn(`Notification failed: ${e.message}`));
      }

      return Response.json({ status: 'approved' });
    } else {
      await base44.asServiceRole.entities.ClockInApproval.update(approval.id, {
        status: 'rejected',
        approver_id: user.id,
        approver_name: user.full_name || user.email,
        admin_notes: admin_notes || null,
      });

      await base44.asServiceRole.entities.AuditLog.create({
        school_id: approval.school_id,
        actor_id: user.id,
        actor_name: user.full_name || user.email,
        actor_email: user.email,
        action: 'REJECT_CLOCK_IN',
        target_type: 'Teacher',
        target_id: approval.teacher_id,
        target_name: approval.teacher_name,
        details: JSON.stringify({ approval_id: approval.id, date: approval.date }),
      });

      if (teacher?.email) {
        await base44.asServiceRole.entities.Notification.create({
          school_id: approval.school_id,
          recipient_email: teacher.email,
          recipient_role: 'teacher',
          type: 'attendance',
          title: 'Clock-in not approved',
          message: `Your clock-in request for ${approval.date} was not approved by ${schoolName}. Please contact your administrator if you believe this is an error.`,
          ref_id: approval.id,
          link: '/teacher/my-attendance',
          is_read: false,
        }).catch((e) => console.warn(`Notification failed: ${e.message}`));
      }

      return Response.json({ status: 'rejected' });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
