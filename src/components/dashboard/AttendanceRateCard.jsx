import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ClipboardCheck } from "lucide-react";
import { format, subDays, eachDayOfInterval } from "date-fns";

const TABS = ["Day", "Week", "Month"];

export default function AttendanceRateCard({ attendance }) {
  const [tab, setTab] = useState("Day");
  const today = format(new Date(), "yyyy-MM-dd");

  const filterByRange = () => {
    if (tab === "Day") {
      return attendance.filter((a) => a.date === today);
    }
    if (tab === "Week") {
      const start = format(subDays(new Date(), 6), "yyyy-MM-dd");
      return attendance.filter((a) => a.date >= start && a.date <= today);
    }
    // Month
    const start = format(subDays(new Date(), 29), "yyyy-MM-dd");
    return attendance.filter((a) => a.date >= start && a.date <= today);
  };

  const records = filterByRange();
  const present = records.filter((a) => ["present", "late"].includes(a.status)).length;
  const absent = records.filter((a) => a.status === "absent").length;
  const rate = records.length > 0 ? Math.round((present / records.length) * 100) : null;

  const color = rate === null ? "text-muted-foreground" : rate >= 85 ? "text-emerald-600" : rate >= 70 ? "text-amber-600" : "text-red-500";
  const ringColor = rate === null ? "stroke-muted" : rate >= 85 ? "stroke-emerald-500" : rate >= 70 ? "stroke-amber-400" : "stroke-red-400";

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = rate !== null ? circumference - (rate / 100) * circumference : circumference;

  return (
    <Card className="border shadow-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
          Attendance Rate
        </h3>
        <div className="flex gap-1 bg-muted rounded-lg p-0.5">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${tab === t ? "bg-white shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-6">
        {/* Donut */}
        <svg width="90" height="90" className="shrink-0 -rotate-90">
          <circle cx="45" cy="45" r={radius} strokeWidth="8" fill="none" className="stroke-muted" />
          <circle
            cx="45" cy="45" r={radius} strokeWidth="8" fill="none"
            className={`${ringColor} transition-all duration-500`}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <div>
          <p className={`text-3xl font-bold font-mono ${color}`}>{rate !== null ? `${rate}%` : "—"}</p>
          <p className="text-xs text-muted-foreground mt-1">{records.length} records</p>
          <div className="flex gap-3 mt-2">
            <div className="flex items-center gap-1 text-xs text-emerald-600"><span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />{present} present</div>
            <div className="flex items-center gap-1 text-xs text-red-500"><span className="h-2 w-2 rounded-full bg-red-400 inline-block" />{absent} absent</div>
          </div>
        </div>
      </div>
    </Card>
  );
}