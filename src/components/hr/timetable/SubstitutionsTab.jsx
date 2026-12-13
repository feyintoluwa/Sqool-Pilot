import { useMemo, useState } from "react";
import { toast } from "sonner";
import { suggestSubstitutes } from "@/lib/timetableSolver";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

export default function SubstitutionsTab({
  activeVersion,
  config,
  teachers = [],
  onUpdateSubstitutions,
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [dateStr, setDateStr] = useState(todayIso);
  const [absentTeacherId, setAbsentTeacherId] = useState(teachers[0]?.id || "");

  const recommendation = useMemo(
    () =>
      suggestSubstitutes({
        version: activeVersion,
        config,
        teachers,
        dateStr,
        absentTeacherId,
      }),
    [activeVersion, config, teachers, dateStr, absentTeacherId]
  );

  if (!activeVersion) {
    return (
      <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-8 text-center">
        <p className="text-[15px] font-bold">Generate or select a timetable version first</p>
        <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
          Substitution suggestions check which qualified teachers are free in each period of your active timetable.
        </p>
      </div>
    );
  }

  const absentTeacher = teachers.find((t) => t.id === absentTeacherId);
  const allSubs = Array.isArray(activeVersion.substitutions) ? activeVersion.substitutions : [];

  const handleAssignSubstitute = (lesson, candidate) => {
    const filtered = allSubs.filter(
      (s) =>
        !(
          s.date === dateStr &&
          Number(s.period) === Number(lesson.period) &&
          s.class_id === lesson.class_id
        )
    );
    const next = [
      {
        id: `sub-${Date.now()}`,
        date: dateStr,
        day: recommendation.weekday,
        period: lesson.period,
        class_id: lesson.class_id,
        class_name: lesson.class_name,
        subject_name: lesson.subject_name,
        absent_teacher_id: absentTeacherId,
        absent_teacher_name: absentTeacher?.full_name || "",
        substitute_teacher_id: candidate.id,
        substitute_teacher_name: candidate.full_name,
        note: candidate.reason,
        created_at: new Date().toISOString(),
      },
      ...filtered,
    ];
    onUpdateSubstitutions(next);
    toast.success(
      `Assigned ${candidate.full_name} to cover ${lesson.class_name} (${lesson.subject_name}, P${lesson.period})`
    );
  };

  const handleClearSubstitute = (subId) => {
    onUpdateSubstitutions(allSubs.filter((s) => s.id !== subId));
    toast.info("Removed substitution assignment");
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 lg:p-6 space-y-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
            DAILY COVER &amp; RELIEF
          </span>
          <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
            Teacher Absence &amp; Substitution Finder
          </h2>
          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
            Pick an absence date and teacher to find free teachers qualified in that subject or class.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-1">
              Absence Date ({recommendation.weekday || "Select date"})
            </label>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="h-10 w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-3 text-[13px] font-semibold rounded-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-1">
              Absent Teacher
            </label>
            <select
              value={absentTeacherId}
              onChange={(e) => setAbsentTeacherId(e.target.value)}
              className="h-10 w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-3 text-[13px] font-semibold rounded-none"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {recommendation.affectedLessons.length === 0 ? (
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] p-6 text-center text-[13px]">
            {absentTeacher?.full_name || "Selected teacher"} has 0 scheduled lessons on{" "}
            <strong>{recommendation.weekday || dateStr}</strong> in{" "}
            <strong>{activeVersion.name}</strong>.
          </div>
        ) : (
          <div className="space-y-3">
            {recommendation.affectedLessons.map(({ lesson, assignedSub, candidates }) => (
              <div
                key={lesson.id}
                className="border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span
                      style={FONT_MONO}
                      className="px-2 py-0.5 bg-[#0A52D4] text-white text-[11px] font-bold mr-2"
                    >
                      Period {lesson.period}
                    </span>
                    <span className="text-[14px] font-bold">
                      {lesson.class_name} — {lesson.subject_name}
                    </span>
                  </div>

                  {assignedSub ? (
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] text-[11px] font-bold">
                        Covered by {assignedSub.substitute_teacher_name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleClearSubstitute(assignedSub.id)}
                        className="text-[11px] font-semibold text-[#BA1A1A] hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  ) : (
                    <span className="px-2.5 py-1 bg-[#FEF3C7] text-[#78350F] text-[11px] font-bold">
                      Needs Cover
                    </span>
                  )}
                </div>

                {candidates.length === 0 ? (
                  <p className="text-[12px] text-[#BA1A1A]">
                    No free teachers available in Period {lesson.period}.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {candidates.map((cand) => {
                      const isSelected = assignedSub?.substitute_teacher_id === cand.id;
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => handleAssignSubstitute(lesson, cand)}
                          className={`p-2.5 border text-left transition-colors rounded-none ${
                            isSelected
                              ? "border-emerald-700 bg-[#DCFCE7]/50"
                              : "border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] hover:border-[#0A52D4]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[12px] font-bold truncate">
                              {cand.full_name}
                            </span>
                            {cand.teachesSameSubject && (
                              <span className="px-1.5 py-0.5 bg-[#DBE1FF] text-[#1B2E5F] text-[9px] font-bold uppercase shrink-0">
                                Subject Match
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] mt-0.5 truncate">
                            {cand.reason}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
