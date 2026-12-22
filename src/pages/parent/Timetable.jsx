import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import PageHeader from "@/components/shared/PageHeader";
import AppLoader from "@/components/shared/AppLoader";
import { WEEKDAYS } from "@/lib/timetableSolver";

export default function ParentTimetable() {
  const { schoolId, linkedStudents = [], loading } = useParentContext();
  const [selectedChildId, setSelectedChildId] = useState("");

  const activeChild = useMemo(() => {
    if (selectedChildId) {
      const found = linkedStudents.find((s) => s.id === selectedChildId);
      if (found) return found;
    }
    return linkedStudents[0] || null;
  }, [linkedStudents, selectedChildId]);

  const { data: versions = [], isLoading } = useQuery({
    queryKey: ["parent-published-timetable", schoolId],
    enabled: Boolean(schoolId),
    queryFn: () =>
      base44.entities.TimetableVersion.filter({
        school_id: schoolId,
        status: "published",
      }),
  });

  const published = useMemo(() => {
    const sorted = [...(versions || [])].sort((a, b) =>
      String(b.created_at || b.created_date || "").localeCompare(
        String(a.created_at || a.created_date || "")
      )
    );
    if (activeChild?.class_id) {
      const matchingClassVersion = sorted.find((v) =>
        (v.lessons || []).some((l) => l.class_id === activeChild.class_id)
      );
      if (matchingClassVersion) return matchingClassVersion;
    }
    return sorted[0] || null;
  }, [versions, activeChild?.class_id]);

  if (loading || isLoading) return <AppLoader />;

  const classLessons = (published?.lessons || []).filter(
    (l) => activeChild?.class_id && l.class_id === activeChild.class_id
  );

  const grid = published?.slot_grid || { enabledDays: WEEKDAYS, maxPeriods: 8, daySchedules: {} };
  const days = grid.enabledDays?.length ? grid.enabledDays : WEEKDAYS;
  const maxPeriods = grid.maxPeriods || 8;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <PageHeader
          title="Class Timetable"
          description={
            activeChild
              ? `Weekly lesson schedule for ${activeChild.first_name || ""} ${activeChild.surname || ""}`
              : "View your child's published class timetable"
          }
        />
        <div className="flex items-center gap-2">
          {linkedStudents.length > 1 && (
            <select
              value={activeChild?.id || ""}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="h-9 border border-[#C3C6D7] bg-card px-3 text-xs font-semibold rounded-none"
            >
              {linkedStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.first_name} {s.surname}
                </option>
              ))}
            </select>
          )}
          {published && classLessons.length > 0 && (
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

      {!activeChild ? (
        <div className="border border-[#C3C6D7] bg-card p-8 text-center">
          <p className="text-base font-semibold">No linked student found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Link your child&apos;s student profile to view their class timetable.
          </p>
        </div>
      ) : !published || classLessons.length === 0 ? (
        <div className="border border-[#C3C6D7] bg-card p-8 text-center">
          <p className="text-base font-semibold">No published timetable yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The school has not published a timetable for your child&apos;s class yet.
          </p>
        </div>
      ) : (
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
                    const matches = classLessons.filter(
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
                                className="border border-[#C3C6D7] bg-muted/30 p-2"
                              >
                                <p className="font-bold text-foreground">{m.subject_name}</p>
                                {m.teacher_name && (
                                  <p className="text-[11px] text-muted-foreground">
                                    {m.teacher_name}
                                  </p>
                                )}
                                {m.room_name && (
                                  <p className="font-mono text-[10px] text-[#0A52D4]">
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
      )}
    </div>
  );
}
