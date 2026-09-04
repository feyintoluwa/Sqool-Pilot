import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

// Called from the admin Grades page when report cards are published.
// Sends parent emails + creates in-app notifications via the service role,
// so the restricted SendEmail call is not exposed to the client.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { school_id, term, school_name, students } = await req.json();

    if (!school_id || !term || !Array.isArray(students)) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const termLabel = term.replace('_', ' ');
    let notified = 0;

    for (const student of students) {
      if (!student.parent_email) continue;

      await base44.asServiceRole.integrations.Core.SendEmail({
        to: student.parent_email,
        subject: `Report Card Available – ${student.full_name}`,
        body: `Dear ${student.parent_name || 'Parent/Guardian'},\n\nThe ${termLabel} report card for ${student.full_name} is now available. Please log in to the parent portal to view it.\n\nRegards,\n${school_name || 'The School'}`,
      });

      await base44.asServiceRole.entities.Notification.create({
        school_id,
        recipient_email: student.parent_email,
        recipient_role: 'parent',
        type: 'grade',
        title: `Report card available – ${student.full_name}`,
        message: `${termLabel} results are now published.`,
        ref_id: student.student_id,
        link: '/parent/grades',
        is_read: false,
      });

      notified++;
    }

    return Response.json({ success: true, notified });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}