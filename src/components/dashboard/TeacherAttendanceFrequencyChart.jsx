import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Activity } from "lucide-react";

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border rounded-lg shadow-sm px-3 py-2 text-xs">
      <p className="font-semibold text-foreground mb-0.5">{d.name}</p>
      <p className="text-muted-foreground">{d.value} attendance logs (last 30 days)</p>
    </div>
  );
};

export default function TeacherAttendanceFrequencyChart({ teachers = [], attendance = [] }) {
  const data = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const cutoffStr = cutoff.toISOString().split("T")[0];

    // Count unique dates per teacher email (each date = one submission)
    const emailToCount = {};
    attendance.forEach((a) => {
      if (!a.marked_by || !a.date) return;
      if (a.date < cutoffStr) return;
      if (!emailToCount[a.marked_by]) emailToCount[a.marked_by] = new Set();
      emailToCount[a.marked_by].add(a.date);
    });

    return teachers
      .map((t) => ({
        name: t.full_name?.split(" ")[0] || "—",
        fullName: t.full_name || "—",
        value: emailToCount[t.email]?.size || 0,
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12); // cap at 12 for readability
  }, [teachers, attendance]);

  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-primary" />
          Attendance Logging Frequency
        </CardTitle>
        <p className="text-xs text-muted-foreground">Unique days each teacher submitted attendance — last 30 days</p>
      </CardHeader>
      <CardContent className="pt-2 pb-4">
        {data.every((d) => d.value === 0) ? (
          <p className="text-sm text-muted-foreground text-center py-8">No attendance data in the last 30 days.</p>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }} barCategoryGap="30%">
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted))" }} />
              <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                {data.map((entry, i) => {
                  const ratio = max > 0 ? entry.value / max : 0;
                  const color =
                    ratio >= 0.7 ? "hsl(var(--primary))"
                    : ratio >= 0.4 ? "hsl(var(--chart-3))"
                    : "hsl(var(--destructive))";
                  return <Cell key={i} fill={color} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
        {/* Legend */}
        <div className="flex items-center gap-4 mt-3 justify-center text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-primary inline-block" /> Consistent (≥70%)</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500 inline-block" /> Moderate</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-destructive inline-block" /> Low / Inactive</span>
        </div>
      </CardContent>
    </Card>
  );
}