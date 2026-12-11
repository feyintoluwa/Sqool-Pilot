import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

// Runs every 30 min on weekdays (Mon-Fri).
// For each school, reads its configured attendance window end time.
// Only proceeds if the current time is within a 30-minute window AFTER the school's deadline.
// This ensures each school gets checked at their own configured time, not a global hardcoded time.

const CLOSED_EVENT_TYPES = new Set([
  "holiday",
  "school_holiday",
  "mid_term_break",
  "emergency_closure",
]);

function isExpectedSchoolDay(
  dateStr: string,
  holidays: any[],
  events: any[],
  overrides: any[]
): boolean {
  if (!dateStr) return true;
  const override = overrides.find((o) => o?.date === dateStr);
  if (override) return override.operating_status === "open";

  if (holidays.some((h) => h?.date === dateStr)) return false;

  const closureEvent = events.find((e) => {
    if (!e?.date) return false;
    const start = String(e.date).slice(0, 10);
    const end = e.end_date ? String(e.end_date).slice(0, 10) : start;
    if (dateStr < start || dateStr > end) return false;
    return e.is_school_open === false || (e.is_school_open == null && CLOSED_EVENT_TYPES.has(e.type));
  });
  if (closureEvent) return false;

  const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  if (dow === 0 || dow === 6) return false;

  return true;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Platform-admin only. This sweep writes notifications into every school's
    // admin feed, so it must never run for an anonymous caller: only the
    // scheduler (which runs as the app owner) or a signed-in platform admin
    // may trigger it.
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    // Nigeria timezone offset = UTC+1
    const NIGERIA_OFFSET_HOURS = 1;

    const nowUTC = new Date();
    // Current time in Nigeria (HH:MM)
    const nowNigeria = new Date(nowUTC.getTime() + NIGERIA_OFFSET_HOURS * 60 * 60 * 1000);
    const nowHour = nowNigeria.getUTCHours();
    const nowMin = nowNigeria.getUTCMinutes();
    const nowTotalMins = nowHour * 60 + nowMin;

    const today = nowNigeria.toISOString().slice(0, 10);

    // Every school is swept, so page through all of them with the cursor
    // instead of relying on a single capped read.
    const schools: any[] = [];
    let schoolCursor: string | null = null;
    do {
      const schoolPage = await base44.asServiceRole.entities.School.list({
        sort: 'created_date',
        limit: 100,
        cursor: schoolCursor,
      });
      schools.push(...(schoolPage?.items || []));
      schoolCursor = schoolPage?.has_more ? schoolPage.next_cursor || null : null;
    } while (schoolCursor);

    let flaggedCount = 0;

    for (const school of schools) {
      const configs = await base44.asServiceRole.entities.GradingConfig.filter({ school_id: school.id });
      const windowEnd = configs[0]?.attendance_window_end || "10:00";

      const [wHour, wMin] = windowEnd.split(":").map(Number);
      const windowTotalMins = wHour * 60 + wMin;

      // Only fire if current time is between windowEnd and windowEnd+30 mins
      // e.g. if window closes at 14:00, fire between 14:00 and 14:30
      const minutesSinceClose = nowTotalMins - windowTotalMins;
      if (minutesSinceClose < 0 || minutesSinceClose >= 30) {
        // Either window hasn't closed yet, or we already handled this school earlier today
        continue;
      }

      // Skip schools that are closed today (holiday, closed calendar event, override closed, or weekend)
      const [holidaysRes, eventsRes, overridesRes] = await Promise.all([
        base44.asServiceRole.entities.PublicHoliday.filter({ school_id: school.id }).catch(() => []),
        base44.asServiceRole.entities.CalendarEvent.filter({ school_id: school.id }).catch(() => []),
        base44.asServiceRole.entities.CalendarOverride.filter({ school_id: school.id }).catch(() => []),
      ]);
      const holidays = Array.isArray(holidaysRes) ? holidaysRes : holidaysRes?.items || [];
      const events = Array.isArray(eventsRes) ? eventsRes : eventsRes?.items || [];
      const overrides = Array.isArray(overridesRes) ? overridesRes : overridesRes?.items || [];
      if (!isExpectedSchoolDay(today, holidays, events, overrides)) {
        continue;
      }

      // Get attendance submitted today
      const todayAttendance = await base44.asServiceRole.entities.Attendance.filter({
        school_id: school.id,
        date: today,
      });

      // Classes that have NOT submitted attendance today — excluded by the read itself
      const submittedClassIds = todayAttendance.map((a) => a.class_id);
      const missedClasses = await base44.asServiceRole.entities.Class.filter({
        school_id: school.id,
        id: { $nin: submittedClassIds },
      });

      if (missedClasses.length === 0) continue;

      const teachers = await base44.asServiceRole.entities.Teacher.filter({ school_id: school.id });
      const teacherMap = Object.fromEntries(teachers.map((t) => [t.id, t]));

      for (const cls of missedClasses) {
        const teacher = cls.teacher_id ? teacherMap[cls.teacher_id] : null;
        const teacherName = teacher?.full_name || "Unassigned teacher";

        const message = `Class ${cls.name} (${teacherName}) did not submit attendance for ${today}. Window closed at ${windowEnd}.`;

        // In-app notification for admin
        await base44.asServiceRole.entities.Notification.create({
          school_id: school.id,
          recipient_role: "all",
          type: "attendance",
          title: `Missed Attendance: ${cls.name}`,
          message,
          is_read: false,
          link: "/admin/attendance",
        });

        flaggedCount++;
      }
    }

    return Response.json({ success: true, flagged: flaggedCount, date: today, checkedAt: nowNigeria.toISOString() });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});