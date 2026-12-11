import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate, filterExpectedSchoolDayRecords, getClosedLabel } from "@/lib/schoolCalendar";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isToday } from "date-fns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, User } from "@/lib/icons";
import AppLoader from "@/components/shared/AppLoader";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { cn } from "@/lib/utils";

const STATUS_STYLE = {
  present: "bg-success/10",
  absent: "bg-destructive/10",
  late: "bg-warning/10",
  excused: "bg-primary/10",
};
const STATUS_DOT = {
  present: "bg-success",
  absent: "bg-destructive",
  late: "bg-warning",
  excused: "bg-primary",
};

export default function ParentAttendance() {
  const { linkedStudents, schoolId, loading } = useParentContext();
  const [selectedChild, setSelectedChild] = useState(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const activeChildId = selectedChild || linkedStudents[0]?.id || null;

  const { data: attendance = [] } = useQuery({
    queryKey: ["attendance-parent-detail", activeChildId],
    queryFn: () => base44.entities.Attendance.filter({ student_id: activeChildId, school_id: schoolId }),
    enabled: !!activeChildId && !!schoolId,
  });

  const { calendarData } = useSchoolCalendar(schoolId);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startOffset = getDay(monthStart);

  const getStatusForDay = (day) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const dayInfo = classifyDate(dateStr, calendarData);
    if (!dayInfo.isExpectedSchoolDay) {
      return { status: "closed", label: getClosedLabel(dayInfo), isWeekend: dayInfo.status === "weekend" };
    }
    const rec = attendance.find((a) => a.date === dateStr);
    return rec ? { status: rec.status, label: rec.status, isWeekend: false } : null;
  };

  // Exclude closed days and holidays from attendance rate & counts
  const validAttendance = filterExpectedSchoolDayRecords(attendance, calendarData);
  const total = validAttendance.length;
  const presentCount = validAttendance.filter((a) => ["present", "late", "excused"].includes(a.status)).length;
  const absentCount = validAttendance.filter((a) => a.status === "absent").length;
  const lateCount = validAttendance.filter((a) => a.status === "late").length;
  const pct = total > 0 ? Math.round((presentCount / total) * 100) : 0;

  if (loading) return <AppLoader />;

  if (linkedStudents.length === 0) {
    return (
      <div>
        <PageHeader title="Attendance" />
        <EmptyState icon={User} title="No children linked" description="Ask the school admin to link your account to your child's record." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Attendance" description="View your child's attendance record" />

      {linkedStudents.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-5">
          {linkedStudents.map((c) => (
            <button key={c.id} onClick={() => setSelectedChild(c.id)}
              className={`px-3 sm:px-4 py-2 rounded-xl text-sm font-medium transition-colors ${activeChildId === c.id ? "bg-primary text-primary-foreground" : "bg-card border border-border hover:bg-muted"}`}>
              {c.full_name}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          ["Attendance Rate", `${pct}%`, pct >= 75 ? "text-success" : "text-destructive"],
          ["Present / Excused", presentCount, "text-success"],
          ["Absent", absentCount, "text-destructive"],
          ["Late", lateCount, "text-warning"],
        ].map(([label, val, color]) => (
          <Card key={label} className="border shadow-sm p-4 text-center">
            <p className={`text-2xl font-bold font-mono ${color}`}>{val}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </Card>
        ))}
      </div>

      <Card className="border shadow-sm p-3 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <Button variant="ghost" size="icon" onClick={() => setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h3 className="font-semibold text-sm sm:text-base">{format(currentMonth, "MMMM yyyy")}</h3>
          <Button variant="ghost" size="icon" onClick={() => setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 sm:gap-1 mb-1 sm:mb-2">
          {[["S","Sun"],["M","Mon"],["T","Tue"],["W","Wed"],["T","Thu"],["F","Fri"],["S","Sat"]].map(([short, full]) => (
            <div key={full} className="text-center text-xs font-semibold text-muted-foreground py-1">
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{full}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {Array(startOffset).fill(null).map((_, i) => <div key={`e-${i}`} />)}
          {days.map((day) => {
            const info = getStatusForDay(day);
            const status = info?.status;
            const isClosed = status === "closed";
            return (
              <div key={day.toISOString()}
                title={info?.label || undefined}
                className={cn("aspect-square flex flex-col items-center justify-center rounded-none",
                  isToday(day) && "ring-2 ring-primary",
                  isClosed ? "bg-slate-100 dark:bg-slate-800/50 text-muted-foreground" :
                  status ? STATUS_STYLE[status] : "hover:bg-muted/50"
                )}>
                <span className={`text-xs font-medium ${isToday(day) ? "text-primary" : ""}`}>{format(day, "d")}</span>
                {isClosed && !info.isWeekend ? (
                  <div className="h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full mt-0.5 bg-slate-400" />
                ) : status && !isClosed ? (
                  <div className={`h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full mt-0.5 ${STATUS_DOT[status]}`} />
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 sm:gap-4 mt-4 justify-center text-xs text-muted-foreground flex-wrap">
          {Object.entries(STATUS_DOT).map(([status, dotClass]) => (
            <div key={status} className="flex items-center gap-1.5">
              <div className={`h-2.5 w-2.5 rounded-full ${dotClass}`} />
              <span className="capitalize">{status}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <div className="h-2.5 w-2.5 rounded-full bg-slate-400" />
            <span>Closed / Holiday</span>
          </div>
        </div>
      </Card>
    </div>
  );
}