import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import AttendanceRangeSelector from "@/components/admin/AttendanceRangeSelector";
import {
  getExpectedSchoolDays,
  countNonSchoolDays,
  classifyDate,
  classifyDateRange,
  filterExpectedSchoolDayRecords,
  getClosedLabel,
  DAY_STATUS,
  STATUS_LABELS,
  STATUS_COLORS,
} from "@/lib/schoolCalendar";
import { format, subDays, parseISO, eachDayOfInterval } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle, XCircle, Clock, FileCheck, Users, BarChart2, Unlock, Trash2, CalendarClock, Save, CalendarCheck } from "@/lib/icons";
import PageSkeleton from "@/components/shared/PageSkeleton";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const STATUS_STYLE = {
  present: "bg-success/15 text-success",
  absent: "bg-destructive/15 text-destructive",
  late: "bg-warning/15 text-warning",
  excused: "bg-primary/15 text-primary",
};

export default function AdminAttendance() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const qc = useQueryClient();
  const [view, setView] = useState("daily"); // daily | heatmap | student | unlocks
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [selectedStudent, setSelectedStudent] = useState("all");
  const [selectedClass, setSelectedClass] = useState("all");
  const [unlockForm, setUnlockForm] = useState({ date: "", class_id: "all", note: "" });
  const [windowEnd, setWindowEnd] = useState("10:00");
  const [savingWindow, setSavingWindow] = useState(false);
  const [reportRange, setReportRange] = useState(null);

  const { calendarData } = useSchoolCalendar();

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () => school ? base44.entities.AcademicYear.filter({ school_id: school.id }).then((r) => Array.isArray(r) ? r : r.items || []) : [],
    enabled: !!school,
  });

  // Attendance records for the selected report range (paginated to stay within /v2/list limits)
  const { data: reportAttendance = [], isLoading: reportLoading } = useQuery({
    queryKey: ["attendance-range", school?.id, reportRange?.start, reportRange?.end],
    queryFn: async () => {
      const query = { school_id: school.id, date: { $gte: reportRange.start, $lte: reportRange.end } };
      try {
        const all = [];
        let cursor = null;
        for (let pageIndex = 0; pageIndex < 20; pageIndex++) {
          const opts = { sort: "date", limit: 500 };
          if (cursor) opts.cursor = cursor;
          const page = await base44.entities.Attendance.filter(query, opts);
          const items = Array.isArray(page) ? page : page?.items || [];
          all.push(...items);
          if (Array.isArray(page) || !page?.next_cursor || items.length < 500) break;
          cursor = page.next_cursor;
        }
        return all;
      } catch {
        const res = await base44.entities.Attendance.filter(query, "date", 5000);
        return Array.isArray(res) ? res : res?.items || [];
      }
    },
    enabled: !!school && !!reportRange,
  });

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

  // Calendar-aware report stats (clamp end to today so future days aren't counted as absent)
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const reportStats = useMemo(() => {
    if (!reportRange) return null;
    const effectiveEnd = reportRange.end > todayStr ? todayStr : reportRange.end;
    const expectedDays =
      reportRange.start <= effectiveEnd
        ? getExpectedSchoolDays(reportRange.start, effectiveEnd, calendarData)
        : [];
    const nonSchoolCounts = countNonSchoolDays(reportRange.start, reportRange.end, calendarData);
    const expectedSet = new Set(expectedDays);

    // Per-student stats
    const byStudent = {};
    for (const s of students) {
      byStudent[s.id] = {
        student: s,
        expectedDays: expectedDays.length,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        unmarked: 0,
      };
    }

    for (const a of reportAttendance) {
      if (!expectedSet.has(a.date)) continue; // skip non-school days
      const stats = byStudent[a.student_id];
      if (!stats) continue;
      if (a.status === "present") stats.present++;
      else if (a.status === "late") stats.late++;
      else if (a.status === "excused") stats.excused++;
      else if (a.status === "absent") stats.absent++;
    }

    // Count unmarked expected days as absent
    for (const id of Object.keys(byStudent)) {
      const stats = byStudent[id];
      const recorded = stats.present + stats.absent + stats.late + stats.excused;
      stats.unmarked = Math.max(0, stats.expectedDays - recorded);
      stats.absent += stats.unmarked;
      stats.rate = stats.expectedDays > 0
        ? Math.round(((stats.present + stats.late + stats.excused) / stats.expectedDays) * 100)
        : 0;
    }

    return {
      expectedDays: expectedDays.length,
      nonSchoolCounts,
      students: Object.values(byStudent).sort((a, b) => b.rate - a.rate),
    };
  }, [reportRange, reportAttendance, calendarData, students]);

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

  const { data: unlocks = [] } = useQuery({
    queryKey: ["attendance-unlocks", school?.id],
    queryFn: () => school ? base44.entities.AttendanceUnlock.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const threshold = config[0]?.attendance_threshold || 75;

  useEffect(() => { if (config[0]) setWindowEnd(config[0].attendance_window_end || "10:00"); }, [config]);

  const createUnlockMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      return base44.entities.AttendanceUnlock.create({
        school_id: school.id,
        date: data.date,
        class_id: data.class_id || "all",
        note: data.note || "",
        unlocked_by: user.email,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-unlocks"] });
      setUnlockForm({ date: "", class_id: "all", note: "" });
      toast.success("Date unlocked for teacher attendance");
    },
  });

  const deleteUnlockMutation = useMutation({
    mutationFn: (id) => base44.entities.AttendanceUnlock.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["attendance-unlocks"] }); toast.success("Unlock removed"); },
  });

  const handleSaveWindow = async () => {
    if (!school?.id) return;
    setSavingWindow(true);
    if (config[0]) {
      await base44.entities.GradingConfig.update(config[0].id, { attendance_window_end: windowEnd });
    } else {
      await base44.entities.GradingConfig.create({ school_id: school.id, attendance_window_end: windowEnd });
    }
    qc.invalidateQueries({ queryKey: ["grading-config"] });
    setSavingWindow(false);
    toast.success("Attendance window updated");
  };

  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";
  const getClassName = (id) => classes.find((c) => c.id === id)?.name || "—";

  // Daily view + calendar closure status
  const dailyClassification = useMemo(
    () => classifyDate(date, calendarData),
    [date, calendarData]
  );
  const isDailyClosed = !dailyClassification.isExpectedSchoolDay;

  const dailyAttendance = attendance.filter((a) => {
    if (a.date !== date) return false;
    if (selectedClass !== "all" && a.class_id !== selectedClass) return false;
    return true;
  });

  const presentCount = isDailyClosed ? 0 : dailyAttendance.filter((a) => a.status === "present").length;
  const absentCount = isDailyClosed ? 0 : dailyAttendance.filter((a) => a.status === "absent").length;
  const lateCount = isDailyClosed ? 0 : dailyAttendance.filter((a) => a.status === "late").length;
  const excusedCount = isDailyClosed ? 0 : dailyAttendance.filter((a) => a.status === "excused").length;

  // Per-student attendance stats (excluding closed school days & holidays)
  const validSchoolDayAttendance = useMemo(
    () => filterExpectedSchoolDayRecords(attendance, calendarData),
    [attendance, calendarData]
  );

  const studentStats = students.map((s) => {
    const records = validSchoolDayAttendance.filter((a) => a.student_id === s.id);
    const presentDays = records.filter((a) => ["present", "late", "excused"].includes(a.status)).length;
    const pct = records.length > 0 ? Math.round((presentDays / records.length) * 100) : 0;
    return { ...s, totalDays: records.length, presentDays, pct };
  });

  const lowAttendance = studentStats.filter((s) => s.totalDays > 0 && s.pct < threshold);

  // Heatmap: last 30 days (mark closed days / holidays distinctly)
  const last30 = eachDayOfInterval({ start: subDays(new Date(), 29), end: new Date() });
  const heatmapData = last30.map((day) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const dayInfo = classifyDate(dateStr, calendarData);
    const isClosed = !dayInfo.isExpectedSchoolDay;
    const dayRecs = isClosed
      ? []
      : attendance.filter((a) => a.date === dateStr && (selectedClass === "all" || a.class_id === selectedClass));
    const pct = dayRecs.length > 0 ? Math.round((dayRecs.filter((a) => a.status === "present" || a.status === "late").length / dayRecs.length) * 100) : null;
    return {
      date: dateStr,
      label: format(day, "d"),
      pct,
      isClosed,
      closedLabel: isClosed ? getClosedLabel(dayInfo) : "",
    };
  });

  const columns = [
    { key: "student", label: "Student", render: (row) => <span className="font-medium">{getStudentName(row.student_id)}</span> },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{getClassName(row.class_id)}</Badge> },
    { key: "status", label: "Status", sortable: true, align: "center", render: (row) => <Badge className={STATUS_STYLE[row.status] || "bg-secondary"}>{row.status}</Badge> },
    { key: "marked_by", label: "Marked By", render: (row) => <span className="text-sm text-muted-foreground">{row.marked_by || "—"}</span> },
    {
      key: "submitted_at", label: "Filled On", sortable: true,
      render: (row) => row.submitted_at ? (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{format(new Date(row.submitted_at), "MMM d, yyyy HH:mm")}</span>
          {row.is_backdated && (
            <Badge className="bg-warning/15 text-warning text-[10px] px-1.5 py-0.5 flex items-center gap-1">
              <CalendarClock className="h-3 w-3" />backdated
            </Badge>
          )}
        </div>
      ) : <span className="text-xs text-muted-foreground">—</span>,
    },
  ];

  const studentHistoryColumns = [
    {
      key: "name", label: "Student", sortable: true, sortAccessor: (row) => row.full_name,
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
    { key: "days", label: "Days Recorded", numeric: true, sortable: true, sortAccessor: (row) => row.totalDays, render: (row) => <span className="font-mono">{row.totalDays}</span> },
    { key: "present", label: "Present", numeric: true, sortable: true, sortAccessor: (row) => row.presentDays, render: (row) => <span className="text-success font-medium font-mono">{row.presentDays}</span> },
    {
      key: "pct", label: "Attendance %", sortable: true, sortAccessor: (row) => row.pct,
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="flex-1 bg-muted rounded-full h-2 w-20">
            <div className={`h-2 rounded-full ${row.pct >= threshold ? "bg-success" : "bg-destructive"}`} style={{ width: `${row.pct}%` }} />
          </div>
          <span className={`text-sm font-semibold font-mono ${row.pct >= threshold ? "text-success" : "text-destructive"}`}>{row.pct}%</span>
        </div>
      ),
    },
  ];

  if (schoolLoading)
    return <PageSkeleton variant="plain" rows={5} label="Loading attendance" />;

  return (
    <div>
      <PageHeader title="Attendance" description="School-wide attendance overview and reports" />

      {/* View tabs */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        {[["daily", "Daily", FileCheck], ["heatmap", "Heatmap", BarChart2], ["students", "History", Users], ["report", "Report", CalendarCheck], ["unlocks", "Unlocks", Unlock], ["window", "Window", Clock]].map(([v, label, Icon]) => (
          <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${view === v ? "bg-primary text-primary-foreground" : "bg-card border border-border hover:bg-muted"}`}>
            <Icon className="h-3.5 w-3.5" />{label}
          </button>
        ))}
      </div>

      {/* Alerts */}
      {lowAttendance.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/20">
          <p className="font-semibold text-destructive text-xs flex items-center gap-1.5 whitespace-nowrap"><Users className="h-3.5 w-3.5" />{lowAttendance.length} below {threshold}%:</p>
          <div className="flex flex-wrap gap-1.5">
            {lowAttendance.slice(0, 6).map((s) => (
              <Badge key={s.id} className="bg-destructive/15 text-destructive text-xs">{s.full_name} — {s.pct}%</Badge>
            ))}
            {lowAttendance.length > 6 && <Badge className="bg-destructive/15 text-destructive text-xs">+{lowAttendance.length - 6} more</Badge>}
          </div>
        </div>
      )}

      {view === "daily" && (
        <>
          {isDailyClosed && (
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-3.5 py-2.5 border border-border bg-muted/50 text-sm">
              <span className="font-semibold text-foreground">{getClosedLabel(dailyClassification)}</span>
              <span className="text-xs text-muted-foreground">
                School is marked closed — excluded from attendance calculations (not counted as absent).
              </span>
            </div>
          )}
          <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
            <div className="flex gap-2">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full sm:w-40 h-9 rounded-lg" />
              <Select value={selectedClass} onValueChange={setSelectedClass}>
                <SelectTrigger className="w-full sm:w-40 h-9 rounded-lg"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Classes</SelectItem>
                  {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap gap-2 lg:ml-auto">
              {isDailyClosed ? (
                <div className="flex items-center gap-2 px-3 py-1.5 border border-border bg-muted text-foreground">
                  <span className="text-sm font-bold uppercase tracking-wide">Closed</span>
                  <span className="text-xs text-muted-foreground">{dailyClassification.label || "Non-school day"}</span>
                </div>
              ) : (
                [["Present", presentCount, "bg-success/10 text-success"], ["Absent", absentCount, "bg-destructive/10 text-destructive"], ["Late", lateCount, "bg-warning/10 text-warning"], ["Excused", excusedCount, "bg-primary/10 text-primary"]].map(([label, count, color]) => (
                  <div key={label} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${color}`}>
                    <span className="text-lg font-bold font-mono leading-none">{count}</span>
                    <span className="text-xs font-medium">{label}</span>
                  </div>
                ))
              )}
            </div>
          </div>
          <DataTable
            columns={columns}
            data={isDailyClosed ? [] : dailyAttendance}
            isLoading={isLoading}
            emptyMessage={isDailyClosed ? `${getClosedLabel(dailyClassification)} — school closed, no attendance required` : "No attendance recorded for this date"}
          />
        </>
      )}

      {view === "heatmap" && (
        <Card className="border shadow-sm p-6">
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
              <div key={d.date} title={`${d.date}: ${d.isClosed ? d.closedLabel : d.pct !== null ? d.pct + "%" : "No data"}`}
                className={cn("aspect-square rounded-none flex flex-col items-center justify-center text-xs font-medium border border-border/50",
                  d.isClosed ? "bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300" :
                  d.pct === null ? "bg-muted text-muted-foreground" :
                  d.pct >= 90 ? "bg-success text-white" :
                  d.pct >= 75 ? "bg-success/30 text-success" :
                  d.pct >= 50 ? "bg-warning/30 text-warning" :
                  "bg-destructive/30 text-destructive"
                )}>
                <span>{d.label}</span>
                {d.isClosed ? <span className="text-[8px] uppercase">Closed</span> : d.pct !== null && <span className="text-[9px]">{d.pct}%</span>}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4 mt-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1"><div className="h-3 w-3 bg-success" />≥90%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 bg-success/30" />75–89%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 bg-warning/30" />50–74%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 bg-destructive/30" />&lt;50%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 bg-slate-300 dark:bg-slate-700" />Closed / Holiday</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 bg-muted" />No data</div>
          </div>
        </Card>
      )}

      {view === "students" && (
        <DataTable columns={studentHistoryColumns} data={studentStats} isLoading={isLoading} paginate emptyMessage="No attendance recorded yet" />
      )}

      {view === "report" && (
        <div className="space-y-4">
          <AttendanceRangeSelector academicYears={academicYears} onChange={setReportRange} />

          {reportRange && reportStats ? (
            <>
              {/* Range + summary */}
              <div className="flex flex-wrap items-center gap-3">
                <Badge className="bg-primary-tint text-primary-deep border border-primary-tint-strong">
                  {reportRange.label}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {reportRange.start} → {reportRange.end}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                <Card className="p-3 border-border">
                  <p className="text-xs text-muted-foreground mb-1">Expected School Days</p>
                  <p className="text-xl font-bold">{reportStats.expectedDays}</p>
                </Card>
                <Card className="p-3 border-border">
                  <p className="text-xs text-muted-foreground mb-1">Weekends</p>
                  <p className="text-xl font-bold text-slate-500">{reportStats.nonSchoolCounts.weekends}</p>
                </Card>
                <Card className="p-3 border-border">
                  <p className="text-xs text-muted-foreground mb-1">Public Holidays</p>
                  <p className="text-xl font-bold text-red-600">{reportStats.nonSchoolCounts.publicHolidays}</p>
                </Card>
                <Card className="p-3 border-border">
                  <p className="text-xs text-muted-foreground mb-1">School Holidays</p>
                  <p className="text-xl font-bold text-orange-600">{reportStats.nonSchoolCounts.schoolHolidays}</p>
                </Card>
                <Card className="p-3 border-border">
                  <p className="text-xs text-muted-foreground mb-1">School Breaks</p>
                  <p className="text-xl font-bold text-amber-600">{reportStats.nonSchoolCounts.schoolBreaks}</p>
                </Card>
                <Card className="p-3 border-border">
                  <p className="text-xs text-muted-foreground mb-1">Closures</p>
                  <p className="text-xl font-bold text-red-700">{reportStats.nonSchoolCounts.schoolClosures}</p>
                </Card>
              </div>

              {/* Per-student report table */}
              <div className="border border-border overflow-hidden">
                <div className="p-4 border-b border-border">
                  <h3 className="font-semibold">Per-Student Attendance ({reportStats.students.length})</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Attendance rate = (present + late + excused) ÷ expected school days. Non-school days are excluded.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px]">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="text-left text-xs font-medium px-4 py-3">Student</th>
                        <th className="text-center text-xs font-medium px-3 py-3">Expected</th>
                        <th className="text-center text-xs font-medium px-3 py-3 text-success">Present</th>
                        <th className="text-center text-xs font-medium px-3 py-3 text-warning">Late</th>
                        <th className="text-center text-xs font-medium px-3 py-3 text-primary">Excused</th>
                        <th className="text-center text-xs font-medium px-3 py-3 text-destructive">Absent</th>
                        <th className="text-center text-xs font-medium px-3 py-3">Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {reportLoading ? (
                        <tr><td colSpan={7} className="text-center py-8 text-muted-foreground">Loading...</td></tr>
                      ) : reportStats.students.length === 0 ? (
                        <tr><td colSpan={7} className="text-center py-8 text-muted-foreground">No students found</td></tr>
                      ) : (
                        reportStats.students.map((s) => (
                          <tr key={s.student.id} className="hover:bg-muted/30">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                                  {s.student.full_name?.charAt(0)}
                                </div>
                                <div>
                                  <p className="text-sm font-medium">{s.student.full_name}</p>
                                  <p className="text-xs text-muted-foreground">{getClassName(s.student.class_id)}</p>
                                </div>
                              </div>
                            </td>
                            <td className="text-center font-mono text-sm px-3 py-3">{s.expectedDays}</td>
                            <td className="text-center font-mono text-sm text-success px-3 py-3">{s.present}</td>
                            <td className="text-center font-mono text-sm text-warning px-3 py-3">{s.late}</td>
                            <td className="text-center font-mono text-sm text-primary px-3 py-3">{s.excused}</td>
                            <td className="text-center font-mono text-sm text-destructive px-3 py-3">{s.absent}</td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2 justify-center">
                                <div className="flex-1 bg-muted rounded-full h-2 w-16 max-w-[80px]">
                                  <div className={`h-2 rounded-full ${s.rate >= threshold ? "bg-success" : "bg-destructive"}`} style={{ width: `${s.rate}%` }} />
                                </div>
                                <span className={`text-sm font-semibold font-mono ${s.rate >= threshold ? "text-success" : "text-destructive"}`}>{s.rate}%</span>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <Card className="p-8 border-border text-center">
              <CalendarCheck className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                Select a term, session, or custom range above to generate the attendance report.
              </p>
            </Card>
          )}
        </div>
      )}

      {view === "unlocks" && (
        <div className="space-y-6 max-w-2xl">
          {/* Create unlock */}
          <Card className="border shadow-sm p-6">
            <h3 className="font-semibold mb-1 flex items-center gap-2"><Unlock className="h-4 w-4 text-primary" />Unlock a past date</h3>
            <p className="text-sm text-muted-foreground mb-4">Allow teachers to submit attendance for a past date. They'll be able to fill it once, and it will be marked as backdated.</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              <div>
                <Label className="text-xs">Date to Unlock</Label>
                <Input
                  type="date"
                  max={format(new Date(Date.now() - 86400000), "yyyy-MM-dd")}
                  value={unlockForm.date}
                  onChange={(e) => setUnlockForm((f) => ({ ...f, date: e.target.value }))}
                  className="mt-1 h-9 rounded-xl"
                />
              </div>
              <div>
                <Label className="text-xs">Class</Label>
                <Select value={unlockForm.class_id} onValueChange={(v) => setUnlockForm((f) => ({ ...f, class_id: v }))}>
                  <SelectTrigger className="mt-1 h-9 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Classes</SelectItem>
                    {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Note (optional)</Label>
                <Input
                  value={unlockForm.note}
                  onChange={(e) => setUnlockForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Reason..."
                  className="mt-1 h-9 rounded-xl"
                />
              </div>
            </div>
            <Button
              onClick={() => createUnlockMutation.mutate(unlockForm)}
              disabled={createUnlockMutation.isPending || !unlockForm.date}
              className="rounded-xl"
            >
              <Unlock className="h-4 w-4 mr-2" />{createUnlockMutation.isPending ? "Unlocking..." : "Grant unlock"}
            </Button>
          </Card>

          {/* Existing unlocks */}
          <Card className="border shadow-sm p-6">
            <h3 className="font-semibold mb-4">Active Unlocks</h3>
            {unlocks.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No unlocks granted</p>
            ) : (
              <div className="space-y-2">
                {unlocks.sort((a, b) => b.date.localeCompare(a.date)).map((u) => (
                  <div key={u.id} className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge className="bg-warning/15 text-warning">{u.date}</Badge>
                        <Badge variant="secondary">{u.class_id === "all" ? "All Classes" : classes.find((c) => c.id === u.class_id)?.name || u.class_id}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Unlocked by {u.unlocked_by || "admin"}
                        {u.note && ` · ${u.note}`}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => deleteUnlockMutation.mutate(u.id)}
                      disabled={deleteUnlockMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {view === "window" && (
        <Card className="border shadow-sm p-6 max-w-lg">
          <h3 className="font-semibold mb-1 flex items-center gap-2"><Clock className="h-4 w-4 text-primary" />Attendance Submission Window</h3>
          <p className="text-sm text-muted-foreground mb-4">Set the daily deadline for teachers to submit attendance. After this time, teachers can no longer mark attendance for the day, and any class that has not submitted triggers a missed-attendance alert to you.</p>
          <div>
            <Label>Submission Deadline (Time)</Label>
            <Input type="time" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} className="mt-1.5 h-10 rounded-xl w-36" />
          </div>
          <Button onClick={handleSaveWindow} disabled={savingWindow} className="mt-6 rounded-xl">
            <Save className="h-4 w-4 mr-2" />{savingWindow ? "Saving..." : "Save window"}
          </Button>
        </Card>
      )}
    </div>
  );
}