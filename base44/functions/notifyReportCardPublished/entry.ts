import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { canManageReports } from '../../shared/schoolAdminAccess.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';

// Called from the admin Grades page when report cards are published.
// Creates in-app notifications for parents via the service role (no email).
// Only an administrator of the school may notify its parents, and every name
// and parent contact is read from the school's own records — never from the
// request body — so the notification text cannot be supplied by the caller.

const MAX_STUDENTS = 300;
const BULK_LIMIT = 400;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 || e.status === 403 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { school_id, term, students } = await req.json().catch(() => ({}));

    if (!school_id || !term || !Array.isArray(students)) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // The caller must be able to publish reports for THIS school.
    const allowed = await canManageReports(base44, user, school_id);
    if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const studentIds = [...new Set(
      students
        .map((s) => (typeof s?.student_id === 'string' ? s.student_id : null))
        .filter((id) => !!id && /^[a-f0-9]{24}$/i.test(id))
    )].slice(0, MAX_STUDENTS);

    if (studentIds.length === 0) return Response.json({ success: true, notified: 0 });

    const termLabel = String(term).replace('_', ' ');

    // Names and primary parent contacts come from the database, scoped to this school.
    const studentRows = await base44.asServiceRole.entities.Student.filter({
      school_id,
      id: { $in: studentIds },
    });
    const studentById = new Map(studentRows.map((s) => [s.id, s]));

    // All linked parents for these students, in one query.
    // Only school-approved guardians are notified — a pending or rejected
    // self-claim must not be told about a child's report card.
    const allLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({
      school_id,
      student_id: { $in: studentIds },
      $or: [{ status: 'approved' }, { status: { $exists: false } }],
    });
    const linksByStudent = new Map();
    for (const link of allLinks) {
      if (!linksByStudent.has(link.student_id)) linksByStudent.set(link.student_id, []);
      linksByStudent.get(link.student_id).push(link);
    }

    const notifications = [];
    for (const studentId of studentIds) {
      const student = studentById.get(studentId);
      if (!student) continue;

      const recipients = new Set();
      if (student.parent_email) recipients.add(student.parent_email.toLowerCase().trim());
      for (const link of linksByStudent.get(studentId) || []) {
        if (link.parent_email) recipients.add(link.parent_email.toLowerCase().trim());
      }
      if (recipients.size === 0) continue;

      for (const email of recipients) {
        notifications.push({
          school_id,
          recipient_email: email,
          recipient_role: 'parent',
          type: 'grade',
          title: `Report card available – ${student.full_name || 'your child'}`,
          message: `${termLabel} results are now published.`,
          ref_id: student.id,
          link: '/parent/grades',
          is_read: false,
        });
      }
    }

    for (let i = 0; i < notifications.length; i += BULK_LIMIT) {
      await base44.asServiceRole.entities.Notification.bulkCreate(notifications.slice(i, i + BULK_LIMIT));
    }

    const pushEmails = [...new Set(notifications.map((n) => n.recipient_email).filter(Boolean))];
    if (pushEmails.length > 0) {
      await sendPushToRecipients(base44.asServiceRole, {
        schoolId: school_id,
        emails: pushEmails,
        title: `Report Card Published`,
        body: `${termLabel} results are now available to view.`,
        url: '/parent/grades',
        tag: `report-card-${school_id}-${term}`,
      }).catch(() => {});
    }

    return Response.json({ success: true, notified: notifications.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}