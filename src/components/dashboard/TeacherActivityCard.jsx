import { useMemo, useState } from "react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ClipboardList, ChevronDown, ChevronUp } from "lucide-react";

function timeAgo(isoString) {
  if (!isoString) return null;
  try {
    return formatDistanceToNow(parseISO(isoString), { addSuffix: true });
  } catch {
    return null;
  }
}

function ActivityBadge({ label, time }) {
  if (!time) return <span className="text-xs text-muted-foreground">Never</span>;
  return (
    <div className="text-right">
      <p className="text-xs font-medium text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground">{time}</p>
    </div>
  );
}

const PREVIEW = 4;

export default function TeacherActivityCard({ teachers, attendance, gradeEntries }) {
  const [expanded, setExpanded] = useState(false);
  const rows = useMemo(() => {
    return teachers.map((teacher) => {
      // Last attendance marked by this teacher (marked_by = teacher email)
      const teacherAttendance = attendance
        .filter((a) => a.marked_by === teacher.email)
        .sort((a, b) => (b.submitted_at || b.date || "").localeCompare(a.submitted_at || a.date || ""));

      // Last grade entry by this teacher
      const teacherGrades = gradeEntries
        .filter((g) => g.teacher_id === teacher.id)
        .sort((a, b) => (b.updated_date || "").localeCompare(a.updated_date || ""));

      const lastAttendance = teacherAttendance[0]?.submitted_at || (teacherAttendance[0]?.date ? teacherAttendance[0].date + "T00:00:00Z" : null);
      const lastGrade = teacherGrades[0]?.updated_date || null;

      return { teacher, lastAttendance, lastGrade };
    });
  }, [teachers, attendance, gradeEntries]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardList className="h-4 w-4 text-primary" />
          Teacher Activity
        </CardTitle>
        <p className="text-xs text-muted-foreground">Last time each teacher updated attendance or recorded grades</p>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-border">
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">No teacher data available.</p>
          )}
          {(expanded ? rows : rows.slice(0, PREVIEW)).map(({ teacher, lastAttendance, lastGrade }) => (
            <div key={teacher.id} className="flex items-center justify-between px-6 py-3 hover:bg-muted/30 transition-colors">
              {/* Teacher Info */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-sm font-semibold text-primary shrink-0">
                  {teacher.full_name?.charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{teacher.full_name}</p>
                  <p className="text-xs text-muted-foreground truncate">{teacher.subject || "—"}</p>
                </div>
              </div>

              {/* Activity columns */}
              <div className="flex items-center gap-6 shrink-0 ml-4">
                <ActivityBadge label="Attendance" time={timeAgo(lastAttendance)} />
                <ActivityBadge label="Grades" time={timeAgo(lastGrade)} />
                <Badge
                  className={
                    !lastAttendance && !lastGrade
                      ? "bg-destructive/10 text-destructive border-destructive/20"
                      : "bg-success/10 text-success border-success/20"
                  }
                  variant="outline"
                >
                  {!lastAttendance && !lastGrade ? "Inactive" : "Active"}
                </Badge>
              </div>
            </div>
          ))}
        </div>
        {rows.length > PREVIEW && (
          <div className="px-6 py-3 border-t border-border">
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              {expanded ? <><ChevronUp className="h-3.5 w-3.5" /> Show less</> : <><ChevronDown className="h-3.5 w-3.5" /> See full ({rows.length} teachers)</>}
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}