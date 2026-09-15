import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Clock, ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, CircleDashed } from "lucide-react";
import { format } from "date-fns";

const PREVIEW = 4;

export default function StaffPresenceCard({ teachers, teacherAttendance }) {
  const [expanded, setExpanded] = useState(false);
  const today = format(new Date(), "yyyy-MM-dd");

  const activeTeachers = teachers.filter((t) => t.status !== "inactive");
  const todaysClockIns = teacherAttendance.filter((a) => a.date === today);

  // Map clock-ins by teacher_id for quick lookup
  const clockInByTeacher = new Map();
  todaysClockIns.forEach((a) => {
    if (!clockInByTeacher.has(a.teacher_id)) {
      clockInByTeacher.set(a.teacher_id, a);
    }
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

  // Sort: late first, then on_time, then not_in
  const statusOrder = { late: 0, on_time: 1, not_in: 2 };
  rows.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

  return (
    <Card className="relative overflow-hidden border-primary/20 shadow-sm bg-primary/[0.03]">
      {/* Left accent bar */}
      <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />

      <div className="p-5 sm:p-6 pl-6 sm:pl-7">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Staff Presence Today
          </h3>
          <span className="text-xs text-muted-foreground font-mono">{format(new Date(), "EEE, MMM d")}</span>
        </div>

        {/* Headline number */}
        <div className="flex items-end gap-2 mb-5">
          <p className="text-3xl sm:text-4xl font-bold font-mono text-foreground leading-none">
            {clockedInCount}
            <span className="text-muted-foreground text-2xl">/{activeTeachers.length}</span>
          </p>
          <p className="text-xs text-muted-foreground mb-1">teachers clocked in</p>
        </div>

        {/* Breakdown chips */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-5">
          <div className="flex items-center gap-2 rounded-lg bg-success/10 px-2.5 py-2">
            <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
            <div className="min-w-0">
              <p className="text-base font-bold font-mono text-success leading-none">{onTimeCount}</p>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">On time</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-warning/10 px-2.5 py-2">
            <AlertTriangle className="h-4 w-4 text-warning shrink-0" />
            <div className="min-w-0">
              <p className="text-base font-bold font-mono text-warning leading-none">{lateCount}</p>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">Late</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-muted px-2.5 py-2">
            <CircleDashed className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <p className="text-base font-bold font-mono text-muted-foreground leading-none">{notInCount}</p>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">Not in</p>
            </div>
          </div>
        </div>

        {/* Expandable list */}
        {rows.length > 0 && (
          <div>
            <button
              onClick={() => setExpanded(!expanded)}
              className="w-full flex items-center justify-between text-xs font-medium text-primary hover:underline pt-1"
            >
              <span>{expanded ? "Hide list" : "See all staff"}</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {expanded && (
              <div className="mt-3 space-y-1.5 max-h-64 overflow-y-auto scrollbar-thin">
                {rows.map(({ teacher, clockInTime, status }) => (
                  <div key={teacher.id} className="flex items-center justify-between gap-3 py-1.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                        {teacher.full_name?.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{teacher.full_name}</p>
                        <p className="text-xs text-muted-foreground truncate">{teacher.subject || "—"}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {clockInTime && (
                        <span className="text-xs font-mono text-muted-foreground">
                          {clockInTime.slice(0, 5)}
                        </span>
                      )}
                      <span
                        className={
                          status === "on_time"
                            ? "text-[10px] font-semibold px-2 py-0.5 rounded-md bg-success/15 text-success"
                            : status === "late"
                            ? "text-[10px] font-semibold px-2 py-0.5 rounded-md bg-warning/15 text-warning"
                            : "text-[10px] font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground"
                        }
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
      </div>
    </Card>
  );
}