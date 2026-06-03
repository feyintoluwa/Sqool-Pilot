import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Card } from "@/components/ui/card";
import { Filter, ChevronDown } from "lucide-react";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { useState } from "react";

const ACTION_COLORS = {
  grade: "bg-amber-400",
  fee: "bg-emerald-500",
  student: "bg-blue-500",
  attendance: "bg-rose-400",
  teacher: "bg-violet-500",
  default: "bg-muted-foreground",
};

function getActionColor(action = "") {
  const a = action.toLowerCase();
  if (a.includes("grade") || a.includes("score")) return ACTION_COLORS.grade;
  if (a.includes("fee") || a.includes("payment")) return ACTION_COLORS.fee;
  if (a.includes("student") || a.includes("enroll") || a.includes("promot")) return ACTION_COLORS.student;
  if (a.includes("attendance")) return ACTION_COLORS.attendance;
  if (a.includes("teacher") || a.includes("admin")) return ACTION_COLORS.teacher;
  return ACTION_COLORS.default;
}

function formatTimestamp(dateStr) {
  if (!dateStr) return "";
  const d = parseISO(dateStr);
  const timeStr = format(d, "h:mmaaa");
  if (isToday(d)) return `Today ${timeStr}`;
  if (isYesterday(d)) return `Yesterday ${timeStr}`;
  return `${format(d, "EEE d MMM")} · ${timeStr}`;
}

export default function AuditTrailLog() {
  const { school } = useSchoolContext();
  const [showAll, setShowAll] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [actionFilter, setActionFilter] = useState("all");

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["audit-logs", school?.id],
    queryFn: () =>
      base44.entities.AuditLog.filter({ school_id: school.id }, "-created_date", 100),
    enabled: !!school,
  });

  const FILTER_OPTIONS = [
    { value: "all", label: "All Actions" },
    { value: "grade", label: "Grades" },
    { value: "fee", label: "Fees" },
    { value: "student", label: "Students" },
    { value: "attendance", label: "Attendance" },
    { value: "teacher", label: "Teachers / Admins" },
  ];

  const filtered = actionFilter === "all"
    ? logs
    : logs.filter((l) => getActionColor(l.action) === ACTION_COLORS[actionFilter]);

  const visible = showAll ? filtered : filtered.slice(0, 5);

  return (
    <Card className="border-0 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h2 className="text-base font-semibold tracking-tight">Activity log</h2>
        <div className="relative">
          <button
            onClick={() => setFilterOpen((v) => !v)}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <Filter className="h-4 w-4" />
          </button>
          {filterOpen && (
            <div className="absolute right-0 top-7 z-20 bg-card border border-border rounded-xl shadow-lg py-1.5 min-w-[170px]">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => { setActionFilter(opt.value); setFilterOpen(false); }}
                  className={`w-full text-left px-4 py-2 text-sm hover:bg-muted transition-colors ${
                    actionFilter === opt.value ? "text-primary font-medium" : "text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Log entries */}
      <div className="divide-y divide-border">
        {isLoading ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">Loading…</div>
        ) : visible.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">No activity recorded yet.</div>
        ) : (
          visible.map((log) => {
            const dot = getActionColor(log.action);
            const meta = [];
            if (log.details) {
              try {
                const parsed = JSON.parse(log.details);
                if (parsed.class) meta.push(parsed.class);
                if (parsed.term) meta.push(parsed.term);
                if (parsed.note) meta.push(parsed.note);
              } catch {
                if (log.details.length < 60) meta.push(log.details);
              }
            }

            return (
              <div key={log.id} className="px-5 py-3.5 hover:bg-muted/40 transition-colors">
                <div className="flex items-start gap-3">
                  <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${dot}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-snug">
                      {log.actor_name && (
                        <span className="font-semibold">{log.actor_name} </span>
                      )}
                      {log.action?.replace(/_/g, " ").toLowerCase()}
                      {log.target_name && (
                        <span className="font-semibold"> — {log.target_name}</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatTimestamp(log.created_date)}
                      {meta.length > 0 && ` · ${meta.join(" · ")}`}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Show more */}
      {filtered.length > 5 && (
        <div className="flex justify-center py-3 border-t border-border">
          <button
            onClick={() => setShowAll((v) => !v)}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <span className="h-6 w-6 rounded-full border border-border flex items-center justify-center">
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showAll ? "rotate-180" : ""}`} />
            </span>
          </button>
        </div>
      )}
    </Card>
  );
}