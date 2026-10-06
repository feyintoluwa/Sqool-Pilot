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
 * Deletes all records associated with a school.
 * - 'account': deletes all data + all linked user accounts + the school record itself.
 * - 'data': deletes all school data, unlinks teachers and parents (clears their
 *   school access so they cannot view any data from the school), preserves the
 *   school record and admin user accounts.
 * Returns counts of deleted and unlinked accounts.
 */
export async function deleteSchoolAndData(base44, school_id, deleteType) {
  // Collect user IDs BEFORE deleting entity records (Teacher, SchoolAdmin, ParentStudentLink)
  const teacherUserIds = new Set();
  const adminUserIds = new Set();
  const parentUserIds = new Set();

  try {
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ school_id });
    teachers.forEach(t => { if (t.user_id) teacherUserIds.add(t.user_id); });
  } catch (_) {}

  try {
    const admins = await base44.asServiceRole.entities.SchoolAdmin.filter({ school_id });
    admins.forEach(a => { if (a.user_id) adminUserIds.add(a.user_id); });
  } catch (_) {}

  try {
    const parentLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({ school_id });
    const parentEmails = [...new Set(parentLinks.map(p => p.parent_email).filter(Boolean))];
    for (const email of parentEmails) {
      try {
        const users = await base44.asServiceRole.entities.User.filter({ email });
        users.forEach(u => parentUserIds.add(u.id));
      } catch (_) {}
    }
  } catch (_) {}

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

  if (deleteType === 'account') {
    // Full account deletion: delete all associated user accounts and the school itself
    const allUserIds = new Set([...teacherUserIds, ...adminUserIds, ...parentUserIds]);
    for (const userId of allUserIds) {
      try {
        await base44.asServiceRole.entities.User.delete(userId);
      } catch (_) {}
    }
    await base44.asServiceRole.entities.School.delete(school_id);
    return { users_deleted: allUserIds.size, users_unlinked: 0 };
  }

  // Data-only deletion: unlink teachers and parents from the school
  // Clear their school access so they cannot view any data or information from the school.
  // Admin accounts are preserved so the school owner can still log in.
  const usersToUnlink = new Set([...teacherUserIds, ...parentUserIds]);
  for (const userId of usersToUnlink) {
    try {
      await base44.asServiceRole.entities.User.update(userId, {
        school_id: null,
        school_name: null,
        app_role: null,
        teacher_id: null,
        student_ids: [],
      });
    } catch (_) {}
  }

  return { users_deleted: 0, users_unlinked: usersToUnlink.size };
}