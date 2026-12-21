import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function formatTimer(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export default function ParentCbtPortal() {
  useStatusBarTint("#0A52D4");
  const { linkedStudents = [], loading: parentLoading } = useParentContext();
  const qc = useQueryClient();

  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const activeStudentId = selectedStudentId || linkedStudents[0]?.id || null;
  const activeStudent = linkedStudents.find((s) => s.id === activeStudentId) || null;

  // Active quiz runner state
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [resultView, setResultView] = useState(null); // { submission, review, quizTitle, show_answers_after }
  const startedAtRef = useRef(null);
  const autoSubmittedRef = useRef(false);

  const { data, isLoading } = useQuery({
    queryKey: ["parent-cbt-list", activeStudentId],
    enabled: !!activeStudentId,
    queryFn: async () => {
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "list_for_student",
        student_id: activeStudentId,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      return payload;
    },
  });

  // Countdown timer when taking a timed quiz
  useEffect(() => {
    if (!activeQuiz || secondsLeft === null) return;
    if (secondsLeft <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        toast.info("Time is up! Submitting answers automatically...");
        handleSubmitQuiz(true);
      }
      return;
    }
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => clearInterval(id);
  }, [activeQuiz, secondsLeft]);

  const startOrReviewQuiz = async (quizItem, retake = false) => {
    try {
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "get_quiz_for_take",
        student_id: activeStudentId,
        quiz_id: quizItem.id,
        retake,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);

      if (payload.submission && !retake) {
        const sub = payload.submission;
        const review =
          payload.quiz.show_answers_after !== false
            ? (payload.quiz.questions || []).map((q) => {
                const selected = sub.answers?.[q.id] || "";
                return {
                  id: q.id,
                  question: q.question,
                  options: q.options,
                  marks: q.marks || 1,
                  selected,
                  correct_option: q.correct_option,
                  explanation: q.explanation || "",
                  is_correct: selected === q.correct_option,
                };
              })
            : [];
        setResultView({
          quizTitle: payload.quiz.title,
          subject: payload.quiz.subject,
          submission: sub,
          review,
          show_answers_after: payload.quiz.show_answers_after !== false,
        });
        setActiveQuiz(null);
        return;
      }

      setActiveQuiz(payload.quiz);
      setAnswers({});
      setCurrentIdx(0);
      startedAtRef.current = Date.now();
      autoSubmittedRef.current = false;
      setSecondsLeft(
        payload.quiz.time_limit_minutes > 0 ? payload.quiz.time_limit_minutes * 60 : null
      );
      setResultView(null);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not open quiz.");
    }
  };

  const handleSubmitQuiz = async (isAuto = false) => {
    if (!activeQuiz || submitting) return;
    const totalQ = activeQuiz.questions?.length || 0;
    const answeredCount = Object.keys(answers).length;
    if (!isAuto && answeredCount < totalQ) {
      const ok = window.confirm(
        `You have answered ${answeredCount} of ${totalQ} questions. Submit anyway?`
      );
      if (!ok) return;
    }
    setSubmitting(true);
    try {
      const durationSec = startedAtRef.current
        ? Math.round((Date.now() - startedAtRef.current) / 1000)
        : 0;
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "submit_quiz",
        student_id: activeStudentId,
        quiz_id: activeQuiz.id,
        answers,
        duration_seconds: durationSec,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);

      setResultView({
        quizTitle: activeQuiz.title,
        subject: activeQuiz.subject,
        submission: payload.submission,
        review: payload.review || [],
        show_answers_after: payload.show_answers_after !== false,
      });
      setActiveQuiz(null);
      setSecondsLeft(null);
      qc.invalidateQueries({ queryKey: ["parent-cbt-list", activeStudentId] });
      toast.success(`Submitted! Score: ${payload.submission.percentage}%`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to submit quiz.");
    } finally {
      setSubmitting(false);
    }
  };

  if (parentLoading || isLoading) return <PageSkeleton />;

  const quizzes = data?.quizzes || [];
  const pendingQuizzes = quizzes.filter((q) => !q.submission && q.status === "published");
  const completedQuizzes = quizzes.filter((q) => !!q.submission);

  return (
    <div style={FONT_BODY} className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] pb-24">
      {/* Royal Blue Header */}
      <div className="bg-[#0A52D4] text-white px-4 sm:px-6 pt-5 pb-6 border-b border-[#0842AE]">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.8px] uppercase font-semibold text-white/75 mb-1">
              Student Assessment Portal
            </p>
            <h1 style={FONT_HEADLINE} className="text-[24px] sm:text-[28px] font-bold leading-tight">
              CBT Tests & Online Homework
            </h1>
            <p className="text-[13px] text-white/80 mt-1">
              Take assigned quizzes with instant auto-grading and step-by-step explanations.
            </p>
          </div>

          {linkedStudents.length > 1 && !activeQuiz && (
            <select
              value={activeStudentId || ""}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setResultView(null);
              }}
              className="min-h-[40px] bg-white/15 border border-white/30 text-white px-3 py-2 text-[13px] font-semibold rounded-none focus:outline-none"
            >
              {linkedStudents.map((st) => (
                <option key={st.id} value={st.id} className="text-[#191B23]">
                  {st.full_name || `${st.first_name || ""} ${st.last_name || ""}`.trim()}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* ==================== ACTIVE QUIZ RUNNER ==================== */}
        {activeQuiz && (
          <div className="space-y-4">
            {/* Top Status & Timer Bar */}
            <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                  {activeQuiz.subject} · {activeQuiz.class_name}
                </p>
                <h2 style={FONT_HEADLINE} className="text-[17px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                  {activeQuiz.title}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                {secondsLeft !== null && (
                  <div
                    style={FONT_MONO}
                    className={`px-3 py-1.5 text-[15px] font-bold border ${
                      secondsLeft <= 60
                        ? "bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-300"
                        : "bg-[#F3F3FE] text-[#0A52D4] border-[#C3C6D7] dark:bg-[#191B23] dark:text-[#B4C5FF]"
                    }`}
                  >
                    ⏱ {formatTimer(secondsLeft)}
                  </div>
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitQuiz(false)}
                  className="px-4 py-2 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] disabled:opacity-50 rounded-none"
                >
                  {submitting ? "Submitting..." : "Submit Quiz"}
                </button>
              </div>
            </div>

            {/* Question Navigator Pills */}
            <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-3 flex flex-wrap gap-1.5">
              {(activeQuiz.questions || []).map((q, idx) => {
                const answered = !!answers[q.id];
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    style={FONT_MONO}
                    className={`w-8 h-8 text-[12px] font-bold border transition-colors ${
                      isCurrent
                        ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                        : answered
                          ? "bg-emerald-50 text-emerald-700 border-emerald-400 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-[#F3F3FE] text-[#434654] border-[#C3C6D7] dark:bg-[#191B23] dark:text-[#C3C6D7]"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Current Question Card */}
            {activeQuiz.questions?.[currentIdx] && (() => {
              const q = activeQuiz.questions[currentIdx];
              const selected = answers[q.id] || "";
              return (
                <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-5 space-y-4">
                  <div className="flex items-center justify-between text-[12px]">
                    <span style={FONT_MONO} className="font-bold text-[#0A52D4] dark:text-[#B4C5FF]">
                      QUESTION {currentIdx + 1} OF {activeQuiz.questions.length}
                    </span>
                    <span style={FONT_MONO} className="text-[#434654] dark:text-[#C3C6D7]">
                      {q.marks || 1} mark{(q.marks || 1) > 1 ? "s" : ""}
                    </span>
                  </div>

                  <p className="text-[16px] font-medium text-[#191B23] dark:text-[#E1E2ED] leading-relaxed">
                    {q.question}
                  </p>

                  <div className="space-y-2.5">
                    {["A", "B", "C", "D"].map((opt) => {
                      const text = q.options?.[opt];
                      if (!text) return null;
                      const isPicked = selected === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`w-full text-left p-3.5 border flex items-start gap-3 transition-colors rounded-none ${
                            isPicked
                              ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF]"
                              : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]"
                          }`}
                        >
                          <span
                            style={FONT_MONO}
                            className={`w-7 h-7 shrink-0 flex items-center justify-center text-[12px] font-bold border ${
                              isPicked
                                ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                                : "border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7]"
                            }`}
                          >
                            {opt}
                          </span>
                          <span className="text-[14px] pt-0.5">{text}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#C3C6D7]/60 dark:border-[#434654]">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      className="px-4 py-2 text-[13px] font-semibold border border-[#C3C6D7] dark:border-[#434654] text-[#191B23] dark:text-[#E1E2ED] disabled:opacity-40 rounded-none"
                    >
                      Previous
                    </button>
                    {currentIdx < activeQuiz.questions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setCurrentIdx((i) => Math.min(activeQuiz.questions.length - 1, i + 1))}
                        className="px-4 py-2 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] rounded-none"
                      >
                        Next Question
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitQuiz(false)}
                        className="px-5 py-2 text-[13px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 rounded-none"
                      >
                        Finish & Submit
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ==================== RESULT & REVIEW VIEW ==================== */}
        {!activeQuiz && resultView && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setResultView(null)}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]"
            >
              <Icon name="arrow_back" style={{ fontSize: "16px" }} />
              Back to All Quizzes
            </button>

            <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-6 text-center space-y-2">
              <p className="text-[11px] uppercase tracking-[0.7px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                {resultView.subject}
              </p>
              <h2 style={FONT_HEADLINE} className="text-[20px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                {resultView.quizTitle}
              </h2>
              <div style={FONT_MONO} className="text-[44px] font-bold text-[#0A52D4] dark:text-[#B4C5FF] py-1">
                {resultView.submission.percentage}%
              </div>
              <p className="text-[14px] text-[#434654] dark:text-[#C3C6D7]">
                Scored <strong>{resultView.submission.score}</strong> / {resultView.submission.total_marks} marks (
                {resultView.submission.correct_count} of {resultView.submission.total_questions} correct)
              </p>
            </div>

            {resultView.show_answers_after && resultView.review?.length > 0 && (
              <div className="space-y-3">
                <h3 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                  Answer Review & Explanations
                </h3>
                {resultView.review.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className={`bg-white dark:bg-[#1D1F27] border-l-4 border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-2 ${
                      item.is_correct ? "border-l-emerald-600" : "border-l-red-600"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[12px]">
                      <span style={FONT_MONO} className="font-bold text-[#434654] dark:text-[#C3C6D7]">
                        Q{idx + 1}
                      </span>
                      <span
                        className={`font-semibold ${
                          item.is_correct ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {item.is_correct ? "✓ Correct" : "✗ Incorrect"}
                      </span>
                    </div>
                    <p className="text-[14px] font-medium text-[#191B23] dark:text-[#E1E2ED]">{item.question}</p>
                    <div className="text-[13px] space-y-1">
                      <div>
                        Your answer:{" "}
                        <strong className={item.is_correct ? "text-emerald-700" : "text-red-600"}>
                          {item.selected ? `${item.selected}. ${item.options?.[item.selected] || ""}` : "Not answered"}
                        </strong>
                      </div>
                      {!item.is_correct && item.correct_option && (
                        <div>
                          Correct answer:{" "}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {item.correct_option}. {item.options?.[item.correct_option] || ""}
                          </strong>
                        </div>
                      )}
                      {item.explanation && (
                        <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] p-2.5 mt-1.5 border border-[#C3C6D7]/60 dark:border-[#434654]">
                          <strong>Explanation:</strong> {item.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== QUIZ LIST VIEW ==================== */}
        {!activeQuiz && !resultView && (
          <>
            {!activeStudent ? (
              <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-8 text-center">
                <p className="text-[14px] text-[#434654] dark:text-[#C3C6D7]">
                  No linked student found yet. Connect your child to access CBT quizzes and homework.
                </p>
              </div>
            ) : quizzes.length === 0 ? (
              <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-10 text-center">
                <Icon name="quiz" style={{ fontSize: "36px" }} className="text-[#0A52D4] dark:text-[#B4C5FF] mb-2" />
                <h2 style={FONT_HEADLINE} className="text-[17px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                  No CBT quizzes assigned yet
                </h2>
                <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                  When {activeStudent.first_name || "your child"}&apos;s teachers publish an online test or homework, it will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Pending Section */}
                {pendingQuizzes.length > 0 && (
                  <div className="space-y-3">
                    <h2 style={FONT_HEADLINE} className="text-[15px] font-bold uppercase tracking-wider text-[#191B23] dark:text-[#E1E2ED]">
                      Available to Take ({pendingQuizzes.length})
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {pendingQuizzes.map((q) => (
                        <div
                          key={q.id}
                          className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                                {q.subject}
                              </span>
                              <span style={FONT_MONO} className="text-[#434654] dark:text-[#C3C6D7]">
                                {q.question_count} Qs · {q.time_limit_minutes > 0 ? `${q.time_limit_minutes}m` : "Untimed"}
                              </span>
                            </div>
                            <h3 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                              {q.title}
                            </h3>
                            {q.due_date && (
                              <p className="text-[12px] text-amber-700 dark:text-amber-400 mt-1">
                                Due: {q.due_date}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => startOrReviewQuiz(q, false)}
                            className="w-full py-2.5 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] rounded-none"
                          >
                            Start {q.quiz_type === "homework" ? "Homework" : "CBT Test"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Completed Section */}
                {completedQuizzes.length > 0 && (
                  <div className="space-y-3">
                    <h2 style={FONT_HEADLINE} className="text-[15px] font-bold uppercase tracking-wider text-[#191B23] dark:text-[#E1E2ED]">
                      Completed ({completedQuizzes.length})
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {completedQuizzes.map((q) => (
                        <div
                          key={q.id}
                          className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                                {q.subject}
                              </span>
                              <span
                                style={FONT_MONO}
                                className="px-2 py-0.5 font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                              >
                                {q.submission.percentage}% ({q.submission.score}/{q.submission.total_marks})
                              </span>
                            </div>
                            <h3 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                              {q.title}
                            </h3>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startOrReviewQuiz(q, false)}
                              className="flex-1 py-2 text-[12px] font-semibold border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] rounded-none"
                            >
                              View Result & Review
                            </button>
                            {q.allow_retake && q.status === "published" && (
                              <button
                                type="button"
                                onClick={() => startOrReviewQuiz(q, true)}
                                className="px-3 py-2 text-[12px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] rounded-none"
                              >
                                Retake
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
