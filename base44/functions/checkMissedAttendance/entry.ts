import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Called by a scheduled automation daily, shortly after the attendance window closes.
// Finds classes that did not submit attendance today and notifies the admin.

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // This is a system/scheduled call — use service role
    const today = new Date().toISOString().slice(0, 10);

    // Fetch all active schools
    const schools = await base44.asServiceRole.entities.School.list();

    let flaggedCount = 0;

    for (const school of schools) {
      // Get school grading config for attendance window
      const configs = await base44.asServiceRole.entities.GradingConfig.filter({ school_id: school.id });
      const windowEnd = configs[0]?.attendance_window_end || "10:00";

      // Only proceed if the window has closed (compare UTC-aware vs school timezone)
      // We check current UTC time against window — schools are Nigeria-based (UTC+1)
      const nowUTC = new Date();
      const [wHour, wMin] = windowEnd.split(":").map(Number);
      // Convert window end to UTC (Nigeria = UTC+1 = subtract 1 hour from local)
      const windowEndUTC = new Date(nowUTC);
      windowEndUTC.setUTCHours(wHour - 1, wMin, 0, 0);

      if (nowUTC < windowEndUTC) {
        // Window not yet closed for this school — skip
        continue;
      }

      // Get all classes for this school
      const classes = await base44.asServiceRole.entities.Class.filter({ school_id: school.id });

      // Get all attendance records submitted today for this school
      const todayAttendance = await base44.asServiceRole.entities.Attendance.filter({
        school_id: school.id,
        date: today,
      });

      const submittedClassIds = new Set(todayAttendance.map((a) => a.class_id));

      // Find classes that did NOT submit
      const missedClasses = classes.filter((c) => !submittedClassIds.has(c.id));

      if (missedClasses.length === 0) continue;

      // Resolve teacher names
      const teachers = await base44.asServiceRole.entities.Teacher.filter({ school_id: school.id });
      const teacherMap = Object.fromEntries(teachers.map((t) => [t.id, t]));

      for (const cls of missedClasses) {
        const teacher = cls.teacher_id ? teacherMap[cls.teacher_id] : null;
        const teacherName = teacher?.full_name || "Unassigned teacher";
        const teacherEmail = teacher?.email || null;

        const message = `Class ${cls.name} (${teacherName}) did not submit attendance for ${today}.`;

        // Create in-app notification for admins
        await base44.asServiceRole.entities.Notification.create({
          school_id: school.id,
          recipient_role: "all", // admins see this
          type: "attendance",
          title: `Missed Attendance: ${cls.name}`,
          message,
          is_read: false,
          link: "/admin/attendance",
        });

        flaggedCount++;

        // Email the school admin
        if (school.admin_email) {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: school.admin_email,
            subject: `⚠️ Missed Attendance – ${cls.name} (${today})`,
            body: `Dear Admin,\n\n${message}\n\nPlease follow up with the teacher to ensure attendance is recorded.\n\nRegards,\nSkool Pilot`,
          });
        }
      }
    }

    return Response.json({ success: true, flagged: flaggedCount, date: today });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});