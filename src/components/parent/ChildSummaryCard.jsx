import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { classifyDate, filterExpectedSchoolDayRecords } from "@/lib/schoolCalendar";
import { filterValidFeeRecords, toArray } from "@/lib/feeUtils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Award, ClipboardCheck, Wallet, CalendarDays, Megaphone,
  TrendingUp, CheckCircle2, XCircle, Clock,
  ChevronRight, AlertCircle,
} from "@/lib/icons";
import { format, parseISO, isToday } from "date-fns";
import { Link } from "react-router-dom";

const STATUS_STYLE = {
  present: "bg-success/10 text-success border-success/20",
  absent:  "bg-destructive/10 text-destructive border-destructive/20",
  late:    "bg-warning/10 text-warning border-warning/20",
  excused: "bg-primary/10 text-primary border-primary/20",
};
const STATUS_ICON = { present: CheckCircle2, absent: XCircle, late: Clock, excused: CheckCircle2 };

function gradeColor(total) {
  if (total >= 70) return "bg-success/10 text-success";
  if (total >= 60) return "bg-primary/10 text-primary";
  if (total >= 50) return "bg-warning/10 text-warning";
  if (total >= 40) return "bg-warning/10 text-warning";
  return "bg-destructive/10 text-destructive";
}
function gradeLetter(total) {
  if (total >= 70) return "A";
  if (total >= 60) return "B";
  if (total >= 50) return "C";
  if (total >= 40) return "D";
  return "F";
}
function naira(n) {
  return "₦" + (n || 0).toLocaleString("en-NG");
}

function MiniStat({ icon: Icon, label, value, sub, tone }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
        <Icon className="h-3 w-3" />{label}
      </div>
      <p className={`text-base font-bold leading-none ${tone || ""}`}>{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground leading-none">{sub}</p>}
    </div>
  );
}

export default function ChildSummaryCard({ child, className, schoolId, currentYear, activeTerm }) {
  const termKey = activeTerm?.value || "term_1";

  const { data: gradeEntries = [], isLoading: gradesLoading } = useQuery({
    queryKey: ["grade-entries-parent", child.id, termKey, currentYear?.id],
    queryFn: () => base44.entities.GradeEntry.filter({
      student_id: child.id, school_id: schoolId, term: termKey,
      ...(currentYear?.id ? { academic_year_id: currentYear.id } : {}),
    }),
    enabled: !!child.id && !!schoolId,
  });

  const { data: attendanceRecords = [], isLoading: attLoading } = useQuery({
    queryKey: ["attendance-parent-child", child.id, schoolId],
    queryFn: () => base44.entities.Attendance.filter({ student_id: child.id, school_id: schoolId }),
    enabled: !!child.id && !!schoolId,
  });

  const { data: schoolFees = [], isFetched: schoolFeesFetched } = useQuery({
    queryKey: ["parent-school-fees", schoolId],
    queryFn: () =>
      base44.entities.Fee.filter({ school_id: schoolId }, undefined, 1000).then(toArray),
    enabled: !!schoolId,
  });

  const { data: rawFeeRecords = [] } = useQuery({
    queryKey: ["fee-records-parent", child.id, termKey, currentYear?.id],
    queryFn: () =>
      base44.entities.FeeRecord.filter(
        {
          student_id: child.id,
          school_id: schoolId,
          term: termKey,
          ...(currentYear?.id ? { academic_year_id: currentYear.id } : {}),
        },
        undefined,
        200
      ).then(toArray),
    enabled: !!child.id && !!schoolId,
  });

  const feeRecords = schoolFeesFetched
    ? filterValidFeeRecords(rawFeeRecords, schoolFees)
    : rawFeeRecords;

  const { data: childClassRows = [] } = useQuery({
    queryKey: ["child-class-level", child.class_id],
    queryFn: () =>
      child.class_id
        ? base44.entities.Class.filter({ id: child.class_id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!child.class_id,
  });
  const childLevel = childClassRows[0]?.level || null;

  const { data: notices = [] } = useQuery({
    queryKey: ["notices-parent-dashboard", schoolId, childLevel],
    queryFn: () => base44.entities.Notice.filter({ school_id: schoolId }).then((r) =>
      (Array.isArray(r) ? r : r?.items || [])
        .filter((n) => {
          if (n.target_audience !== "all" && n.target_audience !== "parents") return false;
          if (n.target_level && n.target_level !== "all" && childLevel && n.target_level !== childLevel) {
            return false;
          }
          return true;
        })
        .sort((a, b) => (b.created_date || "").localeCompare(a.created_date || ""))
    ),
    enabled: !!schoolId,
  });

  const { data: events = [] } = useQuery({
    queryKey: ["calendar-events-parent", schoolId, childLevel],
    queryFn: () => base44.entities.CalendarEvent.filter({ school_id: schoolId }).then((r) =>
      (Array.isArray(r) ? r : r?.items || [])
        .filter((e) => {
          if (e.target_level && e.target_level !== "all" && childLevel && e.target_level !== childLevel) {
            return false;
          }
          return true;
        })
        .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
    ),
    enabled: !!schoolId,
  });

  const { calendarData } = useSchoolCalendar(schoolId);

  // --- Attendance (excluding closed days & holidays) ---
  const termAttendance = (() => {
    const valid = filterExpectedSchoolDayRecords(attendanceRecords, calendarData);
    if (!activeTerm?.start_date || !activeTerm?.end_date) return valid;
    return valid.filter((a) => a.date >= activeTerm.start_date && a.date <= activeTerm.end_date);
  })();
  const sortedAttendance = [...termAttendance].sort((a, b) => b.date.localeCompare(a.date));
  const totalDays = termAttendance.length;
  const presentDays = termAttendance.filter((a) => a.status === "present" || a.status === "late" || a.status === "excused").length;
  const absentDays = termAttendance.filter((a) => a.status === "absent").length;
  const lateDays = termAttendance.filter((a) => a.status === "late").length;
  const attendanceRate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : null;
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const isTodayClosed = !classifyDate(todayStr, calendarData).isExpectedSchoolDay;
  const todayRecord = isTodayClosed
    ? null
    : attendanceRecords.find((a) => {
        try { return isToday(parseISO(a.date)); } catch { return false; }
      });

  // --- Grades ---
  const publishedGrades = gradeEntries.filter((g) => g.report_published);
  const totalScore = publishedGrades.reduce((s, g) => s + (g.total || 0), 0);
  const avgScore = publishedGrades.length > 0 ? Math.round((totalScore / publishedGrades.length) * 10) / 10 : null;
  const bestSubject = publishedGrades.length ? publishedGrades.reduce((b, g) => (g.total || 0) > (b?.total || 0) ? g : b) : null;
  const weakestSubject = publishedGrades.length ? publishedGrades.reduce((w, g) => (g.total || 0) < (w?.total || 0) ? g : w) : null;

  // --- Fees ---
  const totalDue = feeRecords.reduce((s, f) => s + (f.amount_due || 0), 0);
  const totalPaid = feeRecords.reduce((s, f) => s + (f.amount_paid || 0), 0);
  const balance = Math.max(0, totalDue - totalPaid);
  const feeStatus = balance <= 0 && totalDue > 0 ? "paid" : balance < totalDue && totalPaid > 0 ? "partial" : totalDue > 0 ? "unpaid" : "none";
  const overdueRecords = feeRecords.filter((f) => f.status === "overdue" || (f.due_date && new Date(f.due_date) < new Date() && f.status !== "paid"));

  // --- Events ---
  const today = format(new Date(), "yyyy-MM-dd");
  const upcomingEvents = events.filter((e) => e.date >= today).slice(0, 3);

  // --- Recent activity timeline (merge attendance + grades, sort by date desc) ---
  const recentActivity = (() => {
    const items = [];
    sortedAttendance.slice(0, 3).forEach((a) => {
      items.push({ type: "attendance", date: a.date, status: a.status, label: format(parseISO(a.date), "EEE dd MMM") });
    });
    publishedGrades.slice(0, 3).forEach((g) => {
      items.push({ type: "grade", date: g.updated_date || g.created_date || today, subject: g.subject, total: g.total, grade: g.grade });
    });
    return items.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 5);
  })();

  const feeTone = feeStatus === "paid" ? "text-success" : feeStatus === "partial" ? "text-warning" : feeStatus === "unpaid" ? "text-destructive" : "text-muted-foreground";
  const feeLabel = feeStatus === "paid" ? "Cleared" : feeStatus === "partial" ? "Partial" : feeStatus === "unpaid" ? "Owing" : "—";

  return (
    <Card className="border shadow-sm overflow-hidden">
      {/* Compact header */}
      <div className="p-3.5 flex items-center gap-3 border-b border-border">
        <div className="h-10 w-10 rounded-full bg-primary flex items-center justify-center text-base font-bold text-primary-foreground shrink-0">
          {child.full_name?.charAt(0)?.toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-sm leading-tight truncate">{child.full_name}</h3>
          <p className="text-xs text-muted-foreground truncate">
            {className || "No class"} · {activeTerm?.label || "No term"}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {todayRecord ? (
            <Badge className={`text-[10px] capitalize border ${STATUS_STYLE[todayRecord.status]}`}>
              Today: {todayRecord.status}
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px]">No record today</Badge>
          )}
          <Badge className={`text-[10px] border ${feeStatus === "paid" ? "bg-success/10 text-success border-success/20" : feeStatus === "partial" ? "bg-warning/10 text-warning border-warning/20" : feeStatus === "unpaid" ? "bg-destructive/10 text-destructive border-destructive/20" : "bg-muted text-muted-foreground"}`}>
            <Wallet className="h-2.5 w-2.5 mr-0.5" />Fees: {feeLabel}
          </Badge>
        </div>
      </div>

      {/* Dense stat strip */}
      <div className="grid grid-cols-4 gap-2 p-3 border-b border-border divide-x divide-border">
        <MiniStat icon={ClipboardCheck} label="Attend" value={attendanceRate !== null ? `${attendanceRate}%` : "—"} sub={`${presentDays}/${totalDays} days`} tone={attendanceRate !== null && attendanceRate < 75 ? "text-destructive" : ""} />
        <MiniStat icon={Award} label="Average" value={avgScore !== null ? avgScore : "—"} sub={`${publishedGrades.length} subj`} tone={avgScore !== null && avgScore < 50 ? "text-destructive" : ""} />
        <MiniStat icon={Wallet} label="Balance" value={totalDue > 0 ? naira(balance) : "—"} sub={feeStatus === "paid" ? "Cleared" : `${feeRecords.length} fees`} tone={feeTone} />
        <MiniStat icon={XCircle} label="Absent" value={absentDays} sub={lateDays > 0 ? `${lateDays} late` : "0 late"} tone={absentDays > 0 ? "text-destructive" : ""} />
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <div className="px-3 pt-2">
          <TabsList className="w-full h-8">
            <TabsTrigger value="overview" className="flex-1 text-xs gap-1"><TrendingUp className="h-3 w-3" />Overview</TabsTrigger>
            <TabsTrigger value="attendance" className="flex-1 text-xs gap-1"><ClipboardCheck className="h-3 w-3" />Attend</TabsTrigger>
            <TabsTrigger value="grades" className="flex-1 text-xs gap-1"><Award className="h-3 w-3" />Grades</TabsTrigger>
            <TabsTrigger value="fees" className="flex-1 text-xs gap-1"><Wallet className="h-3 w-3" />Fees</TabsTrigger>
          </TabsList>
        </div>

        {/* OVERVIEW TAB — dense summary */}
        <TabsContent value="overview" className="px-3 pb-3 pt-2 space-y-3">
          {/* Recent activity */}
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold mb-1.5">Recent Activity</p>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">No recent activity this term.</p>
            ) : (
              <div className="space-y-1">
                {recentActivity.map((item, i) => item.type === "attendance" ? (
                  <div key={i} className="flex items-center gap-2 text-xs py-1 px-1.5 rounded hover:bg-muted/40">
                    {(() => { const I = STATUS_ICON[item.status] || CheckCircle2; return <I className={`h-3.5 w-3.5 ${item.status === "absent" ? "text-destructive" : item.status === "late" ? "text-warning" : "text-success"}`} />; })()}
                    <span className="font-medium">{item.label}</span>
                    <span className="text-muted-foreground capitalize">— {item.status}</span>
                  </div>
                ) : (
                  <div key={i} className="flex items-center gap-2 text-xs py-1 px-1.5 rounded hover:bg-muted/40">
                    <Award className="h-3.5 w-3.5 text-primary" />
                    <span className="font-medium truncate flex-1">{item.subject}</span>
                    <Badge className={`text-[10px] font-bold ${gradeColor(item.total || 0)}`}>{item.total} · {item.grade || gradeLetter(item.total || 0)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Best / Weakest */}
          {publishedGrades.length > 0 && (bestSubject || weakestSubject) && (
            <div className="grid grid-cols-2 gap-2">
              {bestSubject && (
                <div className="border-l-2 border-success pl-2.5 py-0.5">
                  <p className="text-[10px] text-muted-foreground uppercase font-medium">Strongest</p>
                  <p className="text-xs font-semibold truncate">{bestSubject.subject}</p>
                  <p className="text-xs text-success font-bold">{bestSubject.total} · {bestSubject.grade || gradeLetter(bestSubject.total)}</p>
                </div>
              )}
              {weakestSubject && weakestSubject.id !== bestSubject?.id && (
                <div className="border-l-2 border-destructive pl-2.5 py-0.5">
                  <p className="text-[10px] text-muted-foreground uppercase font-medium">Needs Work</p>
                  <p className="text-xs font-semibold truncate">{weakestSubject.subject}</p>
                  <p className="text-xs text-destructive font-bold">{weakestSubject.total} · {weakestSubject.grade || gradeLetter(weakestSubject.total)}</p>
                </div>
              )}
            </div>
          )}

          {/* Upcoming events */}
          {upcomingEvents.length > 0 && (
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 flex items-center gap-1"><CalendarDays className="h-3 w-3" />Upcoming</p>
              <div className="space-y-1">
                {upcomingEvents.map((e) => (
                  <Link key={e.id} to="/parent/notices" className="flex items-center gap-2 text-xs py-1 px-1.5 rounded hover:bg-muted/40">
                    <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded font-semibold">{format(parseISO(e.date), "dd MMM")}</span>
                    <span className="truncate flex-1">{e.title}</span>
                    <Badge variant="outline" className="text-[9px] capitalize">{e.type.replace("_", " ")}</Badge>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Recent notices */}
          {notices.length > 0 && (
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold mb-1.5 flex items-center gap-1"><Megaphone className="h-3 w-3" />Notices</p>
              <div className="space-y-1">
                {notices.slice(0, 2).map((n) => (
                  <Link key={n.id} to="/parent/notices" className="flex items-start gap-2 text-xs py-1 px-1.5 rounded hover:bg-muted/40">
                    <span className={`h-1.5 w-1.5 rounded-full mt-1 shrink-0 ${n.priority === "high" ? "bg-destructive" : n.priority === "medium" ? "bg-warning" : "bg-muted-foreground"}`} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{n.title}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{n.content?.slice(0, 60)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        {/* ATTENDANCE TAB */}
        <TabsContent value="attendance" className="px-3 pb-3 pt-2">
          {attLoading ? (
            <p className="text-xs text-muted-foreground text-center py-3">Loading...</p>
          ) : sortedAttendance.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">No attendance records this term.</p>
          ) : (
            <div className="space-y-0.5 max-h-56 overflow-y-auto scrollbar-thin pr-0.5">
              {sortedAttendance.map((a) => {
                const I = STATUS_ICON[a.status] || CheckCircle2;
                return (
                  <div key={a.id} className="flex items-center justify-between py-1 px-1.5 rounded hover:bg-muted/40">
                    <div className="flex items-center gap-2">
                      <I className={`h-3.5 w-3.5 ${a.status === "absent" ? "text-destructive" : a.status === "late" ? "text-warning" : "text-success"}`} />
                      <span className="text-xs font-medium">{format(parseISO(a.date), "EEE, dd MMM")}</span>
                    </div>
                    <Badge className={`text-[10px] capitalize border ${STATUS_STYLE[a.status]}`}>{a.status}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* GRADES TAB */}
        <TabsContent value="grades" className="px-3 pb-3 pt-2">
          {gradesLoading ? (
            <p className="text-xs text-muted-foreground text-center py-3">Loading...</p>
          ) : gradeEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">No grades this term.</p>
          ) : (
            <div className="space-y-1">
              {gradeEntries.map((g) => (
                <div key={g.id} className="py-1.5 px-1.5 rounded hover:bg-muted/40">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium truncate">{g.subject}</span>
                    {g.report_published ? (
                      <Badge className={`text-[10px] font-bold ${gradeColor(g.total || 0)}`}>{g.total} · {g.grade || gradeLetter(g.total || 0)}</Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">Pending</Badge>
                    )}
                  </div>
                  {g.report_published && (
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full ${g.total >= 70 ? "bg-success" : g.total >= 50 ? "bg-primary" : g.total >= 40 ? "bg-warning" : "bg-destructive"}`} style={{ width: `${Math.min(100, g.total || 0)}%` }} />
                      </div>
                      <span className="text-[9px] text-muted-foreground font-mono">{g.ca1 ?? "—"}/{g.ca2 ?? "—"}/{g.exam ?? "—"}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* FEES TAB */}
        <TabsContent value="fees" className="px-3 pb-3 pt-2">
          {feeRecords.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">No fee records this term.</p>
          ) : (
            <div className="space-y-2">
              {overdueRecords.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs text-destructive border-l-2 border-destructive pl-2 py-1">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {overdueRecords.length} fee(s) overdue
                </div>
              )}
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-border">
                <span className="text-muted-foreground">Total Due</span>
                <span className="font-bold">{naira(totalDue)}</span>
              </div>
              {feeRecords.map((f) => {
                const bal = Math.max(0, (f.amount_due || 0) - (f.amount_paid || 0));
                return (
                  <div key={f.id} className="py-1.5 px-1.5 rounded hover:bg-muted/40 border border-border">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-xs font-medium truncate">{f.fee_name || "Fee"}</span>
                      <Badge className={`text-[9px] ${f.status === "paid" ? "bg-success/10 text-success" : f.status === "partial" ? "bg-warning/10 text-warning" : f.status === "overdue" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>
                        {f.status}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>Paid {naira(f.amount_paid || 0)} / {naira(f.amount_due || 0)}</span>
                      {bal > 0 && <span className="font-semibold text-destructive">Bal {naira(bal)}</span>}
                    </div>
                    {f.due_date && f.status !== "paid" && (
                      <p className="text-[9px] text-muted-foreground mt-0.5">Due: {format(parseISO(f.due_date), "dd MMM yyyy")}</p>
                    )}
                  </div>
                );
              })}
              <Link to="/parent/fees" className="flex items-center justify-center gap-1 text-xs text-primary font-medium pt-1 hover:underline">
                View all fees <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </Card>
  );
}