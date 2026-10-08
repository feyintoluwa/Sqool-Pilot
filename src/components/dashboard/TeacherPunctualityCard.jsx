import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Timer, ChevronDown, ChevronUp } from "@/lib/icons";

const PREVIEW = 5;

export default function TeacherPunctualityCard({ teachers, totalStats, lateStats }) {
  const [expanded, setExpanded] = useState(false);

  const rows = (totalStats?.rows || [])
    .map((row) => {
      const teacher = teachers.find((t) => t.id === row.teacher_id);
      if (!teacher) return null;
      const lateRow = (lateStats?.rows || []).find((r) => r.teacher_id === row.teacher_id);
      const lateCount = lateRow?.count || 0;
      const totalCount = row.count || 0;
      const onTime = totalCount - lateCount;
      const rate = totalCount > 0 ? Math.round((onTime / totalCount) * 100) : null;
      return { teacher, totalCount, lateCount, onTime, rate };
    })
    .filter(Boolean)
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));

  const overallRate = rows.length > 0
    ? Math.round((rows.reduce((sum, r) => sum + r.onTime, 0) / rows.reduce((sum, r) => sum + r.totalCount, 0)) * 100)
    : null;

  const rateColor = (rate) => {
    if (rate === null) return "text-muted-foreground";
    if (rate >= 90) return "text-success";
    if (rate >= 75) return "text-warning";
    return "text-destructive";
  };

  return (
    <Card>
      <div className="p-6">
        <h3 className="font-semibold mb-1 flex items-center gap-2">
          <Timer className="h-4 w-4 text-muted-foreground" />
          Teacher Punctuality
        </h3>
        <p className="text-xs text-muted-foreground mb-4">Last 30 days · on-time vs late clock-ins</p>

        <div className="flex items-end gap-3 mb-5">
          <p className={`text-3xl font-bold font-mono ${rateColor(overallRate)}`}>
            {overallRate !== null ? `${overallRate}%` : "—"}
          </p>
          <p className="text-xs text-muted-foreground mb-1.5">
            {rows.length > 0 ? `${rows.reduce((s, r) => s + r.totalCount, 0)} total clock-ins` : "No clock-in data"}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Rankings</p>
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-3">No attendance data yet.</p>
          )}
          {(expanded ? rows : rows.slice(0, PREVIEW)).map(({ teacher, totalCount, lateCount, onTime, rate }, idx) => (
            <div key={teacher.id} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-mono text-muted-foreground w-5 shrink-0">{idx + 1}</span>
                <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                  {teacher.full_name?.charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{teacher.full_name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {onTime} on time · {lateCount} late
                  </p>
                </div>
              </div>
              <span className={`text-sm font-semibold font-mono shrink-0 ${rateColor(rate)}`}>
                {rate !== null ? `${rate}%` : "—"}
              </span>
            </div>
          ))}
          {rows.length > PREVIEW && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="mt-2 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              {expanded
                ? <><ChevronUp className="h-3.5 w-3.5" /> Show less</>
                : <><ChevronDown className="h-3.5 w-3.5" /> See all ({rows.length} teachers)</>}
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}