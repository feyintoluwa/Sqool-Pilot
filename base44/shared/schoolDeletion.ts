// Shared school data deletion logic used by executeSchoolDeletion and deleteUserAccount

const SCHOOL_ENTITIES = [
  'Student', 'Teacher', 'Class', 'Attendance', 'AttendanceUnlock',
  'GradeEntry', 'GradingConfig', 'Fee', 'FeeRecord', 'FeePayment',
  'FeeClassMapping', 'Notice', 'Notification', 'CalendarEvent',
  'AcademicYear', 'Subject', 'ParentStudentLink', 'InvitationCode',
  'TeacherAttendance', 'AttendanceConfig', 'SchoolAdmin', 'Subscription',
  'SubscriptionPayment',
];

/**
 * Deletes all records associated with a school, then deletes all linked user accounts.
 * If deleteType is 'account', also deletes the school record itself.
 * Returns the count of user accounts deleted.
 */
export async function deleteSchoolAndData(base44, school_id, deleteType) {
  // Delete all related records for this school
  for (const entityName of SCHOOL_ENTITIES) {
    try {
      const records = await base44.asServiceRole.entities[entityName].filter({ school_id });
      for (const record of records) {
        await base44.asServiceRole.entities[entityName].delete(record.id);
      }
    } catch (_) {
      // skip if entity doesn't support filter by school_id
    }
  }

  // Collect all user IDs linked to this school (teachers, admins, parents)
  const userIdsToDelete = new Set();

  try {
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ school_id });
    teachers.forEach(t => { if (t.user_id) userIdsToDelete.add(t.user_id); });
  } catch (_) {}

  try {
    const admins = await base44.asServiceRole.entities.SchoolAdmin.filter({ school_id });
    admins.forEach(a => { if (a.user_id) userIdsToDelete.add(a.user_id); });
  } catch (_) {}

  try {
    const parentLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({ school_id });
    const parentEmails = [...new Set(parentLinks.map(p => p.parent_email).filter(Boolean))];
    for (const email of parentEmails) {
      try {
        const users = await base44.asServiceRole.entities.User.filter({ email });
        users.forEach(u => userIdsToDelete.add(u.id));
      } catch (_) {}
    }
  } catch (_) {}

  // Delete all associated user accounts
  for (const userId of userIdsToDelete) {
    try {
      await base44.asServiceRole.entities.User.delete(userId);
    } catch (_) {}
  }

  // If deleting the full account, also delete the school itself
  if (deleteType === 'account') {
    await base44.asServiceRole.entities.School.delete(school_id);
  }

  return { users_deleted: userIdsToDelete.size };
}