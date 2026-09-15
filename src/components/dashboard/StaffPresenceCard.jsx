import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ChevronDown, ChevronUp } from "lucide-react";
import { format } from "date-fns";

export default function StaffPresenceCard({ teachers, teacherAttendance }) {
  const [expanded, setExpanded] = useState(false);
  const today = format(new Date(), "yyyy-MM-dd");

  const activeTeachers = teachers.filter((t) => t.status !== "inactive");
  const todaysClockIns = teacherAttendance.filter((a) => a.date === today);

  const clockInByTeacher = new Map();
  todaysClockIns.forEach((a) => {
    if (!clockInByTeacher.has(a.teacher_id)) clockInByTeacher.set(a.teacher_id, a);
  });

  const clockedInCount = activeTeachers.filter((t) => clockInByTeacher.has(t.id)).length;
  const onTimeCount = activeTeachers.filter((t) => clockInByTeacher.get(t.id)?.status === "on_time").length;
  const lateCount = activeTeachers.filter((t) => clockInByTeacher.get(t.id)?.status === "late").length;
  const notInCount = activeTeachers.length - clockedInCount;

  const rows = activeTeachers.map((teacher) => {
    const record = clockInByTeacher.get(teacher.id);
    return {
      teacher,
      clockInTime: record?.clock_in_time || null,
      status: record ? record.status : "not_in",
    };
  });

  const statusOrder = { late: 0, on_time: 1, not_in: 2 };
  rows.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

  const rate = activeTeachers.length > 0 ? Math.round((clockedInCount / activeTeachers.length) * 100) : null;
  const rateColor = rate === null ? "text-muted-foreground" : rate >= 90 ? "text-success" : rate >= 60 ? "text-warning" : "text-destructive";

  return (
    <Card className="border shadow-sm p-5 sm:p-6">
      {/* Header row */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-base">Staff Presence Today</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{format(new Date(), "EEEE, MMMM d")}</p>
        </div>
        <div className="text-right">
          <p className={`text-2xl font-bold font-mono leading-none ${rateColor}`}>{rate !== null ? `${rate}%` : "—"}</p>
          <p className="text-xs text-muted-foreground mt-1">{clockedInCount}/{activeTeachers.length} in</p>
        </div>
      </div>

      {/* Breakdown — simple row, semantic color on labels only */}
      <div className="grid grid-cols-3 border-t border-b border-border divide-x divide-border -mx-1 mb-4">
        <div className="px-3 py-2.5">
          <p className="text-xl font-bold font-mono text-success leading-none">{onTimeCount}</p>
          <p className="text-xs text-muted-foreground mt-1">On time</p>
        </div>
        <div className="px-3 py-2.5">
          <p className="text-xl font-bold font-mono text-warning leading-none">{lateCount}</p>
          <p className="text-xs text-muted-foreground mt-1">Late</p>
        </div>
        <div className="px-3 py-2.5">
          <p className="text-xl font-bold font-mono text-muted-foreground leading-none">{notInCount}</p>
          <p className="text-xs text-muted-foreground mt-1">Not in</p>
        </div>
      </div>

      {/* Expandable list */}
      {rows.length > 0 && (
        <div>
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-center gap-1 text-xs font-medium text-primary hover:underline py-1"
          >
            {expanded ? <>Hide list <ChevronUp className="h-3.5 w-3.5" /></> : <>See all staff <ChevronDown className="h-3.5 w-3.5" /></>}
          </button>

          {expanded && (
            <div className="mt-2 space-y-1 max-h-64 overflow-y-auto scrollbar-thin">
              {rows.map(({ teacher, clockInTime, status }) => (
                <div key={teacher.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-border/50 last:border-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                        status === "on_time" ? "bg-success" : status === "late" ? "bg-warning" : "bg-muted-foreground/30"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{teacher.full_name}</p>
                      <p className="text-xs text-muted-foreground truncate">{teacher.subject || "—"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {clockInTime && <span className="text-xs font-mono text-muted-foreground">{clockInTime.slice(0, 5)}</span>}
                    <span
                      className={`text-xs font-medium ${
                        status === "on_time" ? "text-success" : status === "late" ? "text-warning" : "text-muted-foreground"
                      }`}
                    >
                      {status === "on_time" ? "On time" : status === "late" ? "Late" : "Not in"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}