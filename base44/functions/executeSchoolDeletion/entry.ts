import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const { school_id, code, delete_type } = await req.json();

    const schools = await base44.asServiceRole.entities.School.filter({ id: school_id });
    const school = schools[0];
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

    // Verify code
    if (!school._delete_code || school._delete_code !== code) {
      return Response.json({ error: 'Invalid verification code' }, { status: 400 });
    }
    if (!school._delete_code_expires || new Date() > new Date(school._delete_code_expires)) {
      return Response.json({ error: 'Verification code has expired' }, { status: 400 });
    }
    if (school._delete_type !== delete_type) {
      return Response.json({ error: 'Code was not issued for this action' }, { status: 400 });
    }

    // Clear the code
    await base44.asServiceRole.entities.School.update(school.id, {
      _delete_code: null,
      _delete_code_expires: null,
      _delete_type: null,
    });

    const entities = [
      'Student', 'Teacher', 'Class', 'Attendance', 'AttendanceUnlock',
      'GradeEntry', 'GradingConfig', 'Fee', 'FeeRecord', 'FeePayment',
      'FeeClassMapping', 'Notice', 'Notification', 'CalendarEvent',
      'AcademicYear', 'Subject', 'ParentStudentLink', 'InvitationCode',
      'TeacherAttendance', 'AttendanceConfig',
    ];

    // Delete all related records for this school
    for (const entityName of entities) {
      try {
        const records = await base44.asServiceRole.entities[entityName].filter({ school_id: school_id });
        for (const record of records) {
          await base44.asServiceRole.entities[entityName].delete(record.id);
        }
      } catch (_) {
        // skip if entity doesn't support filter
      }
    }

    // If deleting the full account, also delete the school itself
    if (delete_type === 'account') {
      await base44.asServiceRole.entities.School.delete(school.id);
    }

    return Response.json({ success: true, delete_type });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});