import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// Admin-only: approves or rejects a pending clock-in approval request.
// Approve creates a TeacherAttendance record with verification_method="admin_approved".
// Reject leaves attendance unrecorded and notifies the teacher.
// All notifications are in-app only — no email sends.

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Only school admins or platform admins can review
    const isAdmin = user.app_role === 'admin' || user.role === 'admin';
    if (!isAdmin) {
      return Response.json({ error: 'Only admins can review clock-in approvals' }, { status: 403 });
    }

    const { approval_id, action, admin_notes } = await req.json();
    if (!approval_id || !['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'Invalid request' }, { status: 400 });
    }

    const approvals = await base44.asServiceRole.entities.ClockInApproval.filter({ id: approval_id });
    const approval = approvals[0];
    if (!approval) return Response.json({ error: 'Approval request not found' }, { status: 404 });

    // School admin can only review approvals in their own school
    if (user.role !== 'admin' && approval.school_id !== user.school_id) {
      return Response.json({ error: 'Not authorized' }, { status: 403 });
    }

    if (approval.status !== 'pending') {
      return Response.json({ error: 'This request has already been reviewed' }, { status: 400 });
    }

    // Fetch teacher + school in parallel
    const [teachers, schools] = await Promise.all([
      base44.asServiceRole.entities.Teacher.filter({ id: approval.teacher_id }),
      base44.asServiceRole.entities.School.filter({ id: approval.school_id }),
    ]);
    const teacher = teachers[0];
    const schoolName = schools[0]?.name || 'your school';

    if (action === 'approve') {
      // Prevent replay: check if attendance already exists for this teacher+date
      const existing = await base44.asServiceRole.entities.TeacherAttendance.filter({
        teacher_id: approval.teacher_id,
        date: approval.date,
      });
      if (existing[0]) {
        // Mark approval as approved but don't create duplicate attendance
        await base44.asServiceRole.entities.ClockInApproval.update(approval.id, {
          status: 'approved',
          approver_id: user.id,
          approver_name: user.full_name || user.email,
          admin_notes: admin_notes || null,
        });
        return Response.json({ status: 'approved', message: 'Teacher was already clocked in' });
      }

      // Determine on_time vs late based on the teacher's level schedule
      const [configs, teachers] = await Promise.all([
        base44.asServiceRole.entities.AttendanceConfig.filter({ school_id: approval.school_id }),
        base44.asServiceRole.entities.Teacher.filter({ id: approval.teacher_id }).catch(() => []),
      ]);
      const config = configs[0];
      const teacherRec = teachers?.[0];
      let teacherLevel = teacherRec?.level === 'primary' || teacherRec?.level === 'secondary' ? teacherRec.level : null;
      if (!teacherLevel && approval.teacher_id) {
        const classes = await base44.asServiceRole.entities.Class.filter({ school_id: approval.school_id }).catch(() => []);
        const mine = (classes || []).find(
          (c) => c.teacher_id === approval.teacher_id || (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(approval.teacher_id))
        );
        teacherLevel = mine?.level || null;
      }
      const effectiveLateAfter =
        teacherLevel === 'primary'
          ? config?.primary_late_after || config?.late_after
          : teacherLevel === 'secondary'
            ? config?.secondary_late_after || config?.late_after
            : config?.late_after;
      let attendanceStatus = 'on_time';
      if (effectiveLateAfter && approval.requested_time) {
        const [lh, lm] = effectiveLateAfter.split(':').map(Number);
        const [rh, rm] = approval.requested_time.split(':').map(Number);
        const lateMinutes = lh * 60 + lm;
        const reqMinutes = rh * 60 + rm;
        if (reqMinutes > lateMinutes) attendanceStatus = 'late';
      }

      // Create the attendance record with admin_approved marker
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

      // Update the approval record
      await base44.asServiceRole.entities.ClockInApproval.update(approval.id, {
        status: 'approved',
        approver_id: user.id,
        approver_name: user.full_name || user.email,
        admin_notes: admin_notes || null,
      });

      // Audit log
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

      // Notify the teacher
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
      // Reject
      await base44.asServiceRole.entities.ClockInApproval.update(approval.id, {
        status: 'rejected',
        approver_id: user.id,
        approver_name: user.full_name || user.email,
        admin_notes: admin_notes || null,
      });

      // Audit log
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

      // Notify the teacher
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