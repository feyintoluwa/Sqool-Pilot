import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  computeDaySlotGrid,
  detectLessonConflicts,
  evaluateTimetableQuality,
  isSlotBlockedForClass,
} from "@/lib/timetableSolver";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

export default function TimetableEditorTab({
  school,
  config,
  versions = [],
  activeVersion,
  onSelectVersion,
  onUpdateLessons,
  onPublishVersion,
  onDeleteVersion,
  onResolveWithLocks,
  resolving,
  classes = [],
  teachers = [],
}) {
  const [viewMode, setViewMode] = useState("class"); // "class" | "teacher" | "room"
  const [targetId, setTargetId] = useState("");
  const [dragLessonId, setDragLessonId] = useState(null);
  const [hoverCell, setHoverCell] = useState("");

  const grid = useMemo(
    () => activeVersion?.slot_grid || computeDaySlotGrid(config),
    [activeVersion?.slot_grid, config]
  );

  const lessons = Array.isArray(activeVersion?.lessons) ? activeVersion.lessons : [];
  const rooms = Array.isArray(config?.rooms) ? config.rooms : [];

  // Default target selection when switching view modes
  const effectiveTargetId = useMemo(() => {
    if (viewMode === "class") {
      if (classes.some((c) => c.id === targetId)) return targetId;
      return classes[0]?.id || "";
    }
    if (viewMode === "teacher") {
      if (teachers.some((t) => t.id === targetId)) return targetId;
      return teachers[0]?.id || "";
    }
    if (rooms.some((r) => r.id === targetId)) return targetId;
    return rooms[0]?.id || "";
  }, [viewMode, targetId, classes, teachers, rooms]);

  const conflicts = useMemo(
    () => detectLessonConflicts(lessons, config),
    [lessons, config]
  );

  const quality = useMemo(
    () => evaluateTimetableQuality(lessons, config, grid),
    [lessons, config, grid]
  );

  const filteredLessons = useMemo(() => {
    if (!effectiveTargetId) return [];
    if (viewMode === "class") return lessons.filter((l) => l.class_id === effectiveTargetId);
    if (viewMode === "teacher") return lessons.filter((l) => l.teacher_id === effectiveTargetId);
    return lessons.filter((l) => l.room_id === effectiveTargetId);
  }, [lessons, viewMode, effectiveTargetId]);

  const toggleLockLesson = (lessonId) => {
    const next = lessons.map((l) => (l.id === lessonId ? { ...l, locked: !l.locked } : l));
    onUpdateLessons(next);
  };

  const handleLockAllVisible = (lockState) => {
    const visibleIds = new Set(filteredLessons.map((l) => l.id));
    const next = lessons.map((l) => (visibleIds.has(l.id) ? { ...l, locked: lockState } : l));
    onUpdateLessons(next);
    toast.success(lockState ? "Pinned all visible lessons" : "Unpinned visible lessons");
  };

  const handleDropOnSlot = (day, period) => {
    setHoverCell("");
    if (!dragLessonId) return;
    const dragged = lessons.find((l) => l.id === dragLessonId);
    setDragLessonId(null);
    if (!dragged) return;
    if (dragged.locked) {
      toast.info("Unlock this lesson first before moving it.");
      return;
    }
    if (dragged.day === day && Number(dragged.period) === Number(period)) return;

    // Check if there is an existing lesson in the current view at (day, period) to swap with
    const occupant = filteredLessons.find(
      (l) => l.day === day && Number(l.period) === Number(period) && l.id !== dragged.id
    );

    if (occupant && occupant.locked) {
      toast.error(`Cannot swap with "${occupant.subject_name}" because it is pinned/locked.`);
      return;
    }

    const next = lessons.map((l) => {
      if (l.id === dragged.id) {
        return { ...l, day, period: Number(period) };
      }
      if (occupant && l.id === occupant.id) {
        return { ...l, day: dragged.day, period: Number(dragged.period) };
      }
      return l;
    });

    const nextConflicts = detectLessonConflicts(next, config);
    const createdConflict = nextConflicts[dragged.id];
    onUpdateLessons(next);
    if (createdConflict && createdConflict.length > 0) {
      toast.warning(`Moved with conflict: ${createdConflict[0]}`);
    } else {
      toast.success(occupant ? "Swapped lessons cleanly" : "Moved lesson cleanly");
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  if (versions.length === 0 || !activeVersion) {
    return (
      <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-8 text-center space-y-2">
        <p className="text-[16px] font-bold">No generated timetables yet</p>
        <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
          Complete the <strong>Setup Wizard</strong> and click <strong>Generate 3 Timetable Options</strong> to view, drag-and-drop edit, lock, and publish timetables.
        </p>
      </div>
    );
  }

  const currentTargetLabel =
    viewMode === "class"
      ? classes.find((c) => c.id === effectiveTargetId)?.name || "Class"
      : viewMode === "teacher"
      ? teachers.find((t) => t.id === effectiveTargetId)?.full_name || "Teacher"
      : rooms.find((r) => r.id === effectiveTargetId)?.name || "Room";

  const lockedCount = lessons.filter((l) => l.locked).length;

  return (
    <div className="space-y-4">
      {/* Version Switcher & Actions Bar */}
      <div className="print:hidden bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]">
            Version:
          </span>
          <select
            value={activeVersion.id}
            onChange={(e) => onSelectVersion(e.target.value)}
            className="h-9 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-3 text-[13px] font-bold rounded-none"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} {v.status === "published" ? "★ (Published)" : `(${v.status || "draft"})`} —{" "}
                {v.quality_score ?? 0}%
              </option>
            ))}
          </select>

          {activeVersion.status === "published" ? (
            <span className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] text-[11px] font-bold uppercase">
              Live for Teachers &amp; Parents
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onPublishVersion(activeVersion)}
              className="px-3.5 py-1.5 bg-emerald-700 text-white text-[12px] font-semibold uppercase tracking-wider hover:bg-emerald-800 rounded-none"
            >
              Publish This Timetable
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={resolving}
            onClick={() => onResolveWithLocks({ minimalDisruption: false })}
            title="Keeps all locked/pinned lessons in place and re-optimizes the rest"
            className="px-3 py-1.5 border border-[#0A52D4] text-[#0A52D4] text-[12px] font-semibold hover:bg-[#0A52D4] hover:text-white disabled:opacity-50 rounded-none"
          >
            {resolving ? "Re-solving..." : `Lock (${lockedCount}) & Re-Solve`}
          </button>

          <button
            type="button"
            disabled={resolving}
            onClick={() => onResolveWithLocks({ minimalDisruption: true })}
            title="Mid-term re-solve: penalizes moving existing lessons to minimize schedule disruption"
            className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold hover:border-[#0A52D4] disabled:opacity-50 rounded-none"
          >
            Mid-Term Re-Solve (Min Disruption)
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold hover:border-[#0A52D4] rounded-none"
          >
            Print / PDF
          </button>

          <button
            type="button"
            onClick={() => onDeleteVersion(activeVersion)}
            className="px-2.5 py-1.5 border border-[#C3C6D7] text-[#BA1A1A] text-[12px] font-semibold hover:bg-[#FFDAD6]/40 rounded-none"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Quality Score & Report Strip */}
      <div className="print:hidden grid grid-cols-2 sm:grid-cols-5 border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] divide-x divide-y sm:divide-y-0 divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#1D1F27]">
        <div className="p-3">
          <span className="text-[10px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            QUALITY SCORE
          </span>
          <p style={FONT_HEADLINE} className="text-[22px] font-bold text-[#0A52D4]">
            {quality.quality_score}%
          </p>
        </div>
        <div className="p-3">
          <span className="text-[10px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            HARD CONFLICTS
          </span>
          <p
            style={FONT_HEADLINE}
            className={`text-[22px] font-bold ${
              quality.report.hard_conflicts > 0 ? "text-[#BA1A1A]" : "text-[#15803D]"
            }`}
          >
            {quality.report.hard_conflicts}
          </p>
        </div>
        <div className="p-3">
          <span className="text-[10px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            MORNING HEAVY CORE
          </span>
          <p style={FONT_HEADLINE} className="text-[22px] font-bold">
            {quality.report.morning_heavy_pct}%
          </p>
        </div>
        <div className="p-3">
          <span className="text-[10px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            TEACHER GAPS
          </span>
          <p style={FONT_HEADLINE} className="text-[22px] font-bold">
            {quality.report.teacher_gaps}
          </p>
        </div>
        <div className="p-3">
          <span className="text-[10px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            PREFERENCES MET
          </span>
          <p style={FONT_HEADLINE} className="text-[22px] font-bold">
            {quality.report.preference_satisfaction_pct}%
          </p>
        </div>
      </div>

      {/* View Mode & Target Filter */}
      <div className="print:hidden bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: "class", label: "Per Class" },
            { key: "teacher", label: "Per Teacher" },
            { key: "room", label: "Per Room" },
          ].map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                setViewMode(m.key);
                setTargetId("");
              }}
              className={`px-3 py-1.5 text-[12px] font-semibold border rounded-none ${
                viewMode === m.key
                  ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                  : "border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B]"
              }`}
            >
              {m.label}
            </button>
          ))}

          <select
            value={effectiveTargetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="h-9 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[13px] font-bold rounded-none"
          >
            {viewMode === "class" &&
              classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            {viewMode === "teacher" &&
              teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            {viewMode === "room" &&
              rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-[12px]">
          <button
            type="button"
            onClick={() => handleLockAllVisible(true)}
            className="px-2.5 py-1 border border-[#C3C6D7] font-semibold hover:border-[#0A52D4] rounded-none"
          >
            Pin All Visible
          </button>
          <button
            type="button"
            onClick={() => handleLockAllVisible(false)}
            className="px-2.5 py-1 border border-[#C3C6D7] font-semibold hover:border-[#0A52D4] rounded-none"
          >
            Unpin Visible
          </button>
        </div>
      </div>

      {/* Print Header (only visible when printing PDF) */}
      <div className="hidden print:block border-b-2 border-black pb-3 mb-4">
        <h1 className="text-xl font-bold uppercase">{school?.name || "School Timetable"}</h1>
        <p className="text-sm">
          {activeVersion.term_name ? `${activeVersion.term_name} · ` : ""}
          {viewMode.toUpperCase()} TIMETABLE: <strong>{currentTargetLabel}</strong>
        </p>
      </div>

      {/* Interactive Drag-and-Drop Timetable Grid */}
      <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] overflow-x-auto">
        <table className="w-full border-collapse min-w-[760px] text-[12px]">
          <thead>
            <tr className="bg-[#0A52D4] text-white text-left text-[11px] uppercase tracking-wider">
              <th className="p-3 border-r border-white/20 w-28">Day</th>
              {Array.from({ length: grid.maxPeriods || 8 }, (_, i) => i + 1).map((p) => {
                const sampleDay = grid.enabledDays[0];
                const pMeta = grid.daySchedules?.[sampleDay]?.periods?.find(
                  (x) => x.period === p
                );
                const hasBreakAfter = (grid.breakAfterPeriods || []).includes(p);
                return (
                  <th
                    key={p}
                    className={`p-2.5 border-r border-white/20 ${
                      hasBreakAfter ? "border-r-4 border-r-amber-300" : ""
                    }`}
                  >
                    <div>Period {p}</div>
                    {pMeta && (
                      <div style={FONT_MONO} className="text-[10px] text-white/80 font-normal">
                        {pMeta.start_time}–{pMeta.end_time}
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
            {(grid.enabledDays || []).map((day) => {
              const dayLen = grid.daySchedules?.[day]?.periods?.length || grid.maxPeriods || 8;
              return (
                <tr key={day}>
                  <td className="p-3 font-bold border-r border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] align-top">
                    {day}
                  </td>
                  {Array.from({ length: grid.maxPeriods || 8 }, (_, i) => i + 1).map((period) => {
                    const cellKey = `${day}:${period}`;
                    const hasBreakAfter = (grid.breakAfterPeriods || []).includes(period);

                    if (period > dayLen) {
                      return (
                        <td
                          key={period}
                          className="p-2 bg-slate-100 dark:bg-[#11131B] text-center text-[11px] text-slate-400 border-r border-[#C3C6D7] dark:border-[#434654]"
                        >
                          Closed
                        </td>
                      );
                    }

                    const blocked = isSlotBlockedForClass(
                      config,
                      day,
                      period,
                      viewMode === "class" ? effectiveTargetId : null
                    );

                    const cellLessons = filteredLessons.filter(
                      (l) => l.day === day && Number(l.period) === period
                    );

                    const isHover = hoverCell === cellKey;

                    return (
                      <td
                        key={period}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (hoverCell !== cellKey) setHoverCell(cellKey);
                        }}
                        onDragLeave={() => {
                          if (hoverCell === cellKey) setHoverCell("");
                        }}
                        onDrop={() => handleDropOnSlot(day, period)}
                        className={`p-1.5 align-top border-r border-[#C3C6D7] dark:border-[#434654] min-w-[115px] h-20 transition-colors ${
                          hasBreakAfter ? "border-r-4 border-r-amber-300" : ""
                        } ${isHover ? "bg-[#DBE1FF]/60" : ""}`}
                      >
                        {blocked && cellLessons.length === 0 ? (
                          <div className="h-full border border-dashed border-[#C3C6D7] bg-[#F4F7FC] dark:bg-[#11131B] p-2 flex items-center justify-center text-center text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                            {blocked.label}
                          </div>
                        ) : cellLessons.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-[10px] text-slate-400">
                            Free
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {cellLessons.map((les) => {
                              const lesConflicts = conflicts[les.id] || [];
                              const hasConflict = lesConflicts.length > 0;
                              return (
                                <div
                                  key={les.id}
                                  draggable={!les.locked}
                                  onDragStart={() => setDragLessonId(les.id)}
                                  onDragEnd={() => {
                                    setDragLessonId(null);
                                    setHoverCell("");
                                  }}
                                  title={
                                    hasConflict
                                      ? `CONFLICT: ${lesConflicts.join(" | ")}`
                                      : "Drag to move/swap, or click pin to lock"
                                  }
                                  className={`p-2 border flex flex-col gap-0.5 ${
                                    hasConflict
                                      ? "border-2 border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A]"
                                      : les.locked
                                      ? "border-[#0A52D4] bg-[#DBE1FF]/50 dark:bg-[#0A52D4]/25"
                                      : "border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] cursor-grab"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <span className="font-bold leading-tight">
                                      {les.subject_name}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleLockLesson(les.id)}
                                      className="print:hidden text-[11px] opacity-75 hover:opacity-100 shrink-0"
                                      title={les.locked ? "Unlock lesson" : "Pin / Lock lesson"}
                                    >
                                      {les.locked ? "🔒" : "🔓"}
                                    </button>
                                  </div>

                                  {viewMode !== "class" && (
                                    <span className="text-[10px] font-semibold text-[#0A52D4]">
                                      {les.class_name}
                                    </span>
                                  )}
                                  {viewMode !== "teacher" && les.teacher_name && (
                                    <span className="text-[10px] text-[#434654] dark:text-[#C3C6D7] truncate">
                                      {les.teacher_name}
                                    </span>
                                  )}
                                  {viewMode !== "room" && les.room_name && (
                                    <span
                                      style={FONT_MONO}
                                      className="text-[9px] text-[#434654] dark:text-[#C3C6D7] truncate"
                                    >
                                      {les.room_name}
                                    </span>
                                  )}
                                  {hasConflict && (
                                    <span className="text-[9px] font-bold uppercase text-[#BA1A1A]">
                                      ⚠ {lesConflicts[0]}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="print:hidden text-[11px] text-[#434654] dark:text-[#C3C6D7]">
        Amber vertical divider marks break positions ({(config?.breaks || []).map((b) => `${b.name} after P${b.after_period}`).join(", ")}). Drag unlocked cards to move or swap slots; red borders indicate live conflicts.
      </p>
    </div>
  );
}
