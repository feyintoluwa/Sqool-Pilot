import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Saves attendance records for a class on a given date.
// Deletes existing records for that date+class, then bulk-creates new ones.
// Uses service role to avoid RLS timing issues on the teacher's school_id.

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { school_id, class_id, date, records } = await req.json();

    if (!school_id || !class_id || !date || !records?.length) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Verify teacher belongs to this school
    const teachers = await base44.asServiceRole.entities.Teacher.filter({ user_id: user.id });
    const teacher = teachers.find(t => t.school_id === school_id);
    if (!teacher) {
      return Response.json({ error: 'Teacher not found for this school' }, { status: 403 });
    }

    // Delete existing records for this date + class
    const existing = await base44.asServiceRole.entities.Attendance.filter({ date, class_id, school_id });
    for (const rec of existing) {
      await base44.asServiceRole.entities.Attendance.delete(rec.id);
    }

    // Bulk create new records
    await base44.asServiceRole.entities.Attendance.bulkCreate(records);

    return Response.json({ success: true, saved: records.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});