import { useMemo, useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import {
  checkTimetableFeasibility,
  computeDaySlotGrid,
  DEFAULT_SOFT_WEIGHTS,
  inferSubjectProfile,
  ROOM_TYPES,
  WEEKDAYS,
} from "@/lib/timetableSolver";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const WIZARD_STEPS = [
  { key: 1, label: "1. School Day" },
  { key: 2, label: "2. Classes & Rooms" },
  { key: 3, label: "3. Subjects & Curriculum" },
  { key: 4, label: "4. Teachers & Rules" },
  { key: 5, label: "5. Feasibility & Generate" },
];

const SOFT_RULE_LABELS = [
  { key: "spread_across_days", label: "Spread each subject across different days" },
  { key: "heavy_in_morning", label: "Place heavy subjects (Maths, English, Sciences) in the morning" },
  { key: "minimize_teacher_gaps", label: "Minimize idle gaps in teacher daily schedules" },
  { key: "balance_daily_load", label: "Balance each teacher's daily teaching load" },
  { key: "respect_preferences", label: "Respect teacher preferences (no 1st/last period, consecutive caps)" },
  { key: "rotate_friday_last", label: "Avoid putting heavy subjects in Friday last period" },
];

export default function SetupWizardTab({
  config,
  onChangeConfig,
  onSaveConfig,
  savingConfig,
  classes = [],
  subjects = [],
  teachers = [],
  onGenerateOptions,
  generating,
  genProgress,
}) {
  const [step, setStep] = useState(1);
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || "all");
  const [selectedTeacherId, setSelectedTeacherId] = useState(teachers[0]?.id || "");

  // Step 1 forms
  const [newBreak, setNewBreak] = useState({ name: "Short Break", after_period: 3, duration_minutes: 15 });
  const [newBlock, setNewBlock] = useState({ label: "Assembly", day: "Monday", period: 1 });

  // Step 2 forms
  const [newRoom, setNewRoom] = useState({ name: "", room_type: "science_lab", capacity: 35 });

  // Step 3 custom curriculum row
  const [newRow, setNewRow] = useState({
    class_id: classes[0]?.id || "",
    subject_name: "",
    teacher_id: "",
    periods_per_week: 3,
    max_per_day: 2,
    double_rule: "none",
  });

  // Step 4 natural language rule + pinned lesson
  const [nlText, setNlText] = useState("");
  const [parsingNl, setParsingNl] = useState(false);
  const [pendingNlActions, setPendingNlActions] = useState([]);
  const [newPin, setNewPin] = useState({
    class_id: classes[0]?.id || "",
    subject_name: "",
    teacher_id: "",
    day: "Friday",
    period: 6,
  });

  const grid = useMemo(() => computeDaySlotGrid(config), [config]);
  const feasibility = useMemo(
    () => checkTimetableFeasibility(config, classes, teachers),
    [config, classes, teachers]
  );

  const uniqueSubjectNames = useMemo(() => {
    const names = new Set();
    for (const s of subjects || []) if (s.name) names.add(s.name.trim());
    for (const r of config?.curriculum || []) if (r.subject_name) names.add(r.subject_name.trim());
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [subjects, config?.curriculum]);

  // Sync missing classes/subjects from database without overwriting edited rows
  const handleSyncFromSchoolData = () => {
    const existingKeys = new Set(
      (config.curriculum || []).map(
        (r) => `${r.class_id}:${String(r.subject_name || "").toLowerCase()}`
      )
    );
    const nextProfiles = { ...(config.subject_profiles || {}) };
    const nextCurriculum = [...(config.curriculum || [])];
    let added = 0;

    for (const sub of subjects || []) {
      if (!sub.class_id || !sub.name) continue;
      const lower = sub.name.trim().toLowerCase();
      if (!nextProfiles[lower]) {
        nextProfiles[lower] = inferSubjectProfile(sub.name);
      }
      const key = `${sub.class_id}:${lower}`;
      if (!existingKeys.has(key)) {
        const prof = nextProfiles[lower];
        nextCurriculum.push({
          id: `cur-${sub.id}-${Date.now()}`,
          class_id: sub.class_id,
          subject_id: sub.id,
          subject_name: sub.name.trim(),
          teacher_id: sub.teacher_id || "",
          periods_per_week: prof.weight === "heavy" ? 4 : prof.weight === "light" ? 2 : 3,
          max_per_day: 2,
          double_rule: "none",
          parallel_group_id: "",
          combined_with_class_id: "",
        });
        existingKeys.add(key);
        added++;
      }
    }

    onChangeConfig({
      ...config,
      subject_profiles: nextProfiles,
      curriculum: nextCurriculum,
    });
    toast.success(
      added > 0
        ? `Imported ${added} class-subject rows from your school's Subjects setup`
        : "Curriculum matrix already includes all configured class subjects"
    );
  };

  const handleParsePlainEnglish = async (e) => {
    e.preventDefault();
    if (!nlText.trim()) return;
    setParsingNl(true);
    try {
      const res = await base44.functions.invoke("parseTimetableRule", {
        text: nlText.trim(),
        teachers: teachers.map((t) => ({ id: t.id, full_name: t.full_name })),
        classes: classes.map((c) => ({ id: c.id, name: c.name })),
        maxPeriods: grid.maxPeriods || 8,
      });
      const data = res?.data ?? res;
      if (!data?.actions || data.actions.length === 0) {
        toast.info(data?.message || "Could not extract a rule. Try mentioning a teacher name and day.");
      } else {
        setPendingNlActions(data.actions);
      }
    } catch {
      toast.error("Could not parse rule right now.");
    } finally {
      setParsingNl(false);
    }
  };

  const handleApplyParsedActions = () => {
    const nextTeacherRules = { ...(config.teacher_rules || {}) };
    const nextBlocked = [...(config.blocked_slots || [])];

    for (const act of pendingNlActions) {
      if (act.teacher_id) {
        const prev = nextTeacherRules[act.teacher_id] || {};
        if (act.type === "teacher_max_week") {
          nextTeacherRules[act.teacher_id] = { ...prev, max_per_week: Number(act.value) };
        } else if (act.type === "teacher_max_day") {
          nextTeacherRules[act.teacher_id] = { ...prev, max_per_day: Number(act.value) };
        } else if (act.type === "teacher_no_first_period") {
          nextTeacherRules[act.teacher_id] = { ...prev, no_first_period: true };
        } else if (act.type === "teacher_off_days") {
          const days = Array.from(new Set([...(prev.off_days || []), ...(act.days || [])]));
          nextTeacherRules[act.teacher_id] = { ...prev, off_days: days };
        } else if (act.type === "teacher_unavailable_slots") {
          const slots = Array.from(
            new Set([...(prev.unavailable_slots || []), ...(act.slots || [])])
          );
          nextTeacherRules[act.teacher_id] = { ...prev, unavailable_slots: slots };
        }
      } else if (act.type === "blocked_slot") {
        nextBlocked.push({
          id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: act.label || "Blocked Slot",
          day: act.day || "Monday",
          period: Number(act.period) || 1,
          class_ids: Array.isArray(act.class_ids) ? act.class_ids : [],
        });
      }
    }

    onChangeConfig({
      ...config,
      teacher_rules: nextTeacherRules,
      blocked_slots: nextBlocked,
    });
    setPendingNlActions([]);
    setNlText("");
    toast.success("Structured constraint(s) applied!");
  };

  const activeTeacher =
    teachers.find((t) => t.id === selectedTeacherId) || teachers[0] || null;
  const activeTeacherRule = activeTeacher
    ? config?.teacher_rules?.[activeTeacher.id] || {}
    : {};

  const updateActiveTeacherRule = (patch) => {
    if (!activeTeacher) return;
    onChangeConfig({
      ...config,
      teacher_rules: {
        ...(config.teacher_rules || {}),
        [activeTeacher.id]: {
          ...activeTeacherRule,
          ...patch,
        },
      },
    });
  };

  const toggleTeacherSlot = (day, period) => {
    const key = `${day}:${period}`;
    const current = Array.isArray(activeTeacherRule.unavailable_slots)
      ? activeTeacherRule.unavailable_slots
      : [];
    const next = current.includes(key)
      ? current.filter((x) => x !== key)
      : [...current, key];
    updateActiveTeacherRule({ unavailable_slots: next });
  };

  const visibleCurriculum = (config.curriculum || []).filter(
    (r) => selectedClassId === "all" || r.class_id === selectedClassId
  );

  return (
    <div className="space-y-4">
      {/* Wizard Step Stepper + Save Button */}
      <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {WIZARD_STEPS.map((ws) => (
            <button
              key={ws.key}
              type="button"
              onClick={() => setStep(ws.key)}
              className={`px-3 py-1.5 text-[12px] font-semibold border rounded-none transition-colors ${
                step === ws.key
                  ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                  : "border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] hover:border-[#0A52D4]"
              }`}
            >
              {ws.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={savingConfig}
          onClick={onSaveConfig}
          className="px-4 py-1.5 border border-[#0A52D4] bg-[#0A52D4] text-white text-[12px] font-semibold uppercase tracking-wider hover:bg-[#0842B0] disabled:opacity-60 rounded-none"
        >
          {savingConfig ? "Saving..." : "Save Setup"}
        </button>
      </div>

      {/* ── STEP 1: SCHOOL DAY & BELL SCHEDULE ─────────────────────────────── */}
      {step === 1 && (
        <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 lg:p-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
                STEP 1 OF 5
              </span>
              <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                School day, breaks &amp; blocked slots
              </h2>
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Set start and closing times per day (e.g. shorter Friday), minutes per period, fixed breaks, and fixed events.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-[12px] font-semibold">Minutes per period:</label>
              <input
                type="number"
                min="20"
                max="120"
                value={config.period_minutes ?? ""}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    period_minutes: e.target.value === "" ? "" : Number(e.target.value),
                  })
                }
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (!v || v < 20) onChangeConfig({ ...config, period_minutes: 40 });
                }}
                className="h-9 w-20 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-2.5 text-[13px] font-bold rounded-none"
              />
            </div>
          </div>

          {/* Days Table */}
          <div className="overflow-x-auto border border-[#C3C6D7] dark:border-[#434654]">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F4F7FC] dark:bg-[#11131B] border-b border-[#C3C6D7] dark:border-[#434654] text-left text-[11px] uppercase">
                <tr>
                  <th className="p-2.5">Day</th>
                  <th className="p-2.5">Active</th>
                  <th className="p-2.5">Start Time</th>
                  <th className="p-2.5">Closing Time</th>
                  <th className="p-2.5">Periods Fitted</th>
                  <th className="p-2.5">Leftover Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                {(config.days || []).map((d, idx) => {
                  const sched = grid.daySchedules[d.day];
                  return (
                    <tr key={d.day}>
                      <td className="p-2.5 font-semibold">{d.day}</td>
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          checked={d.enabled !== false}
                          onChange={(e) => {
                            const next = [...config.days];
                            next[idx] = { ...d, enabled: e.target.checked };
                            onChangeConfig({ ...config, days: next });
                          }}
                          className="h-4 w-4 accent-[#0A52D4]"
                        />
                      </td>
                      <td className="p-2.5">
                        <input
                          type="time"
                          disabled={d.enabled === false}
                          value={d.start_time || "08:00"}
                          onChange={(e) => {
                            const next = [...config.days];
                            next[idx] = { ...d, start_time: e.target.value };
                            onChangeConfig({ ...config, days: next });
                          }}
                          className="h-8 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2 text-[12px] rounded-none"
                        />
                      </td>
                      <td className="p-2.5">
                        <input
                          type="time"
                          disabled={d.enabled === false}
                          value={d.close_time || "14:30"}
                          onChange={(e) => {
                            const next = [...config.days];
                            next[idx] = { ...d, close_time: e.target.value };
                            onChangeConfig({ ...config, days: next });
                          }}
                          className="h-8 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2 text-[12px] rounded-none"
                        />
                      </td>
                      <td style={FONT_MONO} className="p-2.5 font-semibold text-[#0A52D4]">
                        {d.enabled === false ? "Off" : `${sched?.periods?.length || 0} periods`}
                      </td>
                      <td className="p-2.5 text-[12px]">
                        {d.enabled === false ? (
                          "—"
                        ) : sched?.leftover_minutes >= 10 ? (
                          <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#78350F] font-semibold">
                            {sched.leftover_minutes} mins left over
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-[#DCFCE7] text-[#14532D] font-semibold">
                            {sched?.leftover_minutes || 0} mins (Clean fit)
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Leftover Adjustment Suggestions */}
          {grid.leftoverWarnings.length > 0 && (
            <div className="border border-amber-300 bg-[#FEF3C7]/60 p-3.5 space-y-1 text-[12px] text-[#78350F]">
              <p className="font-bold uppercase text-[11px]">Bell Schedule Fit Suggestions</p>
              {grid.leftoverWarnings.map((w) => (
                <p key={w.day}>• {w.suggestion}</p>
              ))}
            </div>
          )}

          {/* Breaks & Blocked Slots Two-Column */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Fixed Breaks */}
            <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
              <h3 className="text-[14px] font-bold">Fixed Breaks (Short Break, Lunch)</h3>
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] text-[12px]">
                {(config.breaks || []).map((b) => (
                  <li key={b.id} className="py-2 flex items-center justify-between gap-2">
                    <span>
                      <strong>{b.name}</strong> · After Period {b.after_period} ({b.duration_minutes} mins)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeConfig({
                          ...config,
                          breaks: config.breaks.filter((x) => x.id !== b.id),
                        })
                      }
                      className="text-[#BA1A1A] font-semibold hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-3 gap-2 pt-2">
                <input
                  type="text"
                  value={newBreak.name}
                  onChange={(e) => setNewBreak((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Break name"
                  className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                />
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={newBreak.after_period}
                  onChange={(e) =>
                    setNewBreak((s) => ({
                      ...s,
                      after_period: e.target.value === "" ? "" : Number(e.target.value),
                    }))
                  }
                  onBlur={() =>
                    setNewBreak((s) => ({ ...s, after_period: Number(s.after_period) || 1 }))
                  }
                  placeholder="After P#"
                  title="After which period"
                  className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                />
                <div className="flex gap-1">
                  <input
                    type="number"
                    min="5"
                    max="90"
                    value={newBreak.duration_minutes}
                    onChange={(e) =>
                      setNewBreak((s) => ({
                        ...s,
                        duration_minutes: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                    onBlur={() =>
                      setNewBreak((s) => ({
                        ...s,
                        duration_minutes: Number(s.duration_minutes) || 15,
                      }))
                    }
                    placeholder="Mins"
                    className="h-8 w-full border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBreak.name.trim()) return;
                      onChangeConfig({
                        ...config,
                        breaks: [
                          ...(config.breaks || []),
                          { ...newBreak, id: `brk-${Date.now()}` },
                        ],
                      });
                    }}
                    className="px-2.5 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* Blocked Fixed Events */}
            <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
              <h3 className="text-[14px] font-bold">Blocked Events (Assembly, Chapel, Clubs)</h3>
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] text-[12px]">
                {(config.blocked_slots || []).map((blk) => (
                  <li key={blk.id} className="py-2 flex items-center justify-between gap-2">
                    <span>
                      <strong>{blk.label}</strong> · {blk.day} Period {blk.period}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeConfig({
                          ...config,
                          blocked_slots: config.blocked_slots.filter((x) => x.id !== blk.id),
                        })
                      }
                      className="text-[#BA1A1A] font-semibold hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-3 gap-2 pt-2">
                <input
                  type="text"
                  value={newBlock.label}
                  onChange={(e) => setNewBlock((s) => ({ ...s, label: e.target.value }))}
                  placeholder="Event label"
                  className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                />
                <select
                  value={newBlock.day}
                  onChange={(e) => setNewBlock((s) => ({ ...s, day: e.target.value }))}
                  className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                >
                  {WEEKDAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min="1"
                    max={grid.maxPeriods || 10}
                    value={newBlock.period}
                    onChange={(e) =>
                      setNewBlock((s) => ({
                        ...s,
                        period: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                    onBlur={() =>
                      setNewBlock((s) => ({ ...s, period: Number(s.period) || 1 }))
                    }
                    className="h-8 w-full border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBlock.label.trim()) return;
                      onChangeConfig({
                        ...config,
                        blocked_slots: [
                          ...(config.blocked_slots || []),
                          { ...newBlock, id: `blk-${Date.now()}`, class_ids: [] },
                        ],
                      });
                    }}
                    className="px-2.5 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── STEP 2: CLASSES & ROOMS ────────────────────────────────────────── */}
      {step === 2 && (
        <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 lg:p-6 space-y-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
              STEP 2 OF 5
            </span>
            <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
              Classes, streams &amp; shared rooms
            </h2>
            <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
              Define shared laboratories, ICT rooms, fields, and assign homerooms so two classes never double-book a shared lab.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Rooms Directory */}
            <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
              <h3 className="text-[14px] font-bold">
                Rooms &amp; Facilities ({(config.rooms || []).length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newRoom.name}
                  onChange={(e) => setNewRoom((s) => ({ ...s, name: e.target.value }))}
                  placeholder="e.g. Senior Science Lab"
                  className="h-9 border border-[#C3C6D7] px-2.5 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                />
                <select
                  value={newRoom.room_type}
                  onChange={(e) => setNewRoom((s) => ({ ...s, room_type: e.target.value }))}
                  className="h-9 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                >
                  {ROOM_TYPES.filter((r) => r.value).map((rt) => (
                    <option key={rt.value} value={rt.value}>
                      {rt.label}
                    </option>
                  ))}
                  <option value="classroom">Regular Classroom</option>
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="5"
                    max="500"
                    value={newRoom.capacity}
                    onChange={(e) =>
                      setNewRoom((s) => ({
                        ...s,
                        capacity: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                    onBlur={() =>
                      setNewRoom((s) => ({ ...s, capacity: Number(s.capacity) || 35 }))
                    }
                    placeholder="Cap"
                    className="h-9 w-20 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newRoom.name.trim()) return;
                      onChangeConfig({
                        ...config,
                        rooms: [
                          ...(config.rooms || []),
                          {
                            id: `room-${Date.now()}`,
                            name: newRoom.name.trim(),
                            room_type: newRoom.room_type,
                            capacity: newRoom.capacity,
                          },
                        ],
                      });
                      setNewRoom({ name: "", room_type: "science_lab", capacity: 35 });
                    }}
                    className="px-3 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none"
                  >
                    Add
                  </button>
                </div>
              </div>

              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] max-h-72 overflow-y-auto text-[12px]">
                {(config.rooms || []).map((r) => (
                  <li key={r.id} className="py-2 flex items-center justify-between gap-2">
                    <span>
                      <strong>{r.name}</strong> ·{" "}
                      {ROOM_TYPES.find((rt) => rt.value === r.room_type)?.label || "Classroom"} (Cap{" "}
                      {r.capacity || 35})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeConfig({
                          ...config,
                          rooms: config.rooms.filter((x) => x.id !== r.id),
                        })
                      }
                      className="text-[#BA1A1A] font-semibold hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Class Homeroom & Stream */}
            <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
              <h3 className="text-[14px] font-bold">Classes, Streams &amp; Homerooms</h3>
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] max-h-80 overflow-y-auto text-[12px]">
                {classes.map((cls) => {
                  const meta = config?.class_meta?.[cls.id] || {};
                  return (
                    <li key={cls.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold min-w-[90px]">{cls.name}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={meta.stream || ""}
                          onChange={(e) =>
                            onChangeConfig({
                              ...config,
                              class_meta: {
                                ...(config.class_meta || {}),
                                [cls.id]: { ...meta, stream: e.target.value },
                              },
                            })
                          }
                          placeholder="Stream (e.g. Science)"
                          className="h-8 w-36 border border-[#C3C6D7] px-2 text-[11px] rounded-none bg-white dark:bg-[#191B23]"
                        />
                        <select
                          value={meta.homeroom_id || ""}
                          onChange={(e) =>
                            onChangeConfig({
                              ...config,
                              class_meta: {
                                ...(config.class_meta || {}),
                                [cls.id]: { ...meta, homeroom_id: e.target.value },
                              },
                            })
                          }
                          className="h-8 border border-[#C3C6D7] px-2 text-[11px] rounded-none bg-white dark:bg-[#191B23]"
                        >
                          <option value="">No fixed homeroom</option>
                          {(config.rooms || []).map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ── STEP 3: SUBJECTS & CURRICULUM MATRIX ───────────────────────────── */}
      {step === 3 && (
        <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 lg:p-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
                STEP 3 OF 5
              </span>
              <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                Subjects &amp; Curriculum Matrix (Class × Subject)
              </h2>
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Set subject weight (heavy/light), special rooms, weekly periods, double practicals, parallel electives, and combined classes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSyncFromSchoolData}
              className="px-3.5 py-2 border border-[#0A52D4] text-[#0A52D4] text-[12px] font-semibold hover:bg-[#0A52D4] hover:text-white rounded-none"
            >
              Sync from School Subjects
            </button>
          </div>

          {/* Subject Profiles */}
          {uniqueSubjectNames.length > 0 && (
            <details className="border border-[#C3C6D7] dark:border-[#434654] p-3.5">
              <summary className="cursor-pointer text-[13px] font-bold">
                Subject Profiles — Heavy/Light Weight &amp; Special Rooms ({uniqueSubjectNames.length} subjects)
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead className="bg-[#F4F7FC] dark:bg-[#11131B] text-left text-[11px] uppercase">
                    <tr>
                      <th className="p-2">Subject</th>
                      <th className="p-2">Code</th>
                      <th className="p-2">Cognitive Weight</th>
                      <th className="p-2">Special Room Required</th>
                      <th className="p-2">Avoid After Lunch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                    {uniqueSubjectNames.map((sName) => {
                      const k = sName.toLowerCase();
                      const prof = config?.subject_profiles?.[k] || inferSubjectProfile(sName);
                      const updateProf = (patch) =>
                        onChangeConfig({
                          ...config,
                          subject_profiles: {
                            ...(config.subject_profiles || {}),
                            [k]: { ...prof, ...patch },
                          },
                        });
                      return (
                        <tr key={k}>
                          <td className="p-2 font-semibold">{sName}</td>
                          <td className="p-2">
                            <input
                              type="text"
                              maxLength={6}
                              value={prof.code || ""}
                              onChange={(e) => updateProf({ code: e.target.value.toUpperCase() })}
                              className="h-7 w-16 border border-[#C3C6D7] px-1.5 text-[11px] rounded-none bg-white dark:bg-[#191B23]"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={prof.weight || "normal"}
                              onChange={(e) => updateProf({ weight: e.target.value })}
                              className="h-7 border border-[#C3C6D7] px-2 text-[11px] rounded-none bg-white dark:bg-[#191B23]"
                            >
                              <option value="heavy">Heavy (Prefer morning)</option>
                              <option value="normal">Normal</option>
                              <option value="light">Light (Afternoon OK)</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <select
                              value={prof.special_room_type || ""}
                              onChange={(e) => updateProf({ special_room_type: e.target.value })}
                              className="h-7 border border-[#C3C6D7] px-2 text-[11px] rounded-none bg-white dark:bg-[#191B23]"
                            >
                              {ROOM_TYPES.map((rt) => (
                                <option key={rt.value} value={rt.value}>
                                  {rt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="checkbox"
                              checked={Boolean(prof.avoid_after_lunch)}
                              onChange={(e) => updateProf({ avoid_after_lunch: e.target.checked })}
                              className="h-4 w-4 accent-[#0A52D4]"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {/* Filter by Class + Add Custom Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-semibold">Filter by Class:</span>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="h-9 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-3 text-[12px] font-semibold rounded-none"
              >
                <option value="all">All Classes ({(config.curriculum || []).length} rows)</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={newRow.class_id}
                onChange={(e) => setNewRow((s) => ({ ...s, class_id: e.target.value }))}
                className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              >
                <option value="">Class...</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newRow.subject_name}
                onChange={(e) => setNewRow((s) => ({ ...s, subject_name: e.target.value }))}
                placeholder="Subject name..."
                className="h-8 border border-[#C3C6D7] px-2.5 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              />
              <select
                value={newRow.teacher_id}
                onChange={(e) => setNewRow((s) => ({ ...s, teacher_id: e.target.value }))}
                className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              >
                <option value="">Teacher...</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!newRow.class_id || !newRow.subject_name.trim()) {
                    toast.error("Pick a class and enter a subject name.");
                    return;
                  }
                  const sName = newRow.subject_name.trim();
                  const lower = sName.toLowerCase();
                  onChangeConfig({
                    ...config,
                    subject_profiles: {
                      ...(config.subject_profiles || {}),
                      [lower]: config.subject_profiles?.[lower] || inferSubjectProfile(sName),
                    },
                    curriculum: [
                      ...(config.curriculum || []),
                      {
                        id: `cur-manual-${Date.now()}`,
                        class_id: newRow.class_id,
                        subject_id: "",
                        subject_name: sName,
                        teacher_id: newRow.teacher_id,
                        periods_per_week: 3,
                        max_per_day: 2,
                        double_rule: "none",
                        parallel_group_id: "",
                        combined_with_class_id: "",
                      },
                    ],
                  });
                  setNewRow((s) => ({ ...s, subject_name: "" }));
                }}
                className="h-8 px-3 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none"
              >
                + Add Lesson Row
              </button>
            </div>
          </div>

          {/* Curriculum Matrix Table */}
          <div className="overflow-x-auto border border-[#C3C6D7] dark:border-[#434654]">
            <table className="w-full text-[12px]">
              <thead className="bg-[#F4F7FC] dark:bg-[#11131B] border-b border-[#C3C6D7] dark:border-[#434654] text-left text-[11px] uppercase">
                <tr>
                  <th className="p-2.5">Class</th>
                  <th className="p-2.5">Subject</th>
                  <th className="p-2.5">Teacher</th>
                  <th className="p-2.5">Periods/Wk</th>
                  <th className="p-2.5">Max/Day</th>
                  <th className="p-2.5">Double Period</th>
                  <th className="p-2.5">Parallel Group</th>
                  <th className="p-2.5">Combined With</th>
                  <th className="p-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                {visibleCurriculum.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-[#434654] dark:text-[#C3C6D7]">
                      No rows yet. Click <strong>Sync from School Subjects</strong> or add rows above.
                    </td>
                  </tr>
                ) : (
                  visibleCurriculum.map((row) => {
                    const cls = classes.find((c) => c.id === row.class_id);
                    const patchRow = (patch) =>
                      onChangeConfig({
                        ...config,
                        curriculum: config.curriculum.map((x) =>
                          x.id === row.id ? { ...x, ...patch } : x
                        ),
                      });
                    return (
                      <tr key={row.id}>
                        <td className="p-2 font-bold">{cls?.name || row.class_id}</td>
                        <td className="p-2 font-semibold">{row.subject_name}</td>
                        <td className="p-2">
                          <select
                            value={row.teacher_id || ""}
                            onChange={(e) => patchRow({ teacher_id: e.target.value })}
                            className="h-8 border border-[#C3C6D7] px-2 text-[11px] rounded-none bg-white dark:bg-[#191B23] max-w-[170px]"
                          >
                            <option value="">Unassigned</option>
                            {teachers.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.full_name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            max="15"
                            value={row.periods_per_week ?? ""}
                            onChange={(e) =>
                              patchRow({
                                periods_per_week: e.target.value === "" ? "" : Number(e.target.value),
                              })
                            }
                            onBlur={(e) => {
                              if (e.target.value === "") patchRow({ periods_per_week: 0 });
                            }}
                            className="h-8 w-16 border border-[#C3C6D7] px-2 text-[12px] font-semibold rounded-none bg-white dark:bg-[#191B23]"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="1"
                            max="4"
                            value={row.max_per_day ?? ""}
                            onChange={(e) =>
                              patchRow({
                                max_per_day: e.target.value === "" ? "" : Number(e.target.value),
                              })
                            }
                            onBlur={(e) => {
                              if (e.target.value === "" || Number(e.target.value) < 1) {
                                patchRow({ max_per_day: 1 });
                              }
                            }}
                            className="h-8 w-14 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={row.double_rule || "none"}
                            onChange={(e) => patchRow({ double_rule: e.target.value })}
                            className="h-8 border border-[#C3C6D7] px-2 text-[11px] rounded-none bg-white dark:bg-[#191B23]"
                          >
                            <option value="none">Single only</option>
                            <option value="allowed">Double allowed</option>
                            <option value="required">Double required</option>
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.parallel_group_id || ""}
                            onChange={(e) => patchRow({ parallel_group_id: e.target.value.trim() })}
                            placeholder="e.g. OPT-1"
                            title="Same code in a class runs at the exact same time"
                            className="h-8 w-20 border border-[#C3C6D7] px-1.5 text-[11px] rounded-none bg-white dark:bg-[#191B23]"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={row.combined_with_class_id || ""}
                            onChange={(e) => patchRow({ combined_with_class_id: e.target.value })}
                            className="h-8 border border-[#C3C6D7] px-1.5 text-[11px] rounded-none bg-white dark:bg-[#191B23] max-w-[110px]"
                          >
                            <option value="">None</option>
                            {classes
                              .filter((c) => c.id !== row.class_id)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <button
                            type="button"
                            onClick={() =>
                              onChangeConfig({
                                ...config,
                                curriculum: config.curriculum.filter((x) => x.id !== row.id),
                              })
                            }
                            className="text-[#BA1A1A] font-semibold hover:underline"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── STEP 4: TEACHERS, PINNED LESSONS & PLAIN-ENGLISH RULES ─────────── */}
      {step === 4 && (
        <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 lg:p-6 space-y-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
              STEP 4 OF 5
            </span>
            <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
              Teacher availability, pinned lessons &amp; plain-English rules
            </h2>
          </div>

          {/* Plain-English AI / Smart Rule Parser */}
          <div className="border border-[#0A52D4]/40 bg-[#F4F7FC] dark:bg-[#11131B] p-4 space-y-3">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#0A52D4]">
              Plain-English Rule Parser
            </p>
            <form onSubmit={handleParsePlainEnglish} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={nlText}
                onChange={(e) => setNlText(e.target.value)}
                placeholder='e.g. "Mr Okafor cannot teach Monday mornings" or "Mrs Bello max 24 periods per week"'
                className="h-10 flex-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[13px] rounded-none"
              />
              <button
                type="submit"
                disabled={parsingNl || !nlText.trim()}
                className="px-4 py-2 bg-[#0A52D4] text-white text-[12px] font-semibold uppercase tracking-wider hover:bg-[#0842B0] disabled:opacity-50 rounded-none"
              >
                {parsingNl ? "Parsing..." : "Parse Rule"}
              </button>
            </form>

            {pendingNlActions.length > 0 && (
              <div className="border border-[#0A52D4] bg-white dark:bg-[#1D1F27] p-3 space-y-2 text-[12px]">
                <p className="font-bold">Confirm extracted constraint(s):</p>
                <ul className="list-disc list-inside space-y-1">
                  {pendingNlActions.map((a, idx) => (
                    <li key={idx}>{a.summary}</li>
                  ))}
                </ul>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleApplyParsedActions}
                    className="px-3 py-1.5 bg-emerald-700 text-white text-[11px] font-semibold uppercase rounded-none"
                  >
                    Confirm &amp; Apply
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingNlActions([])}
                    className="px-3 py-1.5 border border-[#C3C6D7] text-[11px] font-semibold rounded-none"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Per-Teacher Availability & Limits */}
          {activeTeacher && (
            <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-bold">Configure Teacher:</span>
                  <select
                    value={activeTeacher.id}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    className="h-9 border border-[#C3C6D7] bg-[#F4F7FC] dark:bg-[#11131B] px-3 text-[13px] font-semibold rounded-none"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[12px]">
                  <label className="flex items-center gap-1.5">
                    <span>Max/Day:</span>
                    <input
                      type="number"
                      min="1"
                      max="12"
                      value={activeTeacherRule.max_per_day || ""}
                      placeholder={String(grid.maxPeriods || 8)}
                      onChange={(e) =>
                        updateActiveTeacherRule({
                          max_per_day: e.target.value ? Number(e.target.value) : "",
                        })
                      }
                      className="h-8 w-16 border border-[#C3C6D7] px-2 rounded-none bg-white dark:bg-[#191B23]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>Max/Week:</span>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      value={activeTeacherRule.max_per_week || ""}
                      placeholder="30"
                      onChange={(e) =>
                        updateActiveTeacherRule({
                          max_per_week: e.target.value ? Number(e.target.value) : "",
                        })
                      }
                      className="h-8 w-16 border border-[#C3C6D7] px-2 rounded-none bg-white dark:bg-[#191B23]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>Max Consecutive:</span>
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={activeTeacherRule.max_consecutive || ""}
                      placeholder="3"
                      onChange={(e) =>
                        updateActiveTeacherRule({
                          max_consecutive: e.target.value ? Number(e.target.value) : "",
                        })
                      }
                      className="h-8 w-14 border border-[#C3C6D7] px-2 rounded-none bg-white dark:bg-[#191B23]"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[12px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeTeacherRule.no_first_period)}
                    onChange={(e) =>
                      updateActiveTeacherRule({ no_first_period: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#0A52D4]"
                  />
                  <span>Prefer no 1st period</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeTeacherRule.no_last_period)}
                    onChange={(e) =>
                      updateActiveTeacherRule({ no_last_period: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#0A52D4]"
                  />
                  <span>Prefer no last period</span>
                </label>
              </div>

              {/* Clickable Unavailability Grid */}
              <div>
                <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] mb-2">
                  Click any cell to toggle <strong>Unavailable</strong> (red) or click a day name to toggle an entire <strong>Off-Day</strong>:
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border border-[#C3C6D7] text-[11px] text-center">
                    <thead className="bg-[#F4F7FC] dark:bg-[#11131B]">
                      <tr>
                        <th className="p-2 border-r border-[#C3C6D7] text-left">Day</th>
                        {Array.from({ length: grid.maxPeriods || 8 }, (_, i) => i + 1).map((p) => (
                          <th key={p} className="p-2 border-r border-[#C3C6D7]">
                            P{p}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C3C6D7]">
                      {grid.enabledDays.map((day) => {
                        const isOffDay = (activeTeacherRule.off_days || []).includes(day);
                        const dayLen = grid.daySchedules[day]?.periods?.length || 0;
                        return (
                          <tr key={day}>
                            <td className="p-2 border-r border-[#C3C6D7] text-left font-bold">
                              <button
                                type="button"
                                onClick={() => {
                                  const curr = activeTeacherRule.off_days || [];
                                  const next = isOffDay
                                    ? curr.filter((x) => x !== day)
                                    : [...curr, day];
                                  updateActiveTeacherRule({ off_days: next });
                                }}
                                className={`hover:underline ${isOffDay ? "text-[#BA1A1A]" : ""}`}
                              >
                                {day} {isOffDay ? "(OFF)" : ""}
                              </button>
                            </td>
                            {Array.from({ length: grid.maxPeriods || 8 }, (_, i) => i + 1).map(
                              (p) => {
                                if (p > dayLen) {
                                  return (
                                    <td
                                      key={p}
                                      className="p-2 border-r border-[#C3C6D7] bg-slate-100 text-slate-400"
                                    >
                                      —
                                    </td>
                                  );
                                }
                                const blocked =
                                  isOffDay ||
                                  (activeTeacherRule.unavailable_slots || []).includes(
                                    `${day}:${p}`
                                  );
                                return (
                                  <td
                                    key={p}
                                    onClick={() => !isOffDay && toggleTeacherSlot(day, p)}
                                    className={`p-2 border-r border-[#C3C6D7] cursor-pointer font-semibold select-none ${
                                      blocked
                                        ? "bg-[#FFDAD6] text-[#93000A]"
                                        : "bg-[#DCFCE7]/50 text-[#14532D] hover:bg-[#DBE1FF]"
                                    }`}
                                  >
                                    {blocked ? "Busy" : "Free"}
                                  </td>
                                );
                              }
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Pinned Lessons */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
            <h3 className="text-[14px] font-bold">
              Pinned Lessons (e.g. &ldquo;Games is Friday last period&rdquo;)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={newPin.class_id}
                onChange={(e) => setNewPin((s) => ({ ...s, class_id: e.target.value }))}
                className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              >
                <option value="">Class...</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newPin.subject_name}
                onChange={(e) => setNewPin((s) => ({ ...s, subject_name: e.target.value }))}
                placeholder="Subject (e.g. Games)"
                className="h-8 border border-[#C3C6D7] px-2.5 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              />
              <select
                value={newPin.teacher_id}
                onChange={(e) => setNewPin((s) => ({ ...s, teacher_id: e.target.value }))}
                className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              >
                <option value="">Teacher (optional)</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
              <select
                value={newPin.day}
                onChange={(e) => setNewPin((s) => ({ ...s, day: e.target.value }))}
                className="h-8 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              >
                {grid.enabledDays.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                max={grid.maxPeriods || 10}
                value={newPin.period}
                onChange={(e) =>
                  setNewPin((s) => ({
                    ...s,
                    period: e.target.value === "" ? "" : Number(e.target.value),
                  }))
                }
                onBlur={() => setNewPin((s) => ({ ...s, period: Number(s.period) || 1 }))}
                className="h-8 w-16 border border-[#C3C6D7] px-2 text-[12px] rounded-none bg-white dark:bg-[#191B23]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newPin.class_id || !newPin.subject_name.trim()) return;
                  onChangeConfig({
                    ...config,
                    pinned_lessons: [
                      ...(config.pinned_lessons || []),
                      {
                        ...newPin,
                        id: `pin-${Date.now()}`,
                        subject_name: newPin.subject_name.trim(),
                      },
                    ],
                  });
                  setNewPin((s) => ({ ...s, subject_name: "" }));
                }}
                className="h-8 px-3 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none"
              >
                Pin Lesson
              </button>
            </div>

            {(config.pinned_lessons || []).length > 0 && (
              <ul className="divide-y divide-[#C3C6D7] text-[12px]">
                {config.pinned_lessons.map((p) => {
                  const cls = classes.find((c) => c.id === p.class_id);
                  return (
                    <li key={p.id} className="py-1.5 flex items-center justify-between">
                      <span>
                        <strong>{cls?.name || p.class_id}</strong> — {p.subject_name} pinned to{" "}
                        <strong>
                          {p.day} Period {p.period}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig({
                            ...config,
                            pinned_lessons: config.pinned_lessons.filter((x) => x.id !== p.id),
                          })
                        }
                        className="text-[#BA1A1A] font-semibold hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* ── STEP 5: SOFT RULE WEIGHTS, FEASIBILITY & GENERATE ──────────────── */}
      {step === 5 && (
        <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 lg:p-6 space-y-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
              STEP 5 OF 5
            </span>
            <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
              Pre-Solve Feasibility Check &amp; Optimization Weights
            </h2>
          </div>

          {/* Pre-Solve Feasibility Report */}
          <div
            className={`border p-4 space-y-3 ${
              feasibility.ok
                ? "border-emerald-400 bg-[#DCFCE7]/40"
                : "border-[#BA1A1A] bg-[#FFDAD6]/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold">
                {feasibility.ok
                  ? "Feasibility Check Passed — Ready to Solve"
                  : `Feasibility Check Found ${feasibility.errors.length} Blocker(s)`}
              </h3>
              {feasibility.stats?.totalLessonsNeeded > 0 && (
                <span style={FONT_MONO} className="text-[12px] font-bold">
                  {feasibility.stats.totalLessonsNeeded} weekly lessons ·{" "}
                  {feasibility.stats.utilizationPct}% teacher capacity used
                </span>
              )}
            </div>

            {feasibility.errors.length > 0 && (
              <ul className="space-y-1.5 text-[12px] text-[#93000A] font-medium">
                {feasibility.errors.map((err, i) => (
                  <li key={i}>✕ {err}</li>
                ))}
              </ul>
            )}

            {feasibility.warnings.length > 0 && (
              <ul className="space-y-1 text-[12px] text-[#78350F]">
                {feasibility.warnings.map((w, i) => (
                  <li key={i}>⚠ {w}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Soft Weights Sliders */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
            <h3 className="text-[14px] font-bold">Soft Rule Optimization Weights (0–10)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {SOFT_RULE_LABELS.map((item) => {
                const val =
                  config?.soft_weights?.[item.key] ?? DEFAULT_SOFT_WEIGHTS[item.key] ?? 5;
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span>{item.label}</span>
                      <span style={FONT_MONO} className="font-bold text-[#0A52D4]">
                        {val}/10
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      value={val}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          soft_weights: {
                            ...DEFAULT_SOFT_WEIGHTS,
                            ...(config.soft_weights || {}),
                            [item.key]: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#0A52D4]"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Generate 3 Options CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#C3C6D7] pt-4">
            <div className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
              {generating && genProgress
                ? `${genProgress.message} (${genProgress.percent}%)`
                : "Generates 3 distinct optimized options (Balanced, Morning-Core, Compact Teacher Schedule) for comparison."}
            </div>
            <button
              type="button"
              disabled={!feasibility.ok || generating}
              onClick={onGenerateOptions}
              className="px-6 py-3 bg-[#0A52D4] text-white text-[13px] font-bold uppercase tracking-wider hover:bg-[#0842B0] disabled:opacity-50 rounded-none"
            >
              {generating ? "Generating Timetables..." : "Generate 3 Timetable Options →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
