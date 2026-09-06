import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Clock, Calendar, CheckCircle2, XCircle } from "lucide-react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameMonth, parseISO, subMonths } from "date-fns";

const STATUS_STYLES = {
  on_time: { bg: "bg-success", label: "On Time", text: "text-success", light: "bg-success/10" },
  late: { bg: "bg-warning", label: "Late", text: "text-warning", light: "bg-warning/10" },
  absent: { bg: "bg-destructive", label: "Absent", text: "text-destructive", light: "bg-destructive/10" },
};

function buildMonthOptions() {
  const options = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = subMonths(now, i);
    options.push({ value: format(d, "yyyy-MM"), label: format(d, "MMMM yyyy") });
  }
  return options;
}

export default function AttendanceOverview({ teacherId, schoolId }) {
  const monthOptions = buildMonthOptions();
  const [selectedMonth, setSelectedMonth] = useState(monthOptions[0].value);

  const { data: allRecords = [], isLoading } = useQuery({
    queryKey: ["teacher-attendance-all", teacherId],
    queryFn: () => base44.entities.TeacherAttendance.filter({ teacher_id: teacherId }, "-date", 200),
    enabled: !!teacherId,
  });

  const { data: config = [] } = useQuery({
    queryKey: ["attendance-config", schoolId],
    queryFn: () => base44.entities.AttendanceConfig.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const attendanceConfig = config[0];

  // Filter records for selected month
  const [year, month] = selectedMonth.split("-").map(Number);
  const monthStart = startOfMonth(new Date(year, month - 1));
  const monthEnd = endOfMonth(monthStart);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const monthRecords = allRecords.filter((r) => r.date?.startsWith(selectedMonth));
  const recordMap = {};
  monthRecords.forEach((r) => { recordMap[r.date] = r; });

  // Stats for current period (current month)
  const currentMonthKey = format(new Date(), "yyyy-MM");
  const currentMonthRecords = allRecords.filter((r) => r.date?.startsWith(currentMonthKey));
  const lateCount = currentMonthRecords.filter((r) => r.status === "late").length;
  const onTimeCount = currentMonthRecords.filter((r) => r.status === "on_time").length;
  const totalDaysPresent = currentMonthRecords.length;

  // Flags / warnings
  const flags = [];
  const totalLate = allRecords.filter((r) => r.status === "late").length;
  if (lateCount >= 3) flags.push({ type: "warning", message: `${lateCount} late arrivals this month` });
  if (totalLate >= 5) flags.push({ type: "alert", message: `${totalLate} total late arrivals on record` });

  // Missed days this month (weekdays with no record up to today)
  const today = new Date();
  const missedDays = daysInMonth.filter((d) => {
    const dow = getDay(d);
    if (dow === 0 || dow === 6) return false; // skip weekends
    if (d > today) return false;
    const key = format(d, "yyyy-MM-dd");
    return !recordMap[key];
  }).length;

  if (selectedMonth === currentMonthKey && missedDays >= 3) {
    flags.push({ type: "alert", message: `${missedDays} school days with no clock-in this month` });
  }

  const startDow = getDay(monthStart); // 0=Sun

  if (isLoading) return (
    <Card className="border-0 shadow-sm p-6">
      <div className="flex items-center gap-2 mb-4"><Calendar className="h-4 w-4 text-muted-foreground" /><h3 className="font-semibold">My Attendance</h3></div>
      <div className="flex justify-center py-10"><div className="w-5 h-5 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>
    </Card>
  );

  return (
    <div className="space-y-4">
      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="border-0 shadow-sm p-4 text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700">{onTimeCount}</p>
          <p className="text-xs text-muted-foreground mt-0.5">On Time</p>
        </Card>
        <Card className="border-0 shadow-sm p-4 text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-600">{lateCount}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Late This Month</p>
        </Card>
        <Card className="border-0 shadow-sm p-4 text-center">
          <div className="flex items-center justify-center gap-1 mb-1">
            <XCircle className="h-4 w-4 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-600">{selectedMonth === currentMonthKey ? missedDays : daysInMonth.filter((d) => { const dow = getDay(d); return dow !== 0 && dow !== 6; }).length - monthRecords.length}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Days Missed</p>
        </Card>
      </div>

      {/* Flags / Warnings */}
      {flags.length > 0 && (
        <Card className="border-0 shadow-sm p-4 space-y-2">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span className="font-semibold text-sm">Flags & Warnings</span>
          </div>
          {flags.map((f, i) => (
            <div key={i} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${f.type === "alert" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              {f.message}
            </div>
          ))}
        </Card>
      )}

      {/* Calendar */}
      <Card className="border-0 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-semibold">Attendance History</h3>
          </div>
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-40 h-8 rounded-xl text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {monthOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Day-of-week headers */}
        <div className="grid grid-cols-7 mb-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="text-center text-xs font-semibold text-muted-foreground py-1">{d}</div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-1">
          {/* leading blank cells */}
          {Array(startDow).fill(null).map((_, i) => <div key={`blank-${i}`} />)}

          {daysInMonth.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const record = recordMap[key];
            const dow = getDay(day);
            const isWeekend = dow === 0 || dow === 6;
            const isFuture = day > today;
            const isToday = key === format(today, "yyyy-MM-dd");

            let cellBg = "";
            let dotColor = "";
            let tooltip = "";

            if (isWeekend) {
              cellBg = "bg-muted/30";
            } else if (isFuture) {
              cellBg = "";
            } else if (record) {
              cellBg = record.status === "on_time" ? "bg-emerald-50" : "bg-amber-50";
              dotColor = record.status === "on_time" ? "bg-emerald-500" : "bg-amber-400";
              tooltip = `${record.clock_in_time}${record.clock_out_time ? ` – ${record.clock_out_time}` : ""}`;
            } else {
              cellBg = "bg-red-50";
              dotColor = "bg-red-400";
            }

            return (
              <div
                key={key}
                title={tooltip || undefined}
                className={`relative flex flex-col items-center justify-center rounded-lg p-1 min-h-[44px] ${cellBg} ${isToday ? "ring-2 ring-primary ring-offset-1" : ""}`}
              >
                <span className={`text-xs font-medium ${isWeekend ? "text-muted-foreground" : isFuture ? "text-muted-foreground" : "text-foreground"}`}>
                  {format(day, "d")}
                </span>
                {dotColor && <div className={`w-1.5 h-1.5 rounded-full mt-0.5 ${dotColor}`} />}
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 mt-4 flex-wrap">
          {[["bg-emerald-500", "On Time"], ["bg-amber-400", "Late"], ["bg-red-400", "Absent"]].map(([color, label]) => (
            <div key={label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <div className={`w-2.5 h-2.5 rounded-full ${color}`} />
              {label}
            </div>
          ))}
        </div>

        {/* Daily detail list for selected month */}
        {monthRecords.length > 0 && (
          <div className="mt-5 border-t border-border pt-4 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Daily Records</p>
            {monthRecords.sort((a, b) => b.date.localeCompare(a.date)).map((r) => (
              <div key={r.id} className="flex items-center justify-between py-1.5 text-sm border-b border-border last:border-0">
                <div>
                  <span className="font-medium">{format(parseISO(r.date), "EEE, d MMM")}</span>
                  <span className="text-muted-foreground ml-2 text-xs">In: {r.clock_in_time}{r.clock_out_time ? ` · Out: ${r.clock_out_time}` : ""}</span>
                </div>
                <Badge className={`text-xs ${r.status === "on_time" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                  {r.status === "on_time" ? "On Time" : "Late"}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}