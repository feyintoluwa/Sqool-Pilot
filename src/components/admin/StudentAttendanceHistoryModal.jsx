import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Icon from "@/components/ui/icon";
import {
  computeStudentAttendanceMetrics,
  normalizeStudentStatus,
  parseClassAndArm,
  getStudentAdmissionDate,
} from "@/lib/studentAttendanceAnalytics";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const STATUS_BADGE = {
  present: { label: "Present", cls: "bg-[#DCFCE7] text-[#14532D]" },
  absent: { label: "Absent", cls: "bg-[#FFDAD6] text-[#93000A]" },
  excused: { label: "Excused", cls: "bg-[#DBE1FF] text-[#1B2E5F]" },
  unmarked: { label: "Unmarked", cls: "bg-[#E7E7F2] text-[#434654]" },
};

export default function StudentAttendanceHistoryModal({
  open,
  onOpenChange,
  student,
  className,
  expectedDays,
  attendanceLookup,
  auditLogs = [],
  threshold = 75,
  canEdit = false,
  onEditRecord,
}) {
  const metrics = useMemo(() => {
    if (!student) return null;
    return computeStudentAttendanceMetrics(student, expectedDays, attendanceLookup);
  }, [student, expectedDays, attendanceLookup]);

  const admissionDate = student ? getStudentAdmissionDate(student) : null;

  // Individual scheduled school day records for this student (newest first, NO timestamps!)
  const individualRecords = useMemo(() => {
    if (!student) return [];
    const eligible = admissionDate
      ? expectedDays.filter((d) => d >= admissionDate)
      : expectedDays;
    return [...eligible]
      .sort((a, b) => b.localeCompare(a))
      .map((dateStr) => {
        const rec = attendanceLookup.get(`${student.id}::${dateStr}`) || null;
        return {
          date: dateStr,
          record: rec,
          status: normalizeStudentStatus(rec?.status),
          note: rec?.description || "",
        };
      });
  }, [student, expectedDays, admissionDate, attendanceLookup]);

  // Audit entries for this student
  const studentAudit = useMemo(() => {
    if (!student) return [];
    return auditLogs
      .map((log) => {
        let parsed = null;
        try {
          parsed = log.details ? JSON.parse(log.details) : null;
        } catch {
          parsed = null;
        }
        return { log, parsed };
      })
      .filter(({ log, parsed }) => parsed?.student_id === student.id || log.target_name === student.full_name)
      .slice(0, 15);
  }, [auditLogs, student]);

  if (!student || !metrics) return null;

  const { baseClass, arm } = parseClassAndArm(className);
  const rate = metrics.attendancePct;
  const belowThreshold = rate !== null && rate < threshold;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto rounded-none p-0">
        {/* Sharp Royal Blue Header */}
        <div className="bg-[#0A52D4] text-white px-5 py-4">
          <DialogHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.6px] font-semibold text-white/80">
                  STUDENT ATTENDANCE HISTORY
                </p>
                <DialogTitle
                  style={FONT_HEADLINE}
                  className="text-[20px] font-bold text-white mt-0.5"
                >
                  {student.full_name}
                </DialogTitle>
                <p className="text-[12px] text-white/90 mt-0.5 tabular-nums">
                  {student.admission_number || "No Adm. No."} · {baseClass}
                  {arm !== "—" ? ` (Arm ${arm})` : ""}
                  {admissionDate ? ` · Admitted ${admissionDate}` : ""}
                </p>
              </div>
              {belowThreshold && (
                <span className="px-2 py-1 bg-[#FFDAD6] text-[#93000A] text-[11px] font-semibold uppercase shrink-0">
                  Below {threshold}%
                </span>
              )}
            </div>
          </DialogHeader>
        </div>

        <div className="p-5 space-y-5">
          {/* 5-Metric Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#C3C6D7] dark:border-[#434654] divide-y sm:divide-y-0 sm:divide-x divide-[#C3C6D7] dark:divide-[#434654]">
            {[
              { label: "Scheduled", value: metrics.scheduledDays, cls: "text-[#191B23] dark:text-[#E1E2ED]" },
              { label: "Present", value: metrics.present, cls: "text-[#15803D]" },
              { label: "Absent", value: metrics.absent, cls: "text-[#BA1A1A]" },
              { label: "Excused", value: metrics.excused, cls: "text-[#0A52D4] dark:text-[#B4C5FF]" },
              {
                label: "Rate",
                value: rate !== null ? `${rate.toFixed(1)}%` : "—",
                cls: belowThreshold ? "text-[#BA1A1A]" : "text-[#15803D]",
              },
            ].map((item) => (
              <div key={item.label} className="p-3 flex flex-col gap-0.5">
                <span className="text-[10px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  {item.label}
                </span>
                <span style={FONT_MONO} className={`text-[18px] font-bold tabular-nums ${item.cls}`}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          {metrics.currentConsecutiveAbsent >= 2 && (
            <div className="border border-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 text-[12px] text-[#93000A] font-medium">
              Alert: {metrics.currentConsecutiveAbsent} consecutive unexplained absences recorded on recent scheduled school days.
            </div>
          )}

          {/* Monthly Attendance Breakdown */}
          {metrics.monthlyBreakdown.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
                Monthly Attendance Breakdown
              </h3>
              <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                {metrics.monthlyBreakdown.map((m) => (
                  <div key={m.monthKey} className="px-3.5 py-2.5 flex items-center gap-3">
                    <div className="w-32 shrink-0">
                      <p className="text-[13px] font-semibold">{m.label}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {m.present}P · {m.absent}A · {m.excused}E / {m.scheduled}d
                      </p>
                    </div>
                    <div className="flex-1 h-2 bg-[#E7E7F2] dark:bg-[#282A32]">
                      <div
                        className={`h-2 ${m.pct >= threshold ? "bg-[#15803D]" : "bg-[#BA1A1A]"}`}
                        style={{ width: `${Math.min(100, m.pct)}%` }}
                      />
                    </div>
                    <span
                      style={FONT_MONO}
                      className={`w-14 text-right text-[12px] font-semibold tabular-nums ${
                        m.pct >= threshold ? "text-[#15803D]" : "text-[#BA1A1A]"
                      }`}
                    >
                      {m.pct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Individual Attendance Records (NO clock-in/arrival times!) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
                Individual Attendance Records ({individualRecords.length} scheduled days)
              </h3>
            </div>
            {individualRecords.length === 0 ? (
              <p className="text-xs text-muted-foreground border border-border p-4 text-center">
                No scheduled school days in this period.
              </p>
            ) : (
              <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654] max-h-64 overflow-y-auto">
                {individualRecords.slice(0, 60).map((row) => {
                  const badge = STATUS_BADGE[row.status] || STATUS_BADGE.unmarked;
                  let dateLabel = row.date;
                  try {
                    dateLabel = format(parseISO(row.date), "EEE, dd MMM yyyy");
                  } catch {
                    // keep raw
                  }
                  return (
                    <div
                      key={row.date}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[13px]">{dateLabel}</p>
                        {row.note && (
                          <p className="text-[11px] text-muted-foreground truncate">
                            Note: {row.note}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEditRecord?.(student, row.date, row.record)}
                            className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold text-[#0A52D4] hover:bg-[#F3F3FE] rounded-none"
                          >
                            <Icon name="edit" style={{ fontSize: "13px" }} />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Correction Audit Trail for this Student */}
          {studentAudit.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
                Manual Correction History ({studentAudit.length})
              </h3>
              <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                {studentAudit.map(({ log, parsed }) => (
                  <div key={log.id} className="px-3.5 py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {parsed?.date || "—"}: {parsed?.previous_status || "unmarked"} →{" "}
                        {parsed?.new_status || "updated"}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {log.created_date
                          ? format(new Date(log.created_date), "dd MMM yyyy, HH:mm")
                          : ""}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      By {log.actor_name || log.actor_email || "Admin"}
                      {parsed?.reason ? ` · "${parsed.reason}"` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
