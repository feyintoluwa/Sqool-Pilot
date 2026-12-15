import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { sendPushToRecipients } from '../../shared/webPush.ts';

// Called from the teacher attendance page after a submission is saved.
// The caller cannot state who was absent: absences are re-read from the saved
// attendance ledger for that class and date, and the caller must be a teacher
// of that class or an administrator of that school. Creates in-app
// notifications for parents only (no email).

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { school_id, class_id, date } = body || {};

    if (!class_id || !date) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return Response.json({ error: 'Invalid attendance date' }, { status: 400 });
    }

    const appRole = user.data?.app_role || user.app_role;
    const userSchoolId = user.data?.school_id || user.school_id;
    const isPlatformAdmin = user.role === 'admin';

    // The class record is the source of truth for the school being notified.
    const classRecord = await base44.asServiceRole.entities.Class.get(class_id).catch(() => null);
    if (!classRecord) return Response.json({ error: 'Class not found' }, { status: 404 });
    const schoolId = classRecord.school_id;
    if (!schoolId) return Response.json({ error: 'Class not found' }, { status: 404 });

    // A caller may not point the notification run at another school.
    if (school_id && school_id !== schoolId) {
      return Response.json({ error: 'Not authorized for this school' }, { status: 403 });
    }

    let authorized = isPlatformAdmin;
    if (!authorized) {
      const teachers = await base44.asServiceRole.entities.Teacher.filter({
        user_id: user.id,
        school_id: schoolId,
      });
      const teacher = teachers[0];
      if (teacher) {
        authorized =
          classRecord.teacher_id === teacher.id ||
          (classRecord.teacher_ids || []).includes(teacher.id);
      }
    }
    if (!authorized && appRole === 'admin' && userSchoolId === schoolId) authorized = true;
    if (!authorized) {
      return Response.json({ error: 'Not authorized for this class' }, { status: 403 });
    }

    // Absences come from the saved ledger only, never from the request body.
    const savedRecords = await base44.asServiceRole.entities.Attendance.filter({
      school_id: schoolId,
      class_id,
      date,
      status: 'absent',
    });
    const absentStudentIds = new Set(savedRecords.map((r: any) => r.student_id));
    if (absentStudentIds.size === 0) {
      return Response.json({ success: true, notified: 0 });
    }

    // Get students for this class
    const students = await base44.asServiceRole.entities.Student.filter({
      school_id: schoolId,
      class_id,
    });

    // Format date nicely
    const [year, month, day] = date.split('-');
    const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
    const formattedDate = dateObj.toLocaleDateString('en-NG', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });

    // Preload all parent-student links for this school in one query
    // Only school-approved guardians are contacted; pending or rejected
    // self-claims must not learn about a child's attendance.
    const allLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({
      school_id: schoolId,
      $or: [{ status: 'approved' }, { status: { $exists: false } }],
    });
    const linksByStudent = {};
    for (const link of allLinks) {
      if (!linksByStudent[link.student_id]) linksByStudent[link.student_id] = [];
      linksByStudent[link.student_id].push(link);
    }

    let notified = 0;
    const notifiedEmails = new Set();

    for (const student of students) {
      if (!absentStudentIds.has(student.id)) continue;

      // Collect all parent emails for this student (deduplicated)
      const parentRecipients = new Map();

      if (student.parent_email) {
        parentRecipients.set(student.parent_email.toLowerCase().trim(), {
          name: student.parent_name || 'Parent/Guardian',
        });
      }

      const links = linksByStudent[student.id] || [];
      for (const link of links) {
        if (link.parent_email) {
          const email = link.parent_email.toLowerCase().trim();
          if (!parentRecipients.has(email)) {
            parentRecipients.set(email, { name: 'Parent/Guardian' });
          }
        }
      }

      for (const [email] of parentRecipients) {
        if (notifiedEmails.has(email)) continue;
        notifiedEmails.add(email);

        await base44.asServiceRole.entities.Notification.create({
          school_id: schoolId,
          recipient_email: email,
          recipient_role: 'parent',
          type: 'attendance',
          title: `Absence Notification – ${student.full_name}`,
          message: `Your child, ${student.full_name}, was marked absent on ${formattedDate}. If this absence was unplanned, please contact the school.`,
          ref_id: student.id,
          link: '/parent/attendance',
          is_read: false,
        });

        await sendPushToRecipients(base44.asServiceRole, {
          schoolId,
          emails: [email],
          title: `Absence Notice · ${student.full_name}`,
          body: `${student.full_name} was marked absent on ${formattedDate}.`,
          url: '/parent/attendance',
          tag: `attendance-${student.id}-${date}`,
        }).catch(() => {});

        notified++;
      }
    }

    return Response.json({ success: true, notified });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});