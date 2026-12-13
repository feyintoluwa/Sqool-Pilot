// Constraint-Satisfaction & Simulated Annealing Timetable Engine for Sqool Pilot
// Implements:
// 1. Day x Period slot calculator with break insertion & leftover-minute diagnostics
// 2. Pre-solve Feasibility Checker (class slots, teacher load/availability, rooms, doubles, overall capacity)
// 3. Hard-constraint CSP solver (MRV + Tabu eviction repair) + Weighted Soft-Rule Simulated Annealing
// 4. Live drag-and-drop conflict detector, Quality Score analyzer, and Teacher Substitution recommender

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export const ROOM_TYPES = [
  { value: "", label: "Regular Classroom" },
  { value: "science_lab", label: "Science Laboratory" },
  { value: "computer_room", label: "ICT / Computer Room" },
  { value: "field", label: "Sports Field / Court" },
  { value: "art_studio", label: "Art / Music Studio" },
  { value: "library", label: "Library" },
  { value: "hall", label: "Multipurpose Hall" },
];

export const DEFAULT_SOFT_WEIGHTS = {
  spread_across_days: 8,
  heavy_in_morning: 7,
  minimize_teacher_gaps: 6,
  balance_daily_load: 6,
  respect_preferences: 7,
  rotate_friday_last: 5,
};

export function parseTimeToMinutes(hhmm = "08:00") {
  const [h, m] = String(hhmm).split(":").map((n) => Number(n) || 0);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes) {
  const clamped = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function inferSubjectProfile(subjectName = "") {
  const lower = String(subjectName).trim().toLowerCase();
  const code = String(subjectName)
    .trim()
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w.slice(0, 3).toUpperCase()))
    .join("")
    .slice(0, 5) || "SUB";

  const isHeavy =
    /math|further|english|physics|chemistry|biology|accounting|literature|economics/.test(lower);
  const isLight =
    /physical\s*ed|\bp\.?e\.?\b|games|sport|music|fine\s*art|creative|club|handwriting/.test(lower);

  let special_room_type = "";
  if (/physics|chemistry|biology|basic\s*science\s*prac/.test(lower)) {
    special_room_type = "";
  }
  if (/computer|ict|data\s*processing/.test(lower)) {
    special_room_type = "";
  }

  return {
    code,
    weight: isHeavy ? "heavy" : isLight ? "light" : "normal",
    special_room_type,
    avoid_after_lunch: isLight && /physical|\bp\.?e\.?\b|games|sport/.test(lower),
  };
}

export function buildDefaultTimetableConfig(classes = [], subjects = []) {
  const subject_profiles = {};
  const curriculum = [];

  for (const sub of subjects || []) {
    const key = String(sub.name || "").trim().toLowerCase();
    if (key && !subject_profiles[key]) {
      subject_profiles[key] = inferSubjectProfile(sub.name);
    }
    if (sub.class_id && sub.name) {
      const prof = subject_profiles[key] || inferSubjectProfile(sub.name);
      const defaultPeriods = prof.weight === "heavy" ? 4 : prof.weight === "light" ? 2 : 3;
      curriculum.push({
        id: `cur-${sub.id}`,
        class_id: sub.class_id,
        subject_id: sub.id,
        subject_name: sub.name,
        teacher_id: sub.teacher_id || "",
        periods_per_week: defaultPeriods,
        max_per_day: 2,
        double_rule: "none",
        parallel_group_id:
          sub.category === "department" ? `dept-${sub.class_id}-${sub.name.slice(0, 3)}` : "",
        combined_with_class_id: "",
      });
    }
  }

  return {
    days: [
      { day: "Monday", enabled: true, start_time: "08:00", close_time: "14:30" },
      { day: "Tuesday", enabled: true, start_time: "08:00", close_time: "14:30" },
      { day: "Wednesday", enabled: true, start_time: "08:00", close_time: "14:30" },
      { day: "Thursday", enabled: true, start_time: "08:00", close_time: "14:30" },
      { day: "Friday", enabled: true, start_time: "08:00", close_time: "13:15" },
    ],
    period_minutes: 40,
    breaks: [
      { id: "brk-short", name: "Short Break", after_period: 3, duration_minutes: 15 },
      { id: "brk-lunch", name: "Lunch Break", after_period: 6, duration_minutes: 30 },
    ],
    blocked_slots: [
      { id: "blk-assembly", label: "Morning Assembly", day: "Monday", period: 1, class_ids: [] },
    ],
    rooms: (classes || []).map((c) => ({
      id: `room-${c.id}`,
      name: `${c.name} Classroom`,
      room_type: "classroom",
      capacity: c.capacity || 35,
    })),
    class_meta: Object.fromEntries(
      (classes || []).map((c) => [
        c.id,
        { homeroom_id: `room-${c.id}`, stream: c.uses_departments ? "Departmental" : "" },
      ])
    ),
    subject_profiles,
    curriculum,
    teacher_rules: {},
    pinned_lessons: [],
    soft_weights: { ...DEFAULT_SOFT_WEIGHTS },
  };
}

/**
 * Generates the exact Day x Period slot grid, break positions, and leftover-minute warnings.
 */
export function computeDaySlotGrid(config) {
  const periodMinutes = Math.max(15, Number(config?.period_minutes) || 40);
  const breaks = Array.isArray(config?.breaks) ? config.breaks : [];
  const days = Array.isArray(config?.days) ? config.days : [];
  const enabledDays = days.filter((d) => d.enabled !== false);

  const daySchedules = {};
  const warnings = [];
  let maxPeriods = 0;

  for (const d of enabledDays) {
    const startMin = parseTimeToMinutes(d.start_time || "08:00");
    const closeMin = parseTimeToMinutes(d.close_time || "14:30");
    const totalDayMinutes = Math.max(0, closeMin - startMin);

    let cursor = startMin;
    let periodNum = 0;
    const periods = [];
    const timeline = [];
    let passedLunch = false;
    let breaksUsedMinutes = 0;

    while (cursor + periodMinutes <= closeMin && periodNum < 16) {
      periodNum += 1;
      const pStart = cursor;
      const pEnd = cursor + periodMinutes;
      periods.push({
        period: periodNum,
        start_time: minutesToTime(pStart),
        end_time: minutesToTime(pEnd),
        is_morning: periodNum <= 4,
        is_after_lunch: passedLunch,
      });
      timeline.push({
        type: "period",
        period: periodNum,
        label: `Period ${periodNum}`,
        start_time: minutesToTime(pStart),
        end_time: minutesToTime(pEnd),
      });
      cursor = pEnd;

      // Check if a break falls after this period and still fits before closing
      const matchingBreaks = breaks.filter((b) => Number(b.after_period) === periodNum);
      for (const brk of matchingBreaks) {
        const dur = Math.max(0, Number(brk.duration_minutes) || 0);
        if (dur > 0 && cursor + dur <= closeMin) {
          timeline.push({
            type: "break",
            name: brk.name || "Break",
            after_period: periodNum,
            duration_minutes: dur,
            start_time: minutesToTime(cursor),
            end_time: minutesToTime(cursor + dur),
          });
          cursor += dur;
          breaksUsedMinutes += dur;
          if (/lunch|long/i.test(brk.name || "") || dur >= 25) {
            passedLunch = true;
          }
        }
      }
    }

    const leftoverMinutes = Math.max(0, closeMin - cursor);
    if (periods.length > maxPeriods) maxPeriods = periods.length;

    let suggestion = "";
    if (leftoverMinutes >= 10) {
      const neededForExtra = periodMinutes - leftoverMinutes;
      suggestion = `${d.day} (${d.start_time}–${d.close_time} = ${totalDayMinutes} mins, minus ${breaksUsedMinutes} mins breaks) fits ${periods.length} periods of ${periodMinutes} mins with ${leftoverMinutes} mins left over. Consider closing at ${minutesToTime(
        cursor
      )} or extending closing by ${neededForExtra} mins for 1 more period.`;
      warnings.push({ day: d.day, leftoverMinutes, suggestion });
    }

    daySchedules[d.day] = {
      day: d.day,
      start_time: d.start_time,
      close_time: d.close_time,
      total_minutes: totalDayMinutes,
      breaks_minutes: breaksUsedMinutes,
      leftover_minutes: leftoverMinutes,
      periods,
      timeline,
    };
  }

  // Build consecutive period pairs that do NOT cross a break (for double periods)
  const breakAfterSet = new Set(breaks.map((b) => Number(b.after_period)));
  const validDoubleStartsByDay = {};
  for (const d of enabledDays) {
    const pCount = daySchedules[d.day]?.periods?.length || 0;
    const starts = [];
    for (let p = 1; p < pCount; p++) {
      if (!breakAfterSet.has(p)) {
        starts.push(p); // (p, p + 1) are consecutive without a break between them
      }
    }
    validDoubleStartsByDay[d.day] = starts;
  }

  return {
    enabledDays: enabledDays.map((d) => d.day),
    maxPeriods,
    daySchedules,
    validDoubleStartsByDay,
    breakAfterPeriods: Array.from(breakAfterSet),
    leftoverWarnings: warnings,
  };
}

export function isSlotBlockedForClass(config, day, period, classId) {
  const blocked = Array.isArray(config?.blocked_slots) ? config.blocked_slots : [];
  return blocked.find((b) => {
    if (b.day !== day || Number(b.period) !== Number(period)) return false;
    if (!Array.isArray(b.class_ids) || b.class_ids.length === 0) return true;
    return classId ? b.class_ids.includes(classId) : true;
  });
}

export function isTeacherUnavailableAt(config, teacherId, day, period) {
  if (!teacherId) return false;
  const rule = config?.teacher_rules?.[teacherId];
  if (!rule) return false;
  if (Array.isArray(rule.off_days) && rule.off_days.includes(day)) return true;
  if (Array.isArray(rule.unavailable_slots) && rule.unavailable_slots.includes(`${day}:${period}`)) {
    return true;
  }
  return false;
}

/**
 * Pre-Solve Feasibility Report (Section 2 of Design Guide)
 */
export function checkTimetableFeasibility(config, classes = [], teachers = []) {
  const grid = computeDaySlotGrid(config);
  const errors = [];
  const warnings = [];

  const classById = Object.fromEntries((classes || []).map((c) => [c.id, c]));
  const teacherById = Object.fromEntries((teachers || []).map((t) => [t.id, t]));
  const curriculum = (config?.curriculum || []).filter(
    (row) => Number(row.periods_per_week) > 0 && classById[row.class_id]
  );

  if (grid.enabledDays.length === 0 || grid.maxPeriods === 0) {
    errors.push("School day configuration produces 0 teaching periods. Check start/close times.");
    return { ok: false, errors, warnings, stats: {}, grid };
  }

  if (curriculum.length === 0) {
    errors.push(
      "Curriculum matrix is empty. Assign subjects and weekly periods to at least one class in the Setup Wizard."
    );
    return { ok: false, errors, warnings, stats: {}, grid };
  }

  // Total raw weekly slots across enabled days
  let totalWeekSlots = 0;
  for (const day of grid.enabledDays) {
    totalWeekSlots += grid.daySchedules[day]?.periods?.length || 0;
  }

  // 1. Check per-class slot capacity vs required periods
  const rowsByClass = {};
  for (const row of curriculum) {
    if (!rowsByClass[row.class_id]) rowsByClass[row.class_id] = [];
    rowsByClass[row.class_id].push(row);
  }

  for (const [classId, rows] of Object.entries(rowsByClass)) {
    const cls = classById[classId];
    let availableSlots = 0;
    for (const day of grid.enabledDays) {
      const pLen = grid.daySchedules[day]?.periods?.length || 0;
      for (let p = 1; p <= pLen; p++) {
        if (!isSlotBlockedForClass(config, day, p, classId)) availableSlots++;
      }
    }

    // Parallel electives sharing a parallel_group_id run simultaneously, so count the max periods in each parallel group
    let regularPeriods = 0;
    const parallelGroupMax = {};
    for (const r of rows) {
      const ppw = Number(r.periods_per_week) || 0;
      if (r.parallel_group_id) {
        parallelGroupMax[r.parallel_group_id] = Math.max(
          parallelGroupMax[r.parallel_group_id] || 0,
          ppw
        );
      } else {
        regularPeriods += ppw;
      }

      if (!r.teacher_id) {
        warnings.push(
          `${cls?.name || "Class"} — ${r.subject_name} has no assigned teacher (it will be scheduled without teacher conflict checks).`
        );
      }

      if (r.double_rule === "required" && ppw < 2) {
        errors.push(
          `${cls?.name || "Class"} — ${r.subject_name} requires a double period, so weekly periods must be at least 2 (currently ${ppw}).`
        );
      }
    }

    const parallelPeriods = Object.values(parallelGroupMax).reduce((a, b) => a + b, 0);
    const neededSlots = regularPeriods + parallelPeriods;

    if (neededSlots > availableSlots) {
      errors.push(
        `${cls?.name || classId} needs ${neededSlots} periods per week, but only has ${availableSlots} unblocked slots.`
      );
    } else if (neededSlots === availableSlots) {
      warnings.push(
        `${cls?.name || classId} fills 100% of its ${availableSlots} weekly slots (0 free study periods).`
      );
    }
  }

  // 2. Check per-teacher assigned load vs weekly max and available slots
  const teacherDemand = {};
  const seenCombinedKeys = new Set();

  for (const row of curriculum) {
    if (!row.teacher_id) continue;
    // If two classes are combined with the same teacher & subject, count teacher time once
    if (row.combined_with_class_id) {
      const pair = [row.class_id, row.combined_with_class_id].sort().join(":");
      const combKey = `${pair}:${row.subject_name}:${row.teacher_id}`;
      if (seenCombinedKeys.has(combKey)) continue;
      seenCombinedKeys.add(combKey);
    }
    teacherDemand[row.teacher_id] =
      (teacherDemand[row.teacher_id] || 0) + (Number(row.periods_per_week) || 0);
  }

  let totalLessonsNeeded = 0;
  for (const d of Object.values(teacherDemand)) totalLessonsNeeded += d;
  let totalTeacherCapacity = 0;

  for (const [teacherId, assigned] of Object.entries(teacherDemand)) {
    const t = teacherById[teacherId];
    const tName = t?.full_name || "Assigned Teacher";
    const rule = config?.teacher_rules?.[teacherId] || {};
    const maxPerWeek = Number(rule.max_per_week) || totalWeekSlots;
    const maxPerDay = Number(rule.max_per_day) || grid.maxPeriods;

    // Count actual available slots after off_days, unavailable_slots, and whole-school blocked slots
    let availableForTeacher = 0;
    for (const day of grid.enabledDays) {
      if (Array.isArray(rule.off_days) && rule.off_days.includes(day)) continue;
      const pLen = grid.daySchedules[day]?.periods?.length || 0;
      let dayOpen = 0;
      for (let p = 1; p <= pLen; p++) {
        if (isSlotBlockedForClass(config, day, p, null)) continue;
        if (isTeacherUnavailableAt(config, teacherId, day, p)) continue;
        dayOpen++;
      }
      availableForTeacher += Math.min(dayOpen, maxPerDay);
    }

    const effectiveCap = Math.min(maxPerWeek, availableForTeacher);
    totalTeacherCapacity += effectiveCap;

    if (assigned > maxPerWeek) {
      errors.push(
        `${tName} is assigned ${assigned} periods per week, but their configured maximum is ${maxPerWeek}.`
      );
    } else if (assigned > availableForTeacher) {
      errors.push(
        `${tName} is assigned ${assigned} periods, but based on their availability and daily cap (${maxPerDay}/day) they can fit at most ${availableForTeacher} periods.`
      );
    } else if (effectiveCap - assigned <= 1 && effectiveCap > 0) {
      warnings.push(
        `${tName} is at ${assigned}/${effectiveCap} capacity (${effectiveCap - assigned} free slot slack).`
      );
    }
  }

  // 3. Check special room capacity
  const rooms = Array.isArray(config?.rooms) ? config.rooms : [];
  const roomCountByType = {};
  for (const r of rooms) {
    if (r.room_type) {
      roomCountByType[r.room_type] = (roomCountByType[r.room_type] || 0) + 1;
    }
  }

  const specialRoomDemand = {};
  for (const row of curriculum) {
    const key = String(row.subject_name || "").trim().toLowerCase();
    const prof = config?.subject_profiles?.[key];
    if (prof?.special_room_type) {
      specialRoomDemand[prof.special_room_type] =
        (specialRoomDemand[prof.special_room_type] || 0) + (Number(row.periods_per_week) || 0);
    }
  }

  for (const [roomType, needed] of Object.entries(specialRoomDemand)) {
    const count = roomCountByType[roomType] || 0;
    const label = ROOM_TYPES.find((rt) => rt.value === roomType)?.label || roomType;
    if (count === 0) {
      errors.push(
        `Subjects requiring "${label}" need ${needed} weekly periods, but 0 rooms of type "${label}" exist in Step 2 (Rooms).`
      );
    } else {
      const cap = count * totalWeekSlots;
      if (needed > cap) {
        errors.push(
          `"${label}" is needed for ${needed} periods per week, but ${count} room(s) only provide at most ${cap} weekly slots.`
        );
      }
    }
  }

  // 4. Check double period slot availability
  const anyDoubleRequired = curriculum.some((r) => r.double_rule === "required");
  if (anyDoubleRequired) {
    const totalDoublePairs = Object.values(grid.validDoubleStartsByDay).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    if (totalDoublePairs === 0) {
      errors.push(
        "At least one subject requires a double period, but breaks split every period so no 2 consecutive periods exist."
      );
    }
  }

  // 5. Overall teacher capacity utilization check
  const utilizationPct =
    totalTeacherCapacity > 0
      ? Math.round((totalLessonsNeeded / totalTeacherCapacity) * 100)
      : 0;
  if (totalTeacherCapacity > 0 && utilizationPct >= 92 && errors.length === 0) {
    warnings.push(
      `Overall teacher capacity is very tight (${totalLessonsNeeded} lessons across ${totalTeacherCapacity} available teacher slots — ${utilizationPct}% utilization). Consider raising weekly limits or adding teaching staff if the solver struggles.`
    );
  }

  for (const lw of grid.leftoverWarnings) {
    warnings.push(lw.suggestion);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      totalWeekSlots,
      totalClassesScheduled: Object.keys(rowsByClass).length,
      totalTeachersScheduled: Object.keys(teacherDemand).length,
      totalLessonsNeeded,
      totalTeacherCapacity,
      utilizationPct,
    },
    grid,
  };
}

/**
 * Live hard-conflict detector for interactive drag-and-drop grid editing.
 * Returns { [lessonId]: string[] }
 */
export function detectLessonConflicts(lessons = [], config) {
  const conflicts = {};
  const addConflict = (id, msg) => {
    if (!conflicts[id]) conflicts[id] = [];
    if (!conflicts[id].includes(msg)) conflicts[id].push(msg);
  };

  const bySlot = {};
  for (const l of lessons) {
    const slotKey = `${l.day}:${l.period}`;
    if (!bySlot[slotKey]) bySlot[slotKey] = [];
    bySlot[slotKey].push(l);

    const blocked = isSlotBlockedForClass(config, l.day, l.period, l.class_id);
    if (blocked) {
      addConflict(l.id, `Falls on blocked slot: ${blocked.label}`);
    }
    if (l.teacher_id && isTeacherUnavailableAt(config, l.teacher_id, l.day, l.period)) {
      addConflict(l.id, `${l.teacher_name || "Teacher"} is marked unavailable at ${l.day} P${l.period}`);
    }
  }

  for (const slotLessons of Object.values(bySlot)) {
    for (let i = 0; i < slotLessons.length; i++) {
      for (let j = i + 1; j < slotLessons.length; j++) {
        const a = slotLessons[i];
        const b = slotLessons[j];

        // Class collision (allowed only if both share a non-empty parallel_group_id)
        if (a.class_id && a.class_id === b.class_id) {
          const sameParallel =
            a.parallel_group_id &&
            b.parallel_group_id &&
            a.parallel_group_id === b.parallel_group_id;
          if (!sameParallel) {
            addConflict(a.id, `Class ${a.class_name} double-booked with ${b.subject_name}`);
            addConflict(b.id, `Class ${b.class_name} double-booked with ${a.subject_name}`);
          }
        }

        // Teacher collision (allowed only if explicitly combined classes)
        if (a.teacher_id && a.teacher_id === b.teacher_id) {
          const isCombined =
            (a.combined_with_class_id && a.combined_with_class_id === b.class_id) ||
            (b.combined_with_class_id && b.combined_with_class_id === a.class_id);
          if (!isCombined) {
            addConflict(
              a.id,
              `${a.teacher_name || "Teacher"} also assigned to ${b.class_name} (${b.subject_name})`
            );
            addConflict(
              b.id,
              `${b.teacher_name || "Teacher"} also assigned to ${a.class_name} (${a.subject_name})`
            );
          }
        }

        // Room collision (allowed if combined class)
        if (a.room_id && a.room_id === b.room_id) {
          const isCombined =
            (a.combined_with_class_id && a.combined_with_class_id === b.class_id) ||
            (b.combined_with_class_id && b.combined_with_class_id === a.class_id);
          if (!isCombined) {
            addConflict(a.id, `Room ${a.room_name || a.room_id} double-booked with ${b.class_name}`);
            addConflict(b.id, `Room ${b.room_name || b.room_id} double-booked with ${a.class_name}`);
          }
        }
      }
    }
  }

  return conflicts;
}

/**
 * Evaluates Soft Rules and returns a 0-100 Quality Score + human-readable report.
 */
export function evaluateTimetableQuality(lessons = [], config, gridInput = null) {
  const grid = gridInput || computeDaySlotGrid(config);
  const weights = { ...DEFAULT_SOFT_WEIGHTS, ...(config?.soft_weights || {}) };
  const conflicts = detectLessonConflicts(lessons, config);
  const hardConflictCount = Object.keys(conflicts).length;

  if (lessons.length === 0) {
    return {
      quality_score: 0,
      penalty: 0,
      report: {
        total_lessons: 0,
        hard_conflicts: 0,
        teacher_gaps: 0,
        morning_heavy_pct: 100,
        preference_satisfaction_pct: 100,
        daily_balance_score: 100,
      },
    };
  }

  let penalty = hardConflictCount * 500;

  // 1. Heavy subjects in morning & avoid light/PE right after lunch
  let heavyTotal = 0;
  let heavyMorning = 0;
  for (const l of lessons) {
    const prof =
      config?.subject_profiles?.[String(l.subject_name || "").toLowerCase()] ||
      inferSubjectProfile(l.subject_name);
    const pMeta = grid.daySchedules[l.day]?.periods?.find((p) => p.period === l.period);
    const isMorning = pMeta ? pMeta.is_morning : l.period <= 4;
    const isAfterLunch = pMeta ? pMeta.is_after_lunch : false;

    if (prof.weight === "heavy") {
      heavyTotal++;
      if (isMorning) heavyMorning++;
      else penalty += weights.heavy_in_morning * 1.5;
    }
    if (prof.avoid_after_lunch && isAfterLunch) {
      penalty += weights.heavy_in_morning * 1.8;
    }
  }

  // 2. Spread subject across different days for each class
  const classSubjDayCounts = {};
  const fridayLastSubjs = {};
  for (const l of lessons) {
    const k = `${l.class_id}:${l.subject_name}:${l.day}`;
    classSubjDayCounts[k] = (classSubjDayCounts[k] || 0) + 1;

    const fridayLen = grid.daySchedules["Friday"]?.periods?.length || 0;
    if (l.day === "Friday" && l.period === fridayLen) {
      const fk = `${l.class_id}:${l.subject_name}`;
      fridayLastSubjs[fk] = (fridayLastSubjs[fk] || 0) + 1;
      if (profIsHeavy(config, l.subject_name)) {
        penalty += weights.rotate_friday_last * 1.2;
      }
    }
  }
  for (const [k, count] of Object.entries(classSubjDayCounts)) {
    // Allow 2 on same day if double, penalize >1 for non-double or >2 always
    if (count > 2) penalty += (count - 2) * weights.spread_across_days * 3;
    else if (count === 2) {
      const [classId, subjName, day] = k.split(":");
      const matching = lessons.filter(
        (x) => x.class_id === classId && x.subject_name === subjName && x.day === day
      );
      const isConsecutive =
        matching.length === 2 && Math.abs(matching[0].period - matching[1].period) === 1;
      if (!isConsecutive) penalty += weights.spread_across_days * 1.5;
    }
  }

  // 3. Teacher gaps, daily load balance & preference satisfaction
  const teacherDayPeriods = {};
  let prefChecks = 0;
  let prefSatisfied = 0;

  for (const l of lessons) {
    if (!l.teacher_id) continue;
    const tk = `${l.teacher_id}:${l.day}`;
    if (!teacherDayPeriods[tk]) teacherDayPeriods[tk] = [];
    if (!teacherDayPeriods[tk].includes(l.period)) {
      teacherDayPeriods[tk].push(l.period);
    }

    const rule = config?.teacher_rules?.[l.teacher_id];
    if (rule?.no_first_period) {
      prefChecks++;
      if (l.period !== 1) prefSatisfied++;
      else penalty += weights.respect_preferences * 2;
    }
    if (rule?.no_last_period) {
      prefChecks++;
      const dayLen = grid.daySchedules[l.day]?.periods?.length || grid.maxPeriods;
      if (l.period !== dayLen) prefSatisfied++;
      else penalty += weights.respect_preferences * 2;
    }
  }

  let totalTeacherGaps = 0;
  const teacherDailyCounts = {};
  for (const [tk, periods] of Object.entries(teacherDayPeriods)) {
    periods.sort((a, b) => a - b);
    const [teacherId] = tk.split(":");
    if (!teacherDailyCounts[teacherId]) teacherDailyCounts[teacherId] = [];
    teacherDailyCounts[teacherId].push(periods.length);

    if (periods.length >= 2) {
      const span = periods[periods.length - 1] - periods[0] + 1;
      const gaps = Math.max(0, span - periods.length);
      totalTeacherGaps += gaps;
      penalty += gaps * weights.minimize_teacher_gaps * 1.2;
    }

    // Check max consecutive
    const maxConsec = Number(config?.teacher_rules?.[teacherId]?.max_consecutive) || 0;
    if (maxConsec > 0) {
      let streak = 1;
      for (let i = 1; i < periods.length; i++) {
        if (periods[i] === periods[i - 1] + 1) {
          streak++;
          if (streak > maxConsec) penalty += weights.respect_preferences * 2.5;
        } else {
          streak = 1;
        }
      }
    }
  }

  let balancePenaltySum = 0;
  for (const counts of Object.values(teacherDailyCounts)) {
    if (counts.length <= 1) continue;
    const maxC = Math.max(...counts);
    const minC = Math.min(...counts);
    if (maxC - minC > 2) {
      balancePenaltySum += maxC - minC - 2;
      penalty += (maxC - minC - 2) * weights.balance_daily_load * 1.3;
    }
  }

  const maxReasonablePenalty = Math.max(40, lessons.length * 4);
  const rawScore = Math.max(0, Math.min(100, Math.round(100 - (penalty / maxReasonablePenalty) * 35)));
  const quality_score = hardConflictCount > 0 ? Math.min(45, rawScore) : rawScore;

  return {
    quality_score,
    penalty,
    report: {
      total_lessons: lessons.length,
      hard_conflicts: hardConflictCount,
      teacher_gaps: totalTeacherGaps,
      morning_heavy_pct:
        heavyTotal > 0 ? Math.round((heavyMorning / heavyTotal) * 100) : 100,
      preference_satisfaction_pct:
        prefChecks > 0 ? Math.round((prefSatisfied / prefChecks) * 100) : 100,
      daily_balance_score: Math.max(
        50,
        100 - balancePenaltySum * 6
      ),
    },
  };
}

function profIsHeavy(config, subjectName) {
  const p =
    config?.subject_profiles?.[String(subjectName || "").toLowerCase()] ||
    inferSubjectProfile(subjectName);
  return p.weight === "heavy";
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRoomForLesson(config, row, occupiedRoomsAtSlot) {
  const rooms = Array.isArray(config?.rooms) ? config.rooms : [];
  const key = String(row.subject_name || "").trim().toLowerCase();
  const prof = config?.subject_profiles?.[key];
  if (prof?.special_room_type) {
    const candidates = rooms.filter((r) => r.room_type === prof.special_room_type);
    const free = candidates.find((r) => !occupiedRoomsAtSlot.has(r.id));
    return free || null; // null signals special room unavailable in this slot!
  }
  const homeroomId = config?.class_meta?.[row.class_id]?.homeroom_id;
  if (homeroomId) {
    const hr = rooms.find((r) => r.id === homeroomId);
    if (hr && !occupiedRoomsAtSlot.has(hr.id)) return hr;
  }
  return { id: "", name: "" };
}

/**
 * Solves one timetable option using MRV + Conflict-Directed Eviction Repair + Simulated Annealing.
 */
function solveSingleInstance({
  config,
  classes,
  teachers,
  grid,
  lockedLessons = [],
  baselineLessons = [],
  seed = 101,
  weightOverrides = {},
}) {
  const rng = mulberry32(seed);
  const effectiveConfig = {
    ...config,
    soft_weights: {
      ...DEFAULT_SOFT_WEIGHTS,
      ...(config?.soft_weights || {}),
      ...weightOverrides,
    },
  };

  const classById = Object.fromEntries((classes || []).map((c) => [c.id, c]));
  const teacherById = Object.fromEntries((teachers || []).map((t) => [t.id, t]));
  const roomById = Object.fromEntries((config?.rooms || []).map((r) => [r.id, r]));

  const placed = [];

  // 1. Place locked lessons & explicit pinned lessons first
  const lockedCountMap = {}; // `${class_id}:${subject_name}` -> count placed
  const incPlaced = (cid, sname, delta = 1) => {
    const k = `${cid}:${sname}`;
    lockedCountMap[k] = (lockedCountMap[k] || 0) + delta;
  };

  for (const l of lockedLessons || []) {
    if (!l.locked) continue;
    placed.push({ ...l, locked: true });
    incPlaced(l.class_id, l.subject_name, 1);
  }

  for (const pin of config?.pinned_lessons || []) {
    if (!pin.class_id || !pin.subject_name || !pin.day || !pin.period) continue;
    const alreadyThere = placed.some(
      (p) =>
        p.class_id === pin.class_id &&
        p.day === pin.day &&
        Number(p.period) === Number(pin.period)
    );
    if (alreadyThere) continue;
    const cls = classById[pin.class_id];
    const t = teacherById[pin.teacher_id];
    const rm = roomById[pin.room_id];
    placed.push({
      id: `les-pin-${pin.id || Math.random().toString(36).slice(2, 8)}`,
      class_id: pin.class_id,
      class_name: cls?.name || pin.class_id,
      subject_id: "",
      subject_name: pin.subject_name,
      teacher_id: pin.teacher_id || "",
      teacher_name: t?.full_name || "",
      room_id: pin.room_id || "",
      room_name: rm?.name || "",
      day: pin.day,
      period: Number(pin.period),
      is_double: false,
      locked: true,
      parallel_group_id: "",
      combined_with_class_id: "",
    });
    incPlaced(pin.class_id, pin.subject_name, 1);
  }

  // 2. Build atomic scheduling units from curriculum
  //    - Combined classes share a single unit containing 2 items
  //    - Parallel electives share a single unit containing all items in that parallel group
  //    - Double periods have span = 2 consecutive periods
  const rawRows = (config?.curriculum || []).filter(
    (r) => Number(r.periods_per_week) > 0 && classById[r.class_id]
  );

  const units = [];
  const handledRowIds = new Set();

  // Group parallel electives first
  const parallelMap = {};
  for (const r of rawRows) {
    if (r.parallel_group_id) {
      const pk = `${r.class_id}:${r.parallel_group_id}`;
      if (!parallelMap[pk]) parallelMap[pk] = [];
      parallelMap[pk].push(r);
      handledRowIds.add(r.id);
    }
  }
  for (const [pk, groupRows] of Object.entries(parallelMap)) {
    const maxPpw = Math.max(...groupRows.map((r) => Number(r.periods_per_week) || 0));
    for (let k = 0; k < maxPpw; k++) {
      const activeRows = groupRows.filter((r) => {
        const already = lockedCountMap[`${r.class_id}:${r.subject_name}`] || 0;
        return k < (Number(r.periods_per_week) || 0) - already;
      });
      if (activeRows.length === 0) continue;
      units.push({
        uid: `unit-par-${pk}-${k}`,
        span: 1,
        rows: activeRows,
      });
    }
  }

  // Group combined classes & standard single/double lessons
  const combinedHandledPairs = new Set();
  for (const r of rawRows) {
    if (handledRowIds.has(r.id)) continue;

    let partnerRow = null;
    if (r.combined_with_class_id) {
      const pairKey = `${[r.class_id, r.combined_with_class_id].sort().join(":")}:${r.subject_name}:${r.teacher_id}`;
      if (combinedHandledPairs.has(pairKey)) continue;
      partnerRow = rawRows.find(
        (other) =>
          other.id !== r.id &&
          !handledRowIds.has(other.id) &&
          other.class_id === r.combined_with_class_id &&
          other.subject_name === r.subject_name &&
          other.teacher_id === r.teacher_id
      );
      if (partnerRow) {
        combinedHandledPairs.add(pairKey);
        handledRowIds.add(partnerRow.id);
      }
    }

    handledRowIds.add(r.id);
    const already = lockedCountMap[`${r.class_id}:${r.subject_name}`] || 0;
    let remaining = Math.max(0, (Number(r.periods_per_week) || 0) - already);
    const unitRows = partnerRow ? [r, partnerRow] : [r];

    if (r.double_rule === "required" && remaining >= 2) {
      units.push({
        uid: `unit-dbl-${r.id}`,
        span: 2,
        rows: unitRows,
      });
      remaining -= 2;
    }

    for (let k = 0; k < remaining; k++) {
      units.push({
        uid: `unit-sgl-${r.id}-${k}`,
        span: 1,
        rows: unitRows,
      });
    }
  }

  // All candidate (day, period) slots
  const allSingleSlots = [];
  for (const day of grid.enabledDays) {
    const pLen = grid.daySchedules[day]?.periods?.length || 0;
    for (let p = 1; p <= pLen; p++) {
      allSingleSlots.push({ day, period: p });
    }
  }

  const allDoubleSlots = [];
  for (const day of grid.enabledDays) {
    for (const p of grid.validDoubleStartsByDay[day] || []) {
      allDoubleSlots.push({ day, period: p });
    }
  }

  // Check if a unit can be placed at (day, startPeriod) given current `placed`
  const canPlaceUnit = (unit, day, startPeriod, ignoreUnitId = null) => {
    for (let offset = 0; offset < unit.span; offset++) {
      const period = startPeriod + offset;
      const dayLen = grid.daySchedules[day]?.periods?.length || 0;
      if (period > dayLen) return null;

      const activeAtSlot = placed.filter(
        (l) => l.day === day && l.period === period && l._uid !== ignoreUnitId
      );
      const occupiedRooms = new Set(activeAtSlot.map((l) => l.room_id).filter(Boolean));
      const roomAssignments = [];

      for (const row of unit.rows) {
        if (isSlotBlockedForClass(effectiveConfig, day, period, row.class_id)) return null;
        if (row.teacher_id && isTeacherUnavailableAt(effectiveConfig, row.teacher_id, day, period)) {
          return null;
        }

        // Class collision check
        const classBusy = activeAtSlot.some((l) => {
          if (l.class_id !== row.class_id) return false;
          if (
            row.parallel_group_id &&
            l.parallel_group_id &&
            row.parallel_group_id === l.parallel_group_id
          ) {
            return false;
          }
          return true;
        });
        if (classBusy) return null;

        // Teacher collision & daily/weekly max check
        if (row.teacher_id) {
          const teacherBusy = activeAtSlot.some((l) => l.teacher_id === row.teacher_id);
          if (teacherBusy) return null;

          const tRule = effectiveConfig?.teacher_rules?.[row.teacher_id];
          if (tRule?.max_per_day && offset === 0) {
            const existingToday = new Set(
              placed
                .filter(
                  (l) =>
                    l.teacher_id === row.teacher_id &&
                    l.day === day &&
                    l._uid !== ignoreUnitId
                )
                .map((l) => l.period)
            ).size;
            if (existingToday + unit.span > Number(tRule.max_per_day)) return null;
          }
        }

        // Max per day for class-subject
        if (offset === 0 && row.max_per_day) {
          const subjToday = placed.filter(
            (l) =>
              l.class_id === row.class_id &&
              l.subject_name === row.subject_name &&
              l.day === day &&
              l._uid !== ignoreUnitId
          ).length;
          if (subjToday + unit.span > Math.max(Number(row.max_per_day), unit.span)) {
            return null;
          }
        }

        // Special room / homeroom check
        const chosenRoom = pickRoomForLesson(effectiveConfig, row, occupiedRooms);
        if (chosenRoom === null) return null; // required special room busy!
        if (chosenRoom.id && !row.combined_with_class_id) {
          occupiedRooms.add(chosenRoom.id);
        }
        roomAssignments.push(chosenRoom);
      }

      if (offset === 0) {
        // Store room assignments from first slot (doubles stay in same room)
        var firstSlotRooms = roomAssignments;
      } else {
        // Verify same rooms are also free in second period of double
        for (let ri = 0; ri < firstSlotRooms.length; ri++) {
          const rId = firstSlotRooms[ri]?.id;
          if (rId && activeAtSlot.some((l) => l.room_id === rId)) return null;
        }
      }
    }
    return firstSlotRooms || unit.rows.map(() => ({ id: "", name: "" }));
  };

  const materializeUnit = (unit, day, startPeriod, roomsForRows) => {
    for (let offset = 0; offset < unit.span; offset++) {
      const period = startPeriod + offset;
      unit.rows.forEach((row, idx) => {
        const cls = classById[row.class_id];
        const t = teacherById[row.teacher_id];
        const rm = roomsForRows[idx] || { id: "", name: "" };
        placed.push({
          id: `les-${unit.uid}-${offset}-${idx}`,
          _uid: unit.uid,
          class_id: row.class_id,
          class_name: cls?.name || row.class_id,
          subject_id: row.subject_id || "",
          subject_name: row.subject_name,
          teacher_id: row.teacher_id || "",
          teacher_name: t?.full_name || "",
          room_id: rm.id || "",
          room_name: rm.name || "",
          day,
          period,
          is_double: unit.span === 2,
          locked: false,
          parallel_group_id: row.parallel_group_id || "",
          combined_with_class_id: row.combined_with_class_id || "",
        });
      });
    }
  };

  const removeUnit = (uid) => {
    for (let i = placed.length - 1; i >= 0; i--) {
      if (placed[i]._uid === uid) placed.splice(i, 1);
    }
  };

  // Baseline map for minimal-disruption mid-term re-solving
  const baselineSlotMap = {};
  for (const bl of baselineLessons || []) {
    const bk = `${bl.class_id}:${bl.subject_name}`;
    if (!baselineSlotMap[bk]) baselineSlotMap[bk] = [];
    baselineSlotMap[bk].push(`${bl.day}:${bl.period}`);
  }

  // Score a candidate slot for soft heuristics during placement
  const scoreSlotForUnit = (unit, day, startPeriod) => {
    let score = (rng() - 0.5) * 3;
    const pMeta = grid.daySchedules[day]?.periods?.find((p) => p.period === startPeriod);
    for (const row of unit.rows) {
      const prof =
        effectiveConfig?.subject_profiles?.[String(row.subject_name || "").toLowerCase()] ||
        inferSubjectProfile(row.subject_name);
      if (prof.weight === "heavy" && pMeta?.is_morning) {
        score += effectiveConfig.soft_weights.heavy_in_morning;
      }
      if (prof.avoid_after_lunch && pMeta?.is_after_lunch) {
        score -= effectiveConfig.soft_weights.heavy_in_morning * 1.5;
      }
      // Prefer days that don't have this subject yet
      const alreadyOnDay = placed.some(
        (l) => l.class_id === row.class_id && l.subject_name === row.subject_name && l.day === day
      );
      if (!alreadyOnDay) score += effectiveConfig.soft_weights.spread_across_days;

      // Baseline stability bonus
      const bSlots = baselineSlotMap[`${row.class_id}:${row.subject_name}`];
      if (bSlots && bSlots.includes(`${day}:${startPeriod}`)) {
        score += 18;
      }
    }
    return score;
  };

  // 3. CSP Loop with Dynamic MRV (Minimum Remaining Values) + Eviction Repair
  const unplaced = [...units];
  const blockers = [];

  while (unplaced.length > 0) {
    // Evaluate domain size for every unplaced unit (MRV)
    let bestIdx = -1;
    let bestDomain = null;
    let bestPriority = -Infinity;

    for (let i = 0; i < unplaced.length; i++) {
      const u = unplaced[i];
      const pool = u.span === 2 ? allDoubleSlots : allSingleSlots;
      const valid = [];
      for (const s of pool) {
        const rooms = canPlaceUnit(u, s.day, s.period);
        if (rooms) valid.push({ ...s, rooms });
      }

      // Priority: fewest valid slots first; tie-break doubles, multi-row units, special rooms
      const degreeBonus =
        (u.span === 2 ? 50 : 0) +
        (u.rows.length > 1 ? 30 : 0) +
        (u.rows.some((r) => effectiveConfig?.subject_profiles?.[r.subject_name?.toLowerCase()]?.special_room_type)
          ? 25
          : 0);
      const mrvScore = -valid.length * 100 + degreeBonus + rng();

      if (mrvScore > bestPriority) {
        bestPriority = mrvScore;
        bestIdx = i;
        bestDomain = valid;
      }
    }

    const chosenUnit = unplaced.splice(bestIdx, 1)[0];

    if (bestDomain && bestDomain.length > 0) {
      bestDomain.sort(
        (a, b) =>
          scoreSlotForUnit(chosenUnit, b.day, b.period) -
          scoreSlotForUnit(chosenUnit, a.day, a.period)
      );
      const pick = bestDomain[0];
      materializeUnit(chosenUnit, pick.day, pick.period, pick.rooms);
      continue;
    }

    // Conflict-directed Tabu Eviction Repair: find a slot where evicting 1 unlocked unit lets BOTH place cleanly
    let repaired = false;
    const pool = chosenUnit.span === 2 ? [...allDoubleSlots] : [...allSingleSlots];
    pool.sort(() => rng() - 0.5);

    const placedUnitIds = [...new Set(placed.filter((l) => !l.locked && l._uid).map((l) => l._uid))];
    for (const victimUid of placedUnitIds.slice(0, 40)) {
      const victimUnit = units.find((u) => u.uid === victimUid);
      if (!victimUnit) continue;

      const victimLessons = placed.filter((l) => l._uid === victimUid);
      removeUnit(victimUid);

      let placedChosen = false;
      for (const s of pool) {
        const rooms = canPlaceUnit(chosenUnit, s.day, s.period);
        if (rooms) {
          materializeUnit(chosenUnit, s.day, s.period, rooms);
          // Now try re-placing victimUnit in another valid slot
          const vPool = victimUnit.span === 2 ? allDoubleSlots : allSingleSlots;
          let victimReplaced = false;
          for (const vs of vPool) {
            const vRooms = canPlaceUnit(victimUnit, vs.day, vs.period);
            if (vRooms) {
              materializeUnit(victimUnit, vs.day, vs.period, vRooms);
              victimReplaced = true;
              break;
            }
          }
          if (victimReplaced) {
            placedChosen = true;
            repaired = true;
            break;
          }
          removeUnit(chosenUnit.uid);
        }
      }

      if (placedChosen) break;
      // Restore victim if repair didn't succeed
      for (const vl of victimLessons) placed.push(vl);
    }

    if (!repaired) {
      const r0 = chosenUnit.rows[0];
      const clsName = classById[r0?.class_id]?.name || "Class";
      const tName = teacherById[r0?.teacher_id]?.full_name || "assigned teacher";
      blockers.push(
        `Could not place ${clsName} — ${r0?.subject_name}${
          chosenUnit.span === 2 ? " (double period)" : ""
        } with ${tName}: all unblocked slots had a class, teacher, or special-room conflict.`
      );
    }
  }

  // 4. Simulated Annealing Soft-Constraint Optimization (single-span unlocked units)
  const singleUnits = units.filter((u) => u.span === 1);
  if (singleUnits.length > 1 && blockers.length === 0) {
    let currentEval = evaluateTimetableQuality(placed, effectiveConfig, grid);
    let temperature = 8.0;
    const iterations = Math.min(260, singleUnits.length * 6);

    for (let iter = 0; iter < iterations; iter++) {
      const u = singleUnits[Math.floor(rng() * singleUnits.length)];
      const currentLessons = placed.filter((l) => l._uid === u.uid && !l.locked);
      if (currentLessons.length === 0) continue;

      const targetSlot = allSingleSlots[Math.floor(rng() * allSingleSlots.length)];
      if (
        currentLessons[0].day === targetSlot.day &&
        currentLessons[0].period === targetSlot.period
      ) {
        continue;
      }

      removeUnit(u.uid);
      const rooms = canPlaceUnit(u, targetSlot.day, targetSlot.period);
      if (!rooms) {
        for (const cl of currentLessons) placed.push(cl);
        continue;
      }

      materializeUnit(u, targetSlot.day, targetSlot.period, rooms);
      const nextEval = evaluateTimetableQuality(placed, effectiveConfig, grid);
      const delta = currentEval.penalty - nextEval.penalty; // positive = improvement

      if (delta >= 0 || Math.exp(delta / Math.max(0.5, temperature)) > rng()) {
        currentEval = nextEval;
      } else {
        removeUnit(u.uid);
        for (const cl of currentLessons) placed.push(cl);
      }
      temperature *= 0.985;
    }
  }

  const cleanLessons = placed.map(({ _uid, ...rest }) => rest);
  const finalQuality = evaluateTimetableQuality(cleanLessons, effectiveConfig, grid);

  return {
    lessons: cleanLessons,
    blockers,
    quality_score: finalQuality.quality_score,
    quality_report: finalQuality.report,
  };
}

/**
 * Asynchronously generates 3 diversified timetable options with live progress updates.
 */
export async function solveTimetableOptions({
  config,
  classes,
  teachers,
  lockedLessons = [],
  baselineLessons = [],
  optionCount = 3,
  onProgress,
}) {
  const feasibility = checkTimetableFeasibility(config, classes, teachers);
  if (!feasibility.ok) {
    return {
      ok: false,
      feasibility,
      options: [],
      blockers: feasibility.errors,
    };
  }

  const profiles = [
    { label: "Option A — Balanced Schedule", seed: 103, overrides: {} },
    {
      label: "Option B — Morning Core Subjects Focus",
      seed: 257,
      overrides: { heavy_in_morning: 10, spread_across_days: 9 },
    },
    {
      label: "Option C — Compact Teacher Schedules (Min Gaps)",
      seed: 419,
      overrides: { minimize_teacher_gaps: 10, balance_daily_load: 9 },
    },
  ].slice(0, optionCount);

  const options = [];
  const allBlockers = [];

  for (let i = 0; i < profiles.length; i++) {
    if (onProgress) {
      onProgress({
        step: i + 1,
        total: profiles.length,
        percent: Math.round(((i + 0.3) / profiles.length) * 100),
        message: `Solving ${profiles[i].label}...`,
      });
    }
    // Yield to browser paint so progress UI stays responsive
    await new Promise((r) => setTimeout(r, 25));

    const solved = solveSingleInstance({
      config,
      classes,
      teachers,
      grid: feasibility.grid,
      lockedLessons,
      baselineLessons,
      seed: profiles[i].seed,
      weightOverrides: profiles[i].overrides,
    });

    options.push({
      option_key: `opt-${i + 1}`,
      label: profiles[i].label,
      lessons: solved.lessons,
      blockers: solved.blockers,
      quality_score: solved.quality_score,
      quality_report: solved.quality_report,
      slot_grid: feasibility.grid,
    });

    for (const b of solved.blockers) {
      if (!allBlockers.includes(b)) allBlockers.push(b);
    }
  }

  if (onProgress) {
    onProgress({
      step: profiles.length,
      total: profiles.length,
      percent: 100,
      message: "Completed!",
    });
  }

  options.sort((a, b) => a.blockers.length - b.blockers.length || b.quality_score - a.quality_score);

  return {
    ok: options[0]?.blockers?.length === 0,
    feasibility,
    options,
    blockers: options[0]?.blockers || allBlockers,
  };
}

/**
 * Recommends free, qualified substitute teachers when a teacher is absent on a date.
 */
export function suggestSubstitutes({
  version,
  config,
  teachers = [],
  dateStr,
  absentTeacherId,
}) {
  if (!version || !dateStr || !absentTeacherId) return { weekday: "", affectedLessons: [] };
  const dateObj = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dateObj.getTime())) return { weekday: "", affectedLessons: [] };

  const weekday = dateObj.toLocaleDateString("en-US", { weekday: "long" });
  const lessons = Array.isArray(version.lessons) ? version.lessons : [];
  const existingSubs = Array.isArray(version.substitutions) ? version.substitutions : [];

  const affected = lessons
    .filter((l) => l.day === weekday && l.teacher_id === absentTeacherId)
    .sort((a, b) => a.period - b.period);

  const activeTeachers = (teachers || []).filter(
    (t) => t.id !== absentTeacherId && t.status !== "inactive"
  );

  // Count how many lessons each teacher already has on `weekday`
  const dailyLoadByTeacher = {};
  for (const l of lessons) {
    if (l.day === weekday && l.teacher_id) {
      dailyLoadByTeacher[l.teacher_id] = (dailyLoadByTeacher[l.teacher_id] || 0) + 1;
    }
  }

  const affectedLessons = affected.map((lesson) => {
    const busyAtPeriod = new Set(
      lessons
        .filter((l) => l.day === weekday && l.period === lesson.period && l.teacher_id)
        .map((l) => l.teacher_id)
    );
    // Also exclude teachers already covering another class in this exact date + period
    for (const s of existingSubs) {
      if (s.date === dateStr && Number(s.period) === Number(lesson.period) && s.substitute_teacher_id) {
        busyAtPeriod.add(s.substitute_teacher_id);
      }
    }

    const candidates = activeTeachers
      .filter((t) => {
        if (busyAtPeriod.has(t.id)) return false;
        if (isTeacherUnavailableAt(config, t.id, weekday, lesson.period)) return false;
        const maxDay = Number(config?.teacher_rules?.[t.id]?.max_per_day) || 0;
        if (maxDay > 0 && (dailyLoadByTeacher[t.id] || 0) >= maxDay) return false;
        return true;
      })
      .map((t) => {
        const tSubj = String(t.subject || "").toLowerCase();
        const lSubj = String(lesson.subject_name || "").toLowerCase();
        const teachesSameSubject =
          Boolean(lSubj) &&
          (tSubj.includes(lSubj) ||
            (config?.curriculum || []).some(
              (c) =>
                c.teacher_id === t.id &&
                String(c.subject_name || "").toLowerCase() === lSubj
            ));
        const teachesSameClass = (config?.curriculum || []).some(
          (c) => c.teacher_id === t.id && c.class_id === lesson.class_id
        );
        const loadToday = dailyLoadByTeacher[t.id] || 0;
        const score =
          (teachesSameSubject ? 50 : 0) + (teachesSameClass ? 20 : 0) - loadToday * 3;

        return {
          id: t.id,
          full_name: t.full_name,
          subject: t.subject || "General",
          teachesSameSubject,
          teachesSameClass,
          loadToday,
          score,
          reason: teachesSameSubject
            ? `Qualified in ${lesson.subject_name} · ${loadToday} lessons today`
            : teachesSameClass
            ? `Teaches ${lesson.class_name} · ${loadToday} lessons today`
            : `Free this period · ${loadToday} lessons today`,
        };
      })
      .sort((a, b) => b.score - a.score);

    const assignedSub = existingSubs.find(
      (s) =>
        s.date === dateStr &&
        Number(s.period) === Number(lesson.period) &&
        s.class_id === lesson.class_id
    );

    return {
      lesson,
      assignedSub: assignedSub || null,
      candidates: candidates.slice(0, 8),
    };
  });

  return { weekday, affectedLessons };
}
