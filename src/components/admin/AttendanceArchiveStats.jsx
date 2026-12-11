import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Trophy, TrendingUp, ScanFace, ShieldCheck, Clock, Users, CalendarCheck, Ban } from "@/lib/icons";
import { Card } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { getExpectedSchoolDays, countNonSchoolDays, filterExpectedSchoolDayRecords } from "@/lib/schoolCalendar";

// ── Helpers ──────────────────────────────────────────────────────────────

function timeToSeconds(t) {
  if (!t) return null;
  const parts = t.split(":").map(Number);
  return parts[0] * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
}

function secondsToLabel(secs) {
  if (secs == null) return "—";
  const h = Math.floor(secs / 3600);
  const m = Math.round((secs % 3600) / 60);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
}

const MIN_RECORDS = 3;

// ── Sub-components ──────────────────────────────────────────────────────

function StatCard({ value, label, sublabel, icon: Icon, accent }) {
  return (
    <Card className="p-4 border-border rounded-none">
      <div className="flex items-center gap-2 text-muted-foreground mb-1">
        {Icon && <Icon className={`h-4 w-4 ${accent || "text-primary"}`} />}
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      {sublabel && <p className="text-xs text-muted-foreground mt-0.5">{sublabel}</p>}
    </Card>
  );
}

function RankingCard({ title, teachers, icon: Icon, accent }) {
  return (
    <Card className="p-4 border-border rounded-none">
      <div className="flex items-center gap-2 mb-3">
        <Icon className={`h-4 w-4 ${accent}`} />
        <h4 className="text-sm font-semibold">{title}</h4>
      </div>
      {teachers.length === 0 ? (
        <p className="text-sm text-muted-foreground py-4 text-center">
          No teachers with {MIN_RECORDS}+ records yet.
        </p>
      ) : (
        <div className="space-y-3">
          {teachers.map((t, i) => (
            <div key={t.teacher_id} className="flex items-start gap-3">
              <div
                className={`h-7 w-7 rounded-none flex items-center justify-center text-xs font-bold shrink-0 ${
                  i === 0
                    ? accent === "text-emerald-600"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-100 text-red-700"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {i + 1}
              </div>
              <div className="min-w-0 flex-1">
                {t.teacher_id ? (
                  <Link
                    to={`/admin/teachers/${t.teacher_id}`}
                    className="text-sm font-medium truncate block hover:underline text-foreground"
                  >
                    {t.teacher_name}
                  </Link>
                ) : (
                  <p className="text-sm font-medium truncate">{t.teacher_name}</p>
                )}
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {Math.round(t.onTimeRate)}% on-time
                  </span>
                  <span className="flex items-center gap-0.5">
                    <Clock className="h-3 w-3" />
                    {secondsToLabel(t.avgSeconds)}
                  </span>
                  <span>{t.count} days</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ── Main component ──────────────────────────────────────────────────────

export default function AttendanceArchiveStats({
  records,
  periodLabel,
  dateRange,
  calendarData,
  staffCount,
}) {
  const analytics = useMemo(() => {
    const effectiveRecords = calendarData
      ? filterExpectedSchoolDayRecords(records, calendarData)
      : records;
    const total = effectiveRecords.length;
    const onTime = effectiveRecords.filter((r) => r.status === "on_time").length;
    const late = effectiveRecords.filter((r) => r.status === "late").length;
    const onTimeRate = total > 0 ? (onTime / total) * 100 : 0;

    // Calendar-aware expected days
    const expectedDays = dateRange ? getExpectedSchoolDays(dateRange.start, dateRange.end, calendarData) : [];
    const nonSchoolCounts = dateRange ? countNonSchoolDays(dateRange.start, dateRange.end, calendarData) : null;
    const expectedCount = expectedDays.length;

    const faceVerified = effectiveRecords.filter((r) => r.verification_method === "face_verified").length;
    const adminApproved = effectiveRecords.filter((r) => r.verification_method === "admin_approved").length;

    // Per-teacher stats
    const byTeacher = {};
    const uniqueStaffDaysSet = new Set();
    for (const r of effectiveRecords) {
      if (r.teacher_id && r.date) {
        uniqueStaffDaysSet.add(`${r.teacher_id}::${r.date}`);
      }
      if (!byTeacher[r.teacher_id]) {
        byTeacher[r.teacher_id] = {
          teacher_id: r.teacher_id,
          teacher_name: r.teacher_name,
          count: 0,
          onTime: 0,
          late: 0,
          totalSeconds: 0,
          timeCount: 0,
        };
      }
      const s = byTeacher[r.teacher_id];
      s.count++;
      if (r.status === "on_time") s.onTime++;
      else s.late++;
      const secs = timeToSeconds(r.clock_in_time);
      if (secs != null) {
        s.totalSeconds += secs;
        s.timeCount++;
      }
    }

    const uniqueTeachers = Object.keys(byTeacher).length;
    const denominatorStaff = staffCount && staffCount > 0 ? staffCount : Math.max(1, uniqueTeachers);
    const expectedStaffDays = expectedCount * denominatorStaff;
    const uniqueStaffDays = uniqueStaffDaysSet.size || total;
    const attendanceRate =
      expectedStaffDays > 0
        ? Math.min(100, Math.round((uniqueStaffDays / expectedStaffDays) * 100))
        : 0;

    const teacherStats = Object.values(byTeacher).map((s) => ({
      ...s,
      onTimeRate: s.count > 0 ? (s.onTime / s.count) * 100 : 0,
      avgSeconds: s.timeCount > 0 ? s.totalSeconds / s.timeCount : null,
    }));

    const eligible = teacherStats.filter((t) => t.count >= MIN_RECORDS);

    const mostPunctual = [...eligible]
      .sort((a, b) => {
        if (b.onTimeRate !== a.onTimeRate) return b.onTimeRate - a.onTimeRate;
        if (a.avgSeconds != null && b.avgSeconds != null) return a.avgSeconds - b.avgSeconds;
        return 0;
      })
      .slice(0, 3);

    const leastPunctual = [...eligible]
      .sort((a, b) => {
        if (a.onTimeRate !== b.onTimeRate) return a.onTimeRate - b.onTimeRate;
        if (a.avgSeconds != null && b.avgSeconds != null) return b.avgSeconds - a.avgSeconds;
        return 0;
      })
      .slice(0, 3);

    // Daily trend
    const byDate = {};
    for (const r of effectiveRecords) {
      if (!byDate[r.date]) byDate[r.date] = { date: r.date, on_time: 0, late: 0 };
      byDate[r.date][r.status === "on_time" ? "on_time" : "late"]++;
    }
    const dailyData = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));

    return {
      total,
      onTime,
      late,
      onTimeRate,
      faceVerified,
      adminApproved,
      mostPunctual,
      leastPunctual,
      dailyData,
      uniqueTeachers,
      expectedCount,
      nonSchoolCounts,
      attendanceRate,
    };
  }, [records, dateRange, calendarData, staffCount]);

  const {
    total,
    onTime,
    late,
    onTimeRate,
    faceVerified,
    adminApproved,
    mostPunctual,
    leastPunctual,
    dailyData,
    uniqueTeachers,
    expectedCount,
    nonSchoolCounts,
    attendanceRate,
  } = analytics;

  if (total === 0) {
    return (
      <Card className="p-8 border-border mb-6 text-center">
        <Clock className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">
          No attendance records for {periodLabel || "this period"}.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4 mb-6">
      {/* Period label */}
      <div className="flex items-center gap-2">
        <h3 className="text-lg font-semibold">{periodLabel}</h3>
        <span className="text-sm text-muted-foreground">
          {total} clock-ins · {uniqueTeachers} {uniqueTeachers === 1 ? "teacher" : "teachers"}
        </span>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard value={total} label="Clock-ins" icon={Users} />
        <StatCard value={onTime} label="On Time" icon={TrendingUp} accent="text-emerald-600" />
        <StatCard value={late} label="Late" icon={Clock} accent="text-amber-600" />
        <StatCard
          value={`${Math.round(onTimeRate)}%`}
          label="On-time Rate"
          icon={Trophy}
          accent="text-primary"
        />
      </div>

      {/* Expected school days vs actual */}
      {nonSchoolCounts && (
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-none border border-border bg-muted/30">
          <div className="flex items-center gap-1.5">
            <CalendarCheck className="h-4 w-4 text-emerald-600" />
            <span className="text-sm font-medium">{expectedCount}</span>
            <span className="text-xs text-muted-foreground">expected school days</span>
          </div>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">{total}</span>
            <span className="text-xs text-muted-foreground">actual clock-ins</span>
          </div>
          {expectedCount > 0 && (
            <>
              <div className="h-4 w-px bg-border" />
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-primary">{attendanceRate}%</span>
                <span className="text-xs text-muted-foreground">attendance rate</span>
              </div>
            </>
          )}
          {nonSchoolCounts.totalNonSchoolDays > 0 && (
            <>
              <div className="h-4 w-px bg-border" />
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Ban className="h-3.5 w-3.5" />
                <span>{nonSchoolCounts.totalNonSchoolDays} non-school days excluded:</span>
                <span className="text-slate-500">{nonSchoolCounts.weekends} weekends</span>
                {nonSchoolCounts.publicHolidays > 0 && <span className="text-red-600">{nonSchoolCounts.publicHolidays} holidays</span>}
                {nonSchoolCounts.schoolHolidays + nonSchoolCounts.schoolBreaks + nonSchoolCounts.schoolClosures > 0 && (
                  <span className="text-amber-600">
                    {nonSchoolCounts.schoolHolidays + nonSchoolCounts.schoolBreaks + nonSchoolCounts.schoolClosures} closures
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Verification breakdown */}
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="px-3 py-1.5 rounded-none bg-card border border-border flex items-center gap-1.5">
          <ScanFace className="h-3.5 w-3.5 text-primary" />
          <span className="font-medium">{faceVerified}</span>
          <span className="text-muted-foreground">face-verified</span>
        </span>
        <span className="px-3 py-1.5 rounded-none bg-card border border-border flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
          <span className="font-medium">{adminApproved}</span>
          <span className="text-muted-foreground">admin-approved</span>
        </span>
      </div>

      {/* Punctuality rankings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <RankingCard
          title="Most Punctual"
          teachers={mostPunctual}
          icon={Trophy}
          accent="text-emerald-600"
        />
        <RankingCard
          title="Least Punctual"
          teachers={leastPunctual}
          icon={TrendingUp}
          accent="text-red-600"
        />
      </div>

      {/* Daily trend chart */}
      {dailyData.length > 1 && (
        <Card className="p-4 border-border rounded-none">
          <h4 className="text-sm font-semibold mb-3">Daily Attendance Trend</h4>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={dailyData} margin={{ top: 4, right: 4, bottom: 4, left: -16 }}>
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10 }}
                tickFormatter={(d) => d.slice(5)}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: "0px",
                  border: "1px solid hsl(var(--border))",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="on_time" stackId="a" fill="#22c55e" name="On Time" radius={[0, 0, 0, 0]} />
              <Bar dataKey="late" stackId="a" fill="#eab308" name="Late" radius={[0, 0, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}
    </div>
  );
}