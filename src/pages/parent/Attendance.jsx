import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameMonth, isToday } from "date-fns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, CheckCircle, XCircle } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { cn } from "@/lib/utils";

export default function ParentAttendance() {
  const [studentIds, setStudentIds] = useState([]);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      setStudentIds(user?.student_ids || []);
    };
    load();
  }, []);

  const { data: attendance = [] } = useQuery({ queryKey: ["attendance-all"], queryFn: () => base44.entities.Attendance.list() });
  const { data: students = [] } = useQuery({ queryKey: ["students"], queryFn: () => base44.entities.Student.list() });

  const myChildren = students.filter((s) => studentIds.includes(s.id));
  const childAttendance = attendance.filter((a) => studentIds.includes(a.student_id));

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startDayOfWeek = getDay(monthStart);

  const getAttendanceForDay = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return childAttendance.filter((a) => a.date === dateStr);
  };

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));

  return (
    <div>
      <PageHeader title="Attendance" description="View your child's attendance calendar" />

      <Card className="border-0 shadow-sm p-6">
        <div className="flex items-center justify-between mb-6">
          <Button variant="ghost" size="icon" onClick={prevMonth} className="rounded-xl"><ChevronLeft className="h-4 w-4" /></Button>
          <h3 className="font-semibold text-lg">{format(currentMonth, "MMMM yyyy")}</h3>
          <Button variant="ghost" size="icon" onClick={nextMonth} className="rounded-xl"><ChevronRight className="h-4 w-4" /></Button>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="text-center text-xs font-semibold text-muted-foreground py-2">{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array(startDayOfWeek).fill(null).map((_, i) => <div key={`empty-${i}`} />)}
          {days.map((day) => {
            const dayAttendance = getAttendanceForDay(day);
            const hasPresent = dayAttendance.some((a) => a.status === "present");
            const hasAbsent = dayAttendance.some((a) => a.status === "absent");
            const hasRecord = dayAttendance.length > 0;

            return (
              <div
                key={day.toString()}
                className={cn(
                  "aspect-square flex flex-col items-center justify-center rounded-xl text-sm relative",
                  isToday(day) && "ring-2 ring-primary",
                  hasPresent && !hasAbsent && "bg-emerald-50",
                  hasAbsent && !hasPresent && "bg-red-50",
                  hasPresent && hasAbsent && "bg-amber-50",
                  !hasRecord && "hover:bg-muted/50"
                )}
              >
                <span className={cn("font-medium", isToday(day) && "text-primary")}>{format(day, "d")}</span>
                {hasRecord && (
                  <div className="flex gap-0.5 mt-0.5">
                    {hasPresent && <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                    {hasAbsent && <div className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-4 mt-6 justify-center text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5"><div className="h-3 w-3 rounded-full bg-emerald-500" /> Present</div>
          <div className="flex items-center gap-1.5"><div className="h-3 w-3 rounded-full bg-red-500" /> Absent</div>
        </div>
      </Card>
    </div>
  );
}