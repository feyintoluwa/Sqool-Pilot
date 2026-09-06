import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Award, ClipboardCheck, BookOpen, TrendingUp } from "lucide-react";
import { format, parseISO } from "date-fns";

const STATUS_STYLE = {
  present: "bg-success/10 text-success border-success/20",
  absent:  "bg-destructive/10 text-destructive border-destructive/20",
  late:    "bg-warning/10 text-warning border-warning/20",
  excused: "bg-primary/10 text-primary border-primary/20",
};

function gradeColor(total) {
  if (total >= 70) return "bg-success/10 text-success";
  if (total >= 60) return "bg-primary/10 text-primary";
  if (total >= 50) return "bg-warning/10 text-warning";
  if (total >= 40) return "bg-warning/10 text-warning";
  return "bg-destructive/10 text-destructive";
}

export default function ChildSummaryCard({ child, className, schoolId, currentYear, activeTerm }) {
  const termKey = activeTerm?.value || "term_1";

  const { data: gradeEntries = [], isLoading: gradesLoading } = useQuery({
    queryKey: ["grade-entries-parent", child.id, termKey, currentYear?.id],
    queryFn: () => base44.entities.GradeEntry.filter({
      student_id: child.id,
      school_id: schoolId,
      term: termKey,
      ...(currentYear?.id ? { academic_year_id: currentYear.id } : {}),
    }),
    enabled: !!child.id && !!schoolId,
  });

  const { data: attendanceRecords = [], isLoading: attLoading } = useQuery({
    queryKey: ["attendance-parent-child", child.id, schoolId],
    queryFn: () => base44.entities.Attendance.filter({ student_id: child.id, school_id: schoolId }),
    enabled: !!child.id && !!schoolId,
  });

  // Filter attendance to current term date range if available
  const termAttendance = (() => {
    if (!activeTerm?.start_date || !activeTerm?.end_date) return attendanceRecords;
    return attendanceRecords.filter((a) => a.date >= activeTerm.start_date && a.date <= activeTerm.end_date);
  })();

  const sortedAttendance = [...termAttendance].sort((a, b) => b.date.localeCompare(a.date));

  // Attendance stats
  const totalDays = termAttendance.length;
  const presentDays = termAttendance.filter((a) => a.status === "present" || a.status === "late").length;
  const absentDays = termAttendance.filter((a) => a.status === "absent").length;
  const attendanceRate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : null;

  // Grade stats
  const publishedGrades = gradeEntries.filter((g) => g.report_published);
  const totalScore = publishedGrades.reduce((s, g) => s + (g.total || 0), 0);
  const avgScore = publishedGrades.length > 0 ? Math.round((totalScore / publishedGrades.length) * 10) / 10 : null;

  return (
    <Card className="border-0 shadow-sm overflow-hidden">
      {/* Child header */}
      <div className="p-5 flex items-center gap-4 border-b border-border bg-muted/20">
        <div className="h-12 w-12 rounded-full bg-primary flex items-center justify-center text-lg font-bold text-primary-foreground shrink-0">
          {child.full_name?.charAt(0)?.toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-base">{child.full_name}</h3>
          <p className="text-sm text-muted-foreground">
            {className || "No class"} · {activeTerm?.label || "No active term"}{currentYear ? ` · ${currentYear.name}` : ""}
          </p>
        </div>
        {/* Quick stats */}
        <div className="hidden sm:flex items-center gap-3 shrink-0">
          {attendanceRate !== null && (
            <div className="text-center">
              <p className={`text-lg font-bold ${attendanceRate >= 75 ? "text-emerald-600" : "text-red-600"}`}>{attendanceRate}%</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Attendance</p>
            </div>
          )}
          {avgScore !== null && (
            <div className="text-center">
              <p className={`text-lg font-bold ${avgScore >= 70 ? "text-emerald-600" : avgScore >= 50 ? "text-amber-600" : "text-red-600"}`}>{avgScore}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Avg Score</p>
            </div>
          )}
        </div>
      </div>

      <Tabs defaultValue="attendance" className="w-full">
        <div className="px-5 pt-3">
          <TabsList className="w-full">
            <TabsTrigger value="attendance" className="flex-1 gap-1.5 text-xs">
              <ClipboardCheck className="h-3.5 w-3.5" />Attendance
            </TabsTrigger>
            <TabsTrigger value="grades" className="flex-1 gap-1.5 text-xs">
              <Award className="h-3.5 w-3.5" />Grades
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Attendance Tab */}
        <TabsContent value="attendance" className="px-5 pb-5 pt-3">
          {/* Summary row */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            {[
              { label: "Days Recorded", value: totalDays, cls: "bg-muted" },
              { label: "Present / Late", value: presentDays, cls: "bg-emerald-50 text-emerald-700" },
              { label: "Absent", value: absentDays, cls: "bg-red-50 text-red-700" },
            ].map(({ label, value, cls }) => (
              <div key={label} className={`rounded-xl p-3 text-center ${cls}`}>
                <p className="text-lg font-bold">{value}</p>
                <p className="text-[10px] font-medium mt-0.5 leading-tight">{label}</p>
              </div>
            ))}
          </div>

          {attLoading ? (
            <p className="text-sm text-muted-foreground text-center py-4">Loading...</p>
          ) : sortedAttendance.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No attendance records for this term.</p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto scrollbar-thin pr-1">
              {sortedAttendance.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-muted/40 transition-colors">
                  <span className="text-sm font-medium">
                    {format(parseISO(a.date), "EEE, dd MMM yyyy")}
                  </span>
                  <Badge className={`text-xs capitalize border ${STATUS_STYLE[a.status] || "bg-muted text-muted-foreground"}`}>
                    {a.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Grades Tab */}
        <TabsContent value="grades" className="px-5 pb-5 pt-3">
          {gradesLoading ? (
            <p className="text-sm text-muted-foreground text-center py-4">Loading...</p>
          ) : gradeEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No grade entries for this term.</p>
          ) : (
            <>
              {/* Average summary */}
              {avgScore !== null && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/10 mb-4">
                  <TrendingUp className="h-4 w-4 text-primary shrink-0" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">Term Average ({publishedGrades.length} subject{publishedGrades.length !== 1 ? "s" : ""})</p>
                    <p className="font-bold text-base">{avgScore} / 100</p>
                  </div>
                  <Badge className={`text-sm font-bold ${gradeColor(avgScore)}`}>{avgScore >= 70 ? "A" : avgScore >= 60 ? "B" : avgScore >= 50 ? "C" : avgScore >= 40 ? "D" : "F"}</Badge>
                </div>
              )}

              <div className="space-y-2">
                {gradeEntries.map((g) => (
                  <div key={g.id} className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-muted/40 transition-colors">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{g.subject}</p>
                      <p className="text-xs text-muted-foreground">
                        CA1: {g.ca1 ?? "—"} · CA2: {g.ca2 ?? "—"} · Exam: {g.exam ?? "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      {g.report_published ? (
                        <Badge className={`text-xs font-bold ${gradeColor(g.total || 0)}`}>{g.total ?? "—"}</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">Pending</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {publishedGrades.length < gradeEntries.length && (
                <p className="text-xs text-muted-foreground mt-3 text-center">
                  {gradeEntries.length - publishedGrades.length} subject(s) not yet published
                </p>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </Card>
  );
}