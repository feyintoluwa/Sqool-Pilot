import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageHeader from "@/components/shared/PageHeader";
import AppLoader from "@/components/shared/AppLoader";
import { WEEKDAYS } from "@/lib/timetableSolver";

const LEVEL_BADGE = { all: "All Levels", primary: "Primary", secondary: "Secondary" };

export default function TeacherTimetable() {
  const { school, teacher, currentYear, currentTerm, loading } = useSchoolContext();
  const schoolId = school?.id || teacher?.school_id;
  const [selectedVersionId, setSelectedVersionId] = useState("");

  const { data: versions = [], isLoading } = useQuery({
    queryKey: ["teacher-published-timetable", schoolId],
    enabled: Boolean(schoolId),
    queryFn: () =>
      base44.entities.TimetableVersion.filter({
        school_id: schoolId,
        status: "published",
      }),
  });

  // Scope published versions to active session & term when available, and match versions where this teacher teaches
  const relevantVersions = useMemo(() => {
    const sorted = [...(versions || [])].sort((a, b) =>
      String(b.created_at || b.created_date || "").localeCompare(
        String(a.created_at || a.created_date || "")
      )
    );
    const activeSessionVersions = currentYear?.id
      ? sorted.filter((v) => !v.academic_year_id || v.academic_year_id === currentYear.id)
      : sorted;
    const pool = activeSessionVersions.length > 0 ? activeSessionVersions : sorted;
    const activeTermName = currentTerm?.name || "";
    const termPool = activeTermName
      ? pool.filter((v) => !v.term_name || v.term_name === activeTermName)
      : pool;
    const finalPool = termPool.length > 0 ? termPool : pool;

    const mine = finalPool.filter(
      (v) =>
        teacher?.id &&
        ((v.lessons || []).some((l) => l.teacher_id === teacher.id) ||
          (v.substitutions || []).some((s) => s.substitute_teacher_id === teacher.id))
    );
    return mine.length > 0 ? mine : finalPool.slice(0, 1);
  }, [versions, currentYear?.id, currentTerm?.name, teacher?.id]);

  const published = useMemo(() => {
    if (selectedVersionId) {
      const found = relevantVersions.find((v) => v.id === selectedVersionId);
      if (found) return found;
    }
    return relevantVersions[0] || null;
  }, [relevantVersions, selectedVersionId]);

  if (loading || isLoading) return <AppLoader />;

  const myLessons = (published?.lessons || []).filter(
    (l) => teacher?.id && l.teacher_id === teacher.id
  );
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingCover = (published?.substitutions || []).filter(
    (s) => teacher?.id && s.substitute_teacher_id === teacher.id && s.date >= todayIso
  );

  const grid = published?.slot_grid || { enabledDays: WEEKDAYS, maxPeriods: 8, daySchedules: {} };
  const days = grid.enabledDays?.length ? grid.enabledDays : WEEKDAYS;
  const maxPeriods = grid.maxPeriods || 8;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <PageHeader
          title="My Timetable"
          description={
            published
              ? `${published.name} · ${myLessons.length} weekly lessons`
              : "Your weekly teaching timetable"
          }
        />
        <div className="flex flex-wrap items-center gap-2">
          {relevantVersions.length > 1 && (
            <div className="inline-flex border border-[#C3C6D7] bg-card">
              {relevantVersions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVersionId(v.id)}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                    published?.id === v.id
                      ? "bg-[#0A52D4] text-white"
                      : "text-foreground hover:bg-muted"
                  }`}
                >
                  {LEVEL_BADGE[v.level] || v.name}
                </button>
              ))}
            </div>
          )}
          {published && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none"
            >
              Print / PDF
            </button>
          )}
        </div>
      </div>

      {!published ? (
        <div className="border border-[#C3C6D7] bg-card p-8 text-center">
          <p className="text-base font-semibold">No published timetable yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Once your school administration publishes the term timetable, your weekly classes will appear here.
          </p>
        </div>
      ) : (
        <>
          {upcomingCover.length > 0 && (
            <div className="border border-amber-300 bg-[#FEF3C7]/60 p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#78350F]">
                Assigned Relief / Substitution Cover ({upcomingCover.length})
              </p>
              <ul className="space-y-1 text-xs text-[#78350F]">
                {upcomingCover.map((sub) => (
                  <li key={sub.id}>
                    • <strong>{sub.date} ({sub.day})</strong> · Period {sub.period} —{" "}
                    <strong>{sub.class_name}</strong> ({sub.subject_name}, covering for{" "}
                    {sub.absent_teacher_name})
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-card overflow-x-auto">
            <table className="w-full border-collapse min-w-[700px] text-xs">
              <thead>
                <tr className="bg-[#0A52D4] text-white text-left uppercase text-[11px]">
                  <th className="p-3 border-r border-white/20 w-28">Day</th>
                  {Array.from({ length: maxPeriods }, (_, i) => i + 1).map((p) => {
                    const pMeta = grid.daySchedules?.[days[0]]?.periods?.find(
                      (x) => x.period === p
                    );
                    return (
                      <th key={p} className="p-2.5 border-r border-white/20">
                        <div>Period {p}</div>
                        {pMeta && (
                          <div className="font-mono text-[10px] text-white/80 font-normal">
                            {pMeta.start_time}–{pMeta.end_time}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                {days.map((day) => (
                  <tr key={day}>
                    <td className="p-3 font-bold border-r border-[#C3C6D7] dark:border-[#434654] bg-muted/40">
                      {day}
                    </td>
                    {Array.from({ length: maxPeriods }, (_, i) => i + 1).map((period) => {
                      const matches = myLessons.filter(
                        (l) => l.day === day && Number(l.period) === period
                      );
                      return (
                        <td
                          key={period}
                          className="p-2 border-r border-[#C3C6D7] dark:border-[#434654] align-top min-w-[110px]"
                        >
                          {matches.length === 0 ? (
                            <span className="text-[11px] text-muted-foreground">—</span>
                          ) : (
                            <div className="space-y-1">
                              {matches.map((m) => (
                                <div
                                  key={m.id}
                                  className="border border-[#0A52D4]/40 bg-[#DBE1FF]/40 p-2"
                                >
                                  <p className="font-bold text-foreground">{m.subject_name}</p>
                                  <p className="text-[11px] font-semibold text-[#0A52D4]">
                                    {m.class_name}
                                  </p>
                                  {m.room_name && (
                                    <p className="font-mono text-[10px] text-muted-foreground">
                                      {m.room_name}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
