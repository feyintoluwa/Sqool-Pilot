import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ShieldCheck, ChevronDown, ChevronUp } from "lucide-react";
import { format, subDays, eachDayOfInterval } from "date-fns";

const PREVIEW = 4;

export default function TeacherComplianceCard({ classes, attendance, teachers }) {
  const [expanded, setExpanded] = useState(false);
  const today = format(new Date(), "yyyy-MM-dd");
  // School days in last 7 days (Mon–Fri only)
  const last7 = eachDayOfInterval({ start: subDays(new Date(), 6), end: new Date() })
    .filter((d) => d.getDay() !== 0 && d.getDay() !== 6)
    .map((d) => format(d, "yyyy-MM-dd"));

  // Classes that have a teacher assigned
  const assignedClasses = classes.filter((c) => c.teacher_id);
  const totalExpected = assignedClasses.length * last7.length;

  // Count distinct class+date combos where attendance was submitted
  const submitted = new Set();
  attendance
    .filter((a) => last7.includes(a.date))
    .forEach((a) => submitted.add(`${a.class_id}__${a.date}`));

  const submittedCount = [...submitted].filter(key => {
    const [classId] = key.split("__");
    return assignedClasses.some((c) => c.id === classId);
  }).length;

  const rate = totalExpected > 0 ? Math.round((submittedCount / totalExpected) * 100) : null;
  const color = rate === null ? "text-muted-foreground" : rate >= 90 ? "text-success" : rate >= 70 ? "text-warning" : "text-destructive";

  // Today's compliance per teacher
  const todayRows = assignedClasses.map((cls) => {
    const teacher = teachers.find((t) => t.id === cls.teacher_id);
    const submitted = attendance.some((a) => a.class_id === cls.id && a.date === today);
    return { cls, teacher, submitted };
  });

  return (
    <Card className="border shadow-sm p-6">
      <h3 className="font-semibold mb-1 flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-muted-foreground" />
        Teacher Submission Compliance
      </h3>
      <p className="text-xs text-muted-foreground mb-4">Last 7 school days</p>

      <div className="flex items-end gap-3 mb-5">
        <p className={`text-3xl font-bold font-mono ${color}`}>{rate !== null ? `${rate}%` : "—"}</p>
        <p className="text-xs text-muted-foreground mb-1.5">{submittedCount} / {totalExpected} submissions</p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Today's Status</p>
        {todayRows.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-3">No assigned classes</p>
        )}
        {(expanded ? todayRows : todayRows.slice(0, PREVIEW)).map(({ cls, teacher, submitted }) => (
          <div key={cls.id} className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{cls.name}</p>
              <p className="text-xs text-muted-foreground truncate">{teacher?.full_name || "Unassigned"}</p>
            </div>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${submitted ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>
              {submitted ? "Submitted" : "Pending"}
            </span>
          </div>
        ))}
        {todayRows.length > PREVIEW && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="mt-2 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            {expanded ? <><ChevronUp className="h-3.5 w-3.5" /> Show less</> : <><ChevronDown className="h-3.5 w-3.5" /> See full ({todayRows.length} classes)</>}
          </button>
        )}
      </div>
    </Card>
  );
}