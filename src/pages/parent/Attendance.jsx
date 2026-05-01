import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isToday, parseISO } from "date-fns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, User } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { cn } from "@/lib/utils";

const STATUS_STYLE = {
  present: "bg-emerald-50",
  absent: "bg-red-50",
  late: "bg-amber-50",
  excused: "bg-blue-50",
};

const STATUS_DOT = {
  present: "bg-emerald-500",
  absent: "bg-red-500",
  late: "bg-amber-500",
  excused: "bg-blue-500",
};

export default function ParentAttendance() {
  const [studentIds, setStudentIds] = useState([]);
  const [selectedChild, setSelectedChild] = useState(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      const ids = user?.student_ids || [];
      setStudentIds(ids);
      if (ids.length > 0) setSelectedChild(ids[0]);
    };
    load();
  }, []);

  const { data: students = [] } = useQuery({
    queryKey: ["students"],
    queryFn: () => base44.entities.Student.list(),
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["attendance-all"],
    queryFn: () => base44.entities.Attendance.list(),
    enabled: studentIds.length > 0,
  });

  const myChildren = students.filter((s) => studentIds.includes(s.id));
  const childAttendance = attendance.filter((a) => a.student_id === selectedChild);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startOffset = getDay(monthStart);

  const getStatusForDay = (day) => {
    const dateStr = format(day, "yyyy-MM-dd");
    return childAttendance.find((a) => a.date === dateStr)?.status;
  };

  // Stats
  const total = childAttendance.length;
  const presentCount = childAttendance.filter((a) => ["present", "late", "excused"].includes(a.status)).length;
  const absentCount = childAttendance.filter((a) => a.status === "absent").length;
  const lateCount = childAttendance.filter((a) => a.status === "late").length;
  const pct = total > 0 ? Math.round((presentCount / total) * 100) : 0;

  if (myChildren.length === 0) {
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

      {/* Child selector */}
      {myChildren.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-5">
          {myChildren.map((c) => (
            <button key={c.id} onClick={() => setSelectedChild(c.id)}
              className={`px-3 sm:px-4 py-2 rounded-xl text-sm font-medium transition-colors ${selectedChild === c.id ? "bg-primary text-primary-foreground" : "bg-card border border-border hover:bg-muted"}`}>
              {c.full_name}
            </button>
          ))}
        </div>
      )}

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          ["Attendance Rate", `${pct}%`, pct >= 75 ? "text-emerald-600" : "text-red-500"],
          ["Present / Excused", presentCount, "text-emerald-600"],
          ["Absent", absentCount, "text-red-500"],
          ["Late", lateCount, "text-amber-600"],
        ].map(([label, val, color]) => (
          <Card key={label} className="border-0 shadow-sm p-4 text-center">
            <p className={`text-2xl font-bold ${color}`}>{val}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </Card>
        ))}
      </div>

      <Card className="border-0 shadow-sm p-3 sm:p-5">
        <div className="flex items-center justify-between mb-4 sm:mb-5">
          <Button variant="ghost" size="icon" onClick={() => setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h3 className="font-semibold text-sm sm:text-base">{format(currentMonth, "MMMM yyyy")}</h3>
          <Button variant="ghost" size="icon" onClick={() => setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 sm:gap-1 mb-1 sm:mb-2">
          {[["S","Sun"], ["M","Mon"], ["T","Tue"], ["W","Wed"], ["T","Thu"], ["F","Fri"], ["S","Sat"]].map(([short, full], i) => (
            <div key={full} className="text-center text-xs font-semibold text-muted-foreground py-1">
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{full}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {Array(startOffset).fill(null).map((_, i) => <div key={`e-${i}`} />)}
          {days.map((day) => {
            const status = getStatusForDay(day);
            return (
              <div key={day.toISOString()}
                className={cn("aspect-square flex flex-col items-center justify-center rounded-lg sm:rounded-xl",
                  isToday(day) && "ring-2 ring-primary",
                  status ? STATUS_STYLE[status] : "hover:bg-muted/50"
                )}>
                <span className={`text-xs font-medium ${isToday(day) ? "text-primary" : ""}`}>{format(day, "d")}</span>
                {status && <div className={`h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full mt-0.5 ${STATUS_DOT[status]}`} />}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 sm:gap-4 mt-4 sm:mt-5 justify-center text-xs text-muted-foreground flex-wrap">
          {Object.entries(STATUS_DOT).map(([status, dotClass]) => (
            <div key={status} className="flex items-center gap-1.5">
              <div className={`h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full ${dotClass}`} />
              <span className="capitalize">{status}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}