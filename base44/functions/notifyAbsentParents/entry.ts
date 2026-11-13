import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { isApprovedLink } from '../../shared/parentStudentIds.ts';

// Called from the teacher attendance page after submission.
// Creates in-app notifications for parents of absent students (no email).

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { school_id, class_id, date, attendance_records, school_name } = await req.json();

    if (!school_id || !class_id || !date || !attendance_records) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Get students for this class
    const students = await base44.asServiceRole.entities.Student.filter({
      school_id,
      class_id,
    });

    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));

    // Format date nicely
    const [year, month, day] = date.split('-');
    const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
    const formattedDate = dateObj.toLocaleDateString('en-NG', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });

    // Preload all parent-student links for this school in one query
    // Only school-approved guardians are contacted; pending or rejected
    // self-claims must not learn about a child's attendance.
    const allLinks = (await base44.asServiceRole.entities.ParentStudentLink.filter({ school_id }))
      .filter(isApprovedLink);
    const linksByStudent = {};
    for (const link of allLinks) {
      if (!linksByStudent[link.student_id]) linksByStudent[link.student_id] = [];
      linksByStudent[link.student_id].push(link);
    }

    let notified = 0;
    const notifiedEmails = new Set();

    for (const record of attendance_records) {
      if (record.status !== 'absent') continue;
      const student = studentMap[record.student_id];
      if (!student) continue;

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
          school_id,
          recipient_email: email,
          recipient_role: 'parent',
          type: 'attendance',
          title: `Absence Notification – ${student.full_name}`,
          message: `Your child, ${student.full_name}, was marked absent on ${formattedDate}. If this absence was unplanned, please contact the school.`,
          ref_id: student.id,
          link: '/parent/attendance',
          is_read: false,
        });

        notified++;
      }
    }

    return Response.json({ success: true, notified });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});