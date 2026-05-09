import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Called from the teacher attendance page after submission.
// Sends email notifications to parents of absent students.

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

    let notified = 0;

    for (const record of attendance_records) {
      if (record.status !== 'absent') continue;
      const student = studentMap[record.student_id];
      if (!student?.parent_email) continue;

      await base44.asServiceRole.integrations.Core.SendEmail({
        to: student.parent_email,
        subject: `Absence Notification – ${student.full_name}`,
        body: `Dear ${student.parent_name || 'Parent/Guardian'},\n\nWe wish to inform you that your child, ${student.full_name}, was marked absent on ${formattedDate}.\n\nIf this absence was unplanned, please contact the school as soon as possible.\n\nRegards,\n${school_name || 'The School Management'}`,
      });

      notified++;
    }

    return Response.json({ success: true, notified });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});