import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { format, subDays, parseISO, eachDayOfInterval } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle, XCircle, Clock, FileCheck, Users, BarChart2, Unlock, Trash2, CalendarClock, Save } from "lucide-react";
import AppLoader from "@/components/shared/AppLoader";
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

  if (schoolLoading) return <AppLoader />;

  return (
    <div>
      <PageHeader title="Attendance" description="School-wide attendance overview and reports" />

      {/* View tabs */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        {[["daily", "Daily", FileCheck], ["heatmap", "Heatmap", BarChart2], ["students", "History", Users], ["unlocks", "Unlocks", Unlock], ["window", "Window", Clock]].map(([v, label, Icon]) => (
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
              {[["Present", presentCount, "bg-success/10 text-success"], ["Absent", absentCount, "bg-destructive/10 text-destructive"], ["Late", lateCount, "bg-warning/10 text-warning"], ["Excused", excusedCount, "bg-primary/10 text-primary"]].map(([label, count, color]) => (
                <div key={label} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${color}`}>
                  <span className="text-lg font-bold font-mono leading-none">{count}</span>
                  <span className="text-xs font-medium">{label}</span>
                </div>
              ))}
            </div>
          </div>
          <DataTable columns={columns} data={dailyAttendance} isLoading={isLoading} emptyMessage="No attendance recorded for this date" />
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
              <div key={d.date} title={`${d.date}: ${d.pct !== null ? d.pct + "%" : "No data"}`}
                className={cn("aspect-square rounded-lg flex flex-col items-center justify-center text-xs font-medium",
                  d.pct === null ? "bg-muted text-muted-foreground" :
                  d.pct >= 90 ? "bg-success text-white" :
                  d.pct >= 75 ? "bg-success/30 text-success" :
                  d.pct >= 50 ? "bg-warning/30 text-warning" :
                  "bg-destructive/30 text-destructive"
                )}>
                <span>{d.label}</span>
                {d.pct !== null && <span className="text-[9px]">{d.pct}%</span>}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-success" />≥90%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-success/30" />75–89%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-warning/30" />50–74%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-destructive/30" />&lt;50%</div>
            <div className="flex items-center gap-1"><div className="h-3 w-3 rounded bg-muted" />No data</div>
          </div>
        </Card>
      )}

      {view === "students" && (
        <DataTable columns={studentHistoryColumns} data={studentStats} isLoading={isLoading} paginate emptyMessage="No attendance recorded yet" />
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