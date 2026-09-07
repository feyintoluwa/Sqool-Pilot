import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

// Called from the admin Grades page when report cards are published.
// Sends parent emails + creates in-app notifications via the service role,
// so the restricted SendEmail call is not exposed to the client.
// Resolves parent emails from BOTH the Student record and ParentStudentLink,
// so all linked parents are notified (deduplicated).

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

    // Preload all parent-student links for this school in one query
    const allLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({ school_id });
    const linksByStudent = {};
    for (const link of allLinks) {
      if (!linksByStudent[link.student_id]) linksByStudent[link.student_id] = [];
      linksByStudent[link.student_id].push(link);
    }

    for (const student of students) {
      if (!student.student_id) continue;

      // Collect all parent emails for this student (deduplicated)
      const parentRecipients = new Map(); // email -> { name }

      // 1. Primary parent on the Student record
      if (student.parent_email) {
        parentRecipients.set(student.parent_email.toLowerCase().trim(), {
          name: student.parent_name || 'Parent/Guardian',
        });
      }

      // 2. All linked parents via ParentStudentLink
      const links = linksByStudent[student.student_id] || [];
      for (const link of links) {
        if (link.parent_email) {
          const email = link.parent_email.toLowerCase().trim();
          if (!parentRecipients.has(email)) {
            parentRecipients.set(email, {
              name: 'Parent/Guardian',
            });
          }
        }
      }

      if (parentRecipients.size === 0) continue;

      for (const [email, info] of parentRecipients) {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: email,
          subject: `Report Card Available – ${student.full_name}`,
          body: `Dear ${info.name},\n\nThe ${termLabel} report card for ${student.full_name} is now available. Please log in to the parent portal to view it.\n\nRegards,\n${school_name || 'The School'}`,
        });

        await base44.asServiceRole.entities.Notification.create({
          school_id,
          recipient_email: email,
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
    }

    return Response.json({ success: true, notified });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}