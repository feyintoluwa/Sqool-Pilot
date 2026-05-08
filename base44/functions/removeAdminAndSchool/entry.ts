import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Deletes a SchoolAdmin record (and optionally their entire school + all related data)
// Called by the school owner when removing an admin who owns a school

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { admin_id, delete_school } = await req.json();
    if (!admin_id) return Response.json({ error: 'admin_id is required' }, { status: 400 });

    // Fetch the admin record to remove
    const adminRecords = await base44.asServiceRole.entities.SchoolAdmin.filter({ id: admin_id });
    const adminRecord = adminRecords[0];
    if (!adminRecord) return Response.json({ error: 'Admin record not found' }, { status: 404 });

    // Verify the caller is the owner of that same school
    const callerAdminRecords = await base44.asServiceRole.entities.SchoolAdmin.filter({
      school_id: adminRecord.school_id,
      user_id: user.id,
      is_owner: true,
    });
    if (callerAdminRecords.length === 0) {
      return Response.json({ error: 'Forbidden: only school owner can remove admins' }, { status: 403 });
    }

    // Cannot remove the owner themselves
    if (adminRecord.is_owner) {
      return Response.json({ error: 'Cannot remove the school owner' }, { status: 400 });
    }

    // Delete the SchoolAdmin record
    await base44.asServiceRole.entities.SchoolAdmin.delete(admin_id);

    if (delete_school) {
      // Find schools where this admin is the registered owner (admin_user_id or admin_email match)
      const ownedByEmail = await base44.asServiceRole.entities.School.filter({ admin_email: adminRecord.email });
      
      const schoolsToDelete = ownedByEmail;

      const entities = [
        'Student', 'Teacher', 'Class', 'Attendance', 'AttendanceUnlock',
        'GradeEntry', 'GradingConfig', 'Fee', 'FeeRecord', 'FeePayment',
        'FeeClassMapping', 'Notice', 'Notification', 'CalendarEvent',
        'AcademicYear', 'Subject', 'ParentStudentLink', 'InvitationCode',
        'TeacherAttendance', 'AttendanceConfig', 'SchoolAdmin', 'AuditLog',
      ];

      for (const school of schoolsToDelete) {
        // Delete all related entity data
        for (const entityName of entities) {
          try {
            const records = await base44.asServiceRole.entities[entityName].filter({ school_id: school.id });
            for (const record of records) {
              await base44.asServiceRole.entities[entityName].delete(record.id);
            }
          } catch (_) {
            // skip unsupported entities
          }
        }
        // Delete the school itself — frees up the username for re-registration
        await base44.asServiceRole.entities.School.delete(school.id);
      }

      return Response.json({ success: true, schools_deleted: schoolsToDelete.length });
    }

    return Response.json({ success: true, schools_deleted: 0 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});