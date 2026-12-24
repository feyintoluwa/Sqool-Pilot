import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate, getClosedLabel } from "@/lib/schoolCalendar";
import { format, parseISO, isFuture, isToday, parseISO as parseDateISO } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, Clock, AlertCircle, CheckCircle, Lock, CheckCircle2 } from "@/lib/icons";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PageHeader from "@/components/shared/PageHeader";
import NoClassAssigned from "@/components/teacher/NoClassAssigned";
import { toast } from "sonner";
import { addToQueue, removeFromQueue } from "@/lib/offlineQueue";
import { getActiveTermValue } from "@/lib/academicTerm";

const STATUS_OPTIONS = [
  { value: "present", label: "Present", color: "bg-success/15 text-success border-success/20" },
  { value: "absent", label: "Absent", color: "bg-destructive/10 text-destructive border-destructive/20" },
  { value: "late", label: "Late", color: "bg-warning/15 text-warning border-warning/20" },
  { value: "excused", label: "Excused", color: "bg-primary/10 text-primary border-primary/20" },
];

export default function TeacherAttendance() {
  const { school, teacher, loading } = useSchoolContext();
  const today = format(new Date(), "yyyy-MM-dd");
  const [date, setDate] = useState(today);
  const [selectedClass, setSelectedClass] = useState("");
  const [attendanceMap, setAttendanceMap] = useState({});
  const qc = useQueryClient();

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  // Only load students in classes assigned to this teacher — prevents school-wide data exposure
  const myClassIds = teacher ? classes.filter((c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id)).map((c) => c.id) : [];

  const { data: students = [] } = useQuery({
    queryKey: ["students", "teacher-classes", myClassIds.join(",")],
    queryFn: () => myClassIds.length > 0 ? base44.entities.Student.filter({ class_id: { $in: myClassIds } }) : [],
    enabled: myClassIds.length > 0,
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () => school ? base44.entities.GradingConfig.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: existingAttendance = [] } = useQuery({
    queryKey: ["attendance", date, selectedClass],
    queryFn: () => selectedClass ? base44.entities.Attendance.filter({ date, class_id: selectedClass }) : [],
    enabled: !!selectedClass,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () => school ? base44.entities.AcademicYear.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });
  const currentYear = academicYears.find((y) => y.is_current) || academicYears[0] || null;
  const activeTermValue = getActiveTermValue(currentYear);

  // Fetch admin unlocks for the selected date/class
  const { data: unlocks = [] } = useQuery({
    queryKey: ["attendance-unlocks", school?.id, date],
    queryFn: () => school ? base44.entities.AttendanceUnlock.filter({ school_id: school.id, date }) : [],
    enabled: !!school && !!date,
  });

  const { calendarData } = useSchoolCalendar();
  const dayClassification = classifyDate(date, calendarData);
  const isClosedDay = !dayClassification.isExpectedSchoolDay;

  const schoolConfig = config[0] || {};
  const windowEnd = schoolConfig.attendance_window_end || "23:59";
  const now = format(new Date(), "HH:mm");

  // Check if date is in the future — completely blocked
  const isFutureDate = date > today;
  // Check if date is a past date (not today)
  const isPastDate = date < today;

  // Check if this past date has been unlocked by admin (for this class or all classes)
  const isUnlocked = unlocks.some(
    (u) => u.class_id === "all" || u.class_id === selectedClass
  );

  // Today: check the time window; past dates: only allowed if admin unlocked; closed days blocked
  const isWindowOpen = !isFutureDate && !isClosedDay && (
    date === today ? now <= windowEnd : isUnlocked
  );

  const windowClosed = !isClosedDay && date === today && now > windowEnd;

  const alreadySubmitted = existingAttendance.length > 0;

  const myClasses = teacher ? classes.filter((c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id)) : [];
  const classStudents = students.filter((s) => s.class_id === selectedClass && s.status === "active");

  useEffect(() => {
    const map = {};
    classStudents.forEach((s) => {
      const existing = existingAttendance.find((a) => a.student_id === s.id);
      map[s.id] = existing?.status || "present";
    });
    setAttendanceMap(map);
  }, [existingAttendance, selectedClass, students]);

  const [submitted, setSubmitted] = useState(false);

  const saveMutation = useMutation({
    onMutate: async () => {
      // Optimistic: mark as submitted immediately
      setSubmitted(true);
    },
    onError: (err) => {
      setSubmitted(false);
      if (err?.message === "offline") {
        toast.warning("You're offline — attendance saved locally and will sync when reconnected.");
      } else {
        toast.error("Couldn't save attendance. " + (err?.message || "Try again."));
      }
    },
    mutationFn: async () => {
      const user = await base44.auth.me();
      const submittedAt = new Date().toISOString();
      const isBackdated = date !== today;

      const records = classStudents.map((s) => ({
        student_id: s.id,
        class_id: selectedClass,
        school_id: school.id,
        date,
        status: attendanceMap[s.id] || "present",
        marked_by: user.email,
        term: activeTermValue,
        submitted_at: submittedAt,
        is_backdated: isBackdated,
      }));

      if (!navigator.onLine) {
        const className = myClasses.find((c) => c.id === selectedClass)?.name || "Class";
        addToQueue({
          id: `attendance-${selectedClass}-${date}`,
          label: `Attendance — ${className}`,
          data: { school_id: school.id, class_id: selectedClass, date, records },
        });
        throw new Error("offline");
      }

      // Use backend function (service role) to reliably save — bypasses RLS timing issues
      const res = await base44.functions.invoke("saveAttendance", {
        school_id: school.id,
        class_id: selectedClass,
        date,
        records,
      });

      if (!res.data?.success) {
        throw new Error(res.data?.error || "Failed to save attendance");
      }

      // Remove from offline queue if it was queued before
      removeFromQueue(`attendance-${selectedClass}-${date}`);

      // Notify parents of absences — don't let failure block success
      try {
        await base44.functions.invoke("notifyAbsentParents", {
          school_id: school.id,
          class_id: selectedClass,
          date,
          school_name: school?.name,
          attendance_records: records.map((r) => ({ student_id: r.student_id, status: r.status })),
        });
      } catch (_) {}
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance"] });
      toast.success("Attendance submitted");
      setSubmitted(true);
    },
  });

  // Reset submitted state when class or date changes
  useEffect(() => { setSubmitted(false); }, [selectedClass, date]);

  const setStatus = (studentId, status) => setAttendanceMap((m) => ({ ...m, [studentId]: status }));

  const summary = classStudents.reduce((acc, s) => {
    const st = attendanceMap[s.id] || "present";
    acc[st] = (acc[st] || 0) + 1;
    // Late also counts as present
    if (st === "late") acc["present"] = (acc["present"] || 0) + 1;
    return acc;
  }, {});

  if (loading) return <PageSkeleton variant="plain" rows={5} label="Loading attendance" />;

  if (teacher && myClasses.length === 0) {
    return <NoClassAssigned title="Mark Attendance" description="Record daily attendance for your class" />;
  }

  return (
    <div>
      <PageHeader title="Mark Attendance" description="Record daily attendance for your class" />

      {/* Banners */}
      {isClosedDay && (
        <div className="flex items-start gap-2.5 p-3.5 mb-4 border border-border bg-muted/60 text-foreground text-sm">
          <Lock className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
          <div>
            <p className="font-semibold">{getClosedLabel(dayClassification)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              School is marked closed on this date. Attendance cannot be recorded and this day is automatically excluded from attendance calculations (not counted as absent).
            </p>
          </div>
        </div>
      )}
      {isFutureDate && (
        <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-destructive/10 text-destructive text-sm border border-destructive/20">
          <Lock className="h-4 w-4 shrink-0" />
          You cannot take attendance for a future date.
        </div>
      )}
      {isPastDate && !isUnlocked && !isFutureDate && !isClosedDay && (
        <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-warning/15 text-warning text-sm border border-warning/20">
          <Lock className="h-4 w-4 shrink-0" />
          Past-date attendance is locked. Contact your admin to unlock this date.
        </div>
      )}
      {isPastDate && isUnlocked && (
        <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-primary/10 text-primary text-sm border border-primary/20">
          <CheckCircle className="h-4 w-4 shrink-0" />
          Admin has unlocked this past date. Attendance submitted will be marked as backdated.
        </div>
      )}
      {windowClosed && (
        <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-warning/15 text-warning text-sm border border-warning/20">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Attendance window closed at <strong className="mx-1">{windowEnd}</strong>. Editing is disabled. Contact admin to unlock.
        </div>
      )}
      {alreadySubmitted && isWindowOpen && (
        <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-success/15 text-success text-sm border border-success/20">
          <CheckCircle className="h-4 w-4 shrink-0" />
          Attendance already submitted for this date. You can re-submit to update.
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <Select value={selectedClass} onValueChange={setSelectedClass}>
          <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
          <SelectContent>{myClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
        <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="w-full sm:w-44 h-10 rounded-xl" />
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="h-4 w-4" />Window closes: <span className="font-medium">{windowEnd}</span>
        </div>
      </div>

      {/* Summary bar */}
      {selectedClass && classStudents.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mb-4">
          {STATUS_OPTIONS.map((opt) => (
            <div key={opt.value} className={`rounded-xl p-2.5 sm:p-3 text-center border ${opt.color}`}>
              <p className="text-lg sm:text-xl font-bold">{summary[opt.value] || 0}</p>
              <p className="text-xs font-medium">{opt.label}</p>
            </div>
          ))}
        </div>
      )}

      {selectedClass && classStudents.length > 0 ? (
        <>
          {/* Success feedback banner */}
          {submitted && (
            <div className="flex items-center gap-3 p-4 mb-4 rounded-xl bg-success/15 border border-success/20 text-success">
              <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
              <div>
                <p className="font-semibold text-sm">Attendance saved</p>
                <p className="text-xs text-success mt-0.5">
                  {isWindowOpen ? "You can still edit and re-submit before the window closes at " + windowEnd + "." : "The submission window is now closed."}
                </p>
              </div>
            </div>
          )}

          <Card className="overflow-hidden">
            <div className="divide-y divide-border">
              {classStudents.map((s) => {
                const currentStatus = attendanceMap[s.id] || "present";
                return (
                  <div key={s.id} className={`flex items-center justify-between px-4 sm:px-5 py-3 gap-3 ${!isWindowOpen ? "opacity-70" : ""}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-none border border-[#0A52D4]/20 bg-[#DBE1FF] dark:bg-[#334477] flex items-center justify-center text-sm font-bold text-[#0A52D4] dark:text-[#DBE1FF] shrink-0">
                        {s.full_name?.charAt(0)}
                      </div>
                      <span className="font-medium text-sm truncate">{s.full_name}</span>
                    </div>
                    {/* Mobile: select dropdown; Desktop: button row */}
                    <div className="flex-shrink-0">
                      <div className="sm:hidden">
                        <Select
                          value={currentStatus}
                          disabled={!isWindowOpen}
                          onValueChange={(val) => setStatus(s.id, val)}
                        >
                          <SelectTrigger className={`h-11 min-h-[44px] rounded-lg border text-xs font-medium w-[110px] ${STATUS_OPTIONS.find(o => o.value === currentStatus)?.color || ""}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="hidden sm:flex gap-1.5">
                        {STATUS_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            disabled={!isWindowOpen}
                            onClick={() => isWindowOpen && setStatus(s.id, opt.value)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all disabled:cursor-not-allowed ${
                              currentStatus === opt.value ? opt.color : "border-border text-muted-foreground hover:border-muted-foreground/50"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="p-4 bg-muted/30 flex items-center justify-between gap-3">
              {isClosedDay ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Lock className="h-4 w-4" />
                  School closed — attendance not required
                </div>
              ) : !isWindowOpen ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Lock className="h-4 w-4" />
                  Window closed — editing disabled
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  Window closes at <span className="font-medium">{windowEnd}</span>
                </div>
              )}
              <Button
                onClick={() => saveMutation.mutate()}
                loading={saveMutation.isPending}
                disabled={saveMutation.isPending || !isWindowOpen}
                className="rounded-xl w-full sm:w-auto"
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? "Submitting..." : alreadySubmitted ? "Update attendance" : "Submit attendance"}
              </Button>
            </div>
          </Card>
        </>
      ) : (
        <Card className="p-12 text-center text-muted-foreground">
          {selectedClass ? "No active students in this class" : "Select a class to mark attendance"}
        </Card>
      )}
    </div>
  );
}