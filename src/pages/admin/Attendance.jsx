import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { format, subDays, parseISO, eachDayOfInterval } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle, XCircle, Clock, FileCheck, Users, BarChart2 } from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { cn } from "@/lib/utils";

const STATUS_STYLE = {
  present: "bg-emerald-100 text-emerald-700",
  absent: "bg-red-100 text-red-700",
  late: "bg-amber-100 text-amber-700",
  excused: "bg-blue-100 text-blue-700",
};

export default function AdminAttendance() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const [view, setView] = useState("daily"); // daily | heatmap | student
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [selectedStudent, setSelectedStudent] = useState("all");
  const [selectedClass, setSelectedClass] = useState("all");

  const { data: attendance = [], isLoading } = useQuery({
    queryKey: ["attendance-all", school?.id],
    queryFn: () => school ? base44.entities.Attendance.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => school ? base44.entities.Student.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () => school ? base44.entities.GradingConfig.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const threshold = config[0]?.attendance_threshold || 75;

  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";
  const getClassName = (id) => classes.find((c) => c.id === id)?.name || "—";

  // Daily view
  const dailyAttendance = attendance.filter((a) => {
    if (a.date !== date) return false;
    if (selectedClass !== "all" && a.class_id !== selectedClass) return false;
    return true;
  });

  const presentCount = dailyAttendance.filter((a) => a.status === "present").length;
  const absentCount = dailyAttendance.filter((a) => a.status === "absent").length;
  const lateCount = dailyAttendance.filter((a) => a.status === "late").length;
  const excusedCount = dailyAttendance.filter((a) => a.status === "excused").length;

  // Per-student attendance stats
  const studentStats = students.map((s) => {
    const records = attendance.filter((a) => a.student_id === s.id);
    const presentDays = records.filter((a) => ["present", "late", "excused"].includes(a.status)).length;
    const pct = records.length > 0 ? Math.round((presentDays / records.length) * 100) : 0;
    return { ...s, totalDays: records.length, presentDays, pct };
  });

  const lowAttendance = studentStats.filter((s) => s.totalDays > 0 && s.pct < threshold);

  // Heatmap: last 30 days
  const last30 = eachDayOfInterval({ start: subDays(new Date(), 29), end: new Date() });
  const heatmapData = last30.map((day) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const dayRecs = attendance.filter((a) => a.date === dateStr && (selectedClass === "all" || a.class_id === selectedClass));
    const pct = dayRecs.length > 0 ? Math.round((dayRecs.filter((a) => a.status === "present").length / dayRecs.length) * 100) : null;
    return { date: dateStr, label: format(day, "d"), pct };
  });

  const columns = [
    { key: "student", label: "Student", render: (row) => <span className="font-medium">{getStudentName(row.student_id)}</span> },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{getClassName(row.class_id)}</Badge> },
    { key: "status", label: "Status", render: (row) => <Badge className={STATUS_STYLE[row.status] || "bg-secondary"}>{row.status}</Badge> },
    { key: "marked_by", label: "Marked By", render: (row) => <span className="text-sm text-muted-foreground">{row.marked_by || "—"}</span> },
  ];

  const studentHistoryColumns = [
    {
      key: "name", label: "Student",
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">{row.full_name?.charAt(0)}</div>
          <div>
            <p className="font-medium text-sm">{row.full_name}</p>
            <p className="text-xs text-muted-foreground">{getClassName(row.class_id)}</p>
          </div>
        </div>
      ),
    },
    { key: "days", label: "Days Recorded", render: (row) => row.totalDays },
    { key: "present", label: "Present", render: (row) => <span className="text-emerald-600 font-medium">{row.presentDays}</span> },
    {
      key: "pct", label: "Attendance %",
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="flex-1 bg-muted rounded-full h-2 w-20">
            <div className={`h-2 rounded-full ${row.pct >= threshold ? "bg-emerald-500" : "bg-red-500"}`} style={{ width: `${row.pct}%` }} />
          </div>
          <span className={`text-sm font-semibold ${row.pct >= threshold ? "text-emerald-600" : "text-red-500"}`}>{row.pct}%</span>
        </div>
      ),
    },
  ];

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Attendance" description="School-wide attendance overview and reports" />

      {/* View tabs */}
      <div className="flex gap-2 mb-6">
        {[["daily", "Daily View"], ["heatmap", "30-Day Heatmap"], ["students", "Student History"]].map(([v, label]) => (
          <button key={v} onClick={() => setView(v)} className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${view === v ? "bg-primary text-primary-foreground" : "bg-card border border-border hover:bg-muted"}`}>
            {label}
          </button>
        ))}
      </div>

      {/* Alerts */}
      {lowAttendance.length > 0 && (
        <Card className="border-0 shadow-sm p-4 mb-6 bg-red-50 border border-red-200">
          <p className="font-semibold text-red-700 text-sm flex items-center gap-2 mb-2"><Users className="h-4 w-4" />{lowAttendance.length} student(s) below {threshold}% attendance</p>
          <div className="flex flex-wrap gap-2">
            {lowAttendance.map((s) => (
              <Badge key={s.id} className="bg-red-100 text-red-700">{s.full_name} — {s.pct}%</Badge>
            ))}
          </div>
        </Card>
      )}

      {view === "daily" && (
        <>
          <div className="flex flex-col sm:flex-row gap-3 mb-5">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full sm:w-44 h-10 rounded-xl" />
            <Select value={selectedClass} onValueChange={setSelectedClass}>
              <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-4 gap-3 mb-5">
            {[["Present", presentCount, "text-emerald-600"], ["Absent", absentCount, "text-red-500"], ["Late", lateCount, "text-amber-600"], ["Excused", excusedCount, "text-blue-600"]].map(([label, count, color]) => (
              <Card key={label} className="border-0 shadow-sm p-4 text-center">
                <p className={`text-2xl font-bold ${color}`}>{count}</p>
                <p className="text-xs text-muted-foreground mt-1">{label}</p>
              </Card>
            ))}
          </div>
          <DataTable columns={columns} data={dailyAttendance} isLoading={isLoading} emptyMessage="No attendance records for this date" />
        </>
      )}

      {view === "heatmap" && (
        <Card className="border-0 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold">Last 30 Days — Attendance Rate</h3>
            <Select value={selectedClass} onValueChange={setSelectedClass}>
              <SelectTrigger className="w-48 h-9 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-10 gap-2">
            {heatmapData.map((d) => (
              <div key={d.date} title={`${d.date}: ${d.pct !== null ? d.pct + "%" : "No data"}`}
                className={cn("aspect-square rounded-lg flex flex-col items-center justify-center text-xs font-medium",
                  d.pct === null ? "bg-muted text-muted-foreground" :
                  d.pct >= 90 ? "bg-emerald-500 text-white" :
                  d.pct >= 75 ? "bg-emerald-200 text-emerald-800" :
                  d.pct >= 50 ? "bg-amber-200 text-amber-800" :
                  "bg-red-200 text-red-800"
                )}>
                <span>{d.label}</span>
                {d.pct !== null && <span className="text-[9px]">{d.pct}%</span>}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-emerald-500" />≥90%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-emerald-200" />75–89%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-amber-200" />50–74%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-red-200" />&lt;50%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-muted" />No data</div>
          </div>
        </Card>
      )}

      {view === "students" && (
        <DataTable columns={studentHistoryColumns} data={studentStats} isLoading={isLoading} emptyMessage="No attendance data" />
      )}
    </div>
  );
}