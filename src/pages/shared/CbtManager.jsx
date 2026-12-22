import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { useSubscription } from "@/hooks/useSubscription";
import { getActiveTermValue } from "@/lib/academicTerm";
import PageFeatureLocked from "@/components/subscription/PageFeatureLocked";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "block text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-1";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const QUIZ_TYPES = [
  { value: "cbt_test", label: "CBT Test" },
  { value: "homework", label: "Online Homework" },
  { value: "practice", label: "Practice Quiz" },
];

const TERMS = [
  { value: "term_1", label: "First Term" },
  { value: "term_2", label: "Second Term" },
  { value: "term_3", label: "Third Term" },
];

function emptyQuestion() {
  return {
    id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    question: "",
    options: { A: "", B: "", C: "", D: "" },
    correct_option: "A",
    explanation: "",
    marks: 1,
  };
}

function emptyDraft(classes, activeYear) {
  return {
    id: null,
    title: "",
    class_id: classes?.[0]?.id || "",
    subject: "",
    term: getActiveTermValue(activeYear),
    academic_year_id: activeYear?.id || "",
    quiz_type: "cbt_test",
    time_limit_minutes: 20,
    due_date: "",
    instructions: "Read each question carefully and choose the best option (A–D).",
    status: "published",
    show_answers_after: true,
    allow_retake: false,
    ca_target: "ca1",
    questions: [emptyQuestion()],
  };
}

function formatDuration(sec) {
  const s = Number(sec) || 0;
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

export default function CbtManager() {
  useStatusBarTint("#0A52D4");
  const { context } = useAuthorization();
  const { subscription, canUse, loading: subLoading, userRole } = useSubscription(context?.school_id);
  const canUseCbt = canUse("aiCbtQuizzes");
  const qc = useQueryClient();

  const [view, setView] = useState("list"); // list | builder | results
  const [filterClass, setFilterClass] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  // Builder state
  const [draft, setDraft] = useState(null);
  const [aiTopic, setAiTopic] = useState("");
  const [aiCount, setAiCount] = useState(10);
  const [aiDifficulty, setAiDifficulty] = useState("medium");
  const [generatingAi, setGeneratingAi] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);

  // Results state
  const [resultsQuizId, setResultsQuizId] = useState(null);
  const [syncCaField, setSyncCaField] = useState("ca1");
  const [syncingCa, setSyncingCa] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["cbt-staff-list"],
    enabled: !subLoading && canUseCbt,
    queryFn: async () => {
      const res = await base44.functions.invoke("cbtQuiz", { action: "list_staff" });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      return payload;
    },
  });

  const quizzes = data?.quizzes || [];
  const classes = data?.classes || [];
  const subjects = data?.subjects || [];
  const activeYear = data?.active_year || null;
  const gradingWeights = data?.grading_weights || { ca1: 20, ca2: 20, exam: 60 };

  const { data: resultsData, isLoading: resultsLoading, refetch: refetchResults } = useQuery({
    queryKey: ["cbt-quiz-results", resultsQuizId],
    enabled: view === "results" && !!resultsQuizId,
    queryFn: async () => {
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "get_results",
        quiz_id: resultsQuizId,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      return payload;
    },
  });

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((q) => {
      if (filterClass !== "all" && q.class_id !== filterClass) return false;
      if (filterStatus !== "all" && q.status !== filterStatus) return false;
      return true;
    });
  }, [quizzes, filterClass, filterStatus]);

  const stats = useMemo(() => {
    const published = quizzes.filter((q) => q.status === "published").length;
    const totalSubs = quizzes.reduce((s, q) => s + (q.submission_count || 0), 0);
    const avgs = quizzes.filter((q) => q.avg_percentage != null).map((q) => q.avg_percentage);
    const overallAvg = avgs.length > 0 ? Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length) : null;
    return { total: quizzes.length, published, totalSubs, overallAvg };
  }, [quizzes]);

  const openNewBuilder = () => {
    setDraft(emptyDraft(classes, activeYear));
    setAiTopic("");
    setView("builder");
  };

  const openEditBuilder = (quiz) => {
    setDraft({
      id: quiz.id,
      title: quiz.title || "",
      class_id: quiz.class_id || classes?.[0]?.id || "",
      subject: quiz.subject || "",
      term: quiz.term || "term_1",
      academic_year_id: quiz.academic_year_id || activeYear?.id || "",
      quiz_type: quiz.quiz_type || "cbt_test",
      time_limit_minutes: Number(quiz.time_limit_minutes) || 0,
      due_date: quiz.due_date || "",
      instructions: quiz.instructions || "",
      status: quiz.status || "draft",
      show_answers_after: quiz.show_answers_after !== false,
      allow_retake: quiz.allow_retake === true,
      ca_target: quiz.ca_target || "none",
      questions:
        Array.isArray(quiz.questions) && quiz.questions.length > 0
          ? quiz.questions.map((q) => ({ ...q, options: { A: "", B: "", C: "", D: "", ...(q.options || {}) } }))
          : [emptyQuestion()],
    });
    setAiTopic("");
    setView("builder");
  };

  const openResults = (quiz) => {
    setResultsQuizId(quiz.id);
    setSyncCaField(quiz.ca_target === "ca2" ? "ca2" : "ca1");
    setView("results");
  };

  const handleGenerateAi = async () => {
    if (!draft?.subject?.trim()) {
      toast.error("Select or enter a subject first.");
      return;
    }
    if (!aiTopic.trim()) {
      toast.error("Enter a topic for AI to generate questions.");
      return;
    }
    setGeneratingAi(true);
    try {
      const clsObj = classes.find((c) => c.id === draft.class_id);
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "generate_ai_questions",
        class_name: clsObj?.name || "",
        subject: draft.subject.trim(),
        topic: aiTopic.trim(),
        difficulty: aiDifficulty,
        count: aiCount,
        idempotency_key: `cbt_ai_${Date.now()}`,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);

      const generated = payload.questions || [];
      if (generated.length === 0) throw new Error("No questions returned.");

      setDraft((prev) => {
        const hasRealQuestions = prev.questions.some((q) => q.question.trim().length > 0);
        return {
          ...prev,
          title: prev.title.trim() ? prev.title : payload.title || `${prev.subject}: ${aiTopic.trim()}`,
          instructions: prev.instructions.trim() ? prev.instructions : payload.instructions || prev.instructions,
          questions: hasRealQuestions ? [...prev.questions, ...generated] : generated,
        };
      });
      toast.success(`Generated ${generated.length} CBT questions (${payload.credits_charged ?? 3} AI credits used).`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to generate AI questions.");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSaveQuiz = async (targetStatus) => {
    if (!draft) return;
    if (!draft.title.trim() || !draft.class_id || !draft.subject.trim()) {
      toast.error("Title, class, and subject are required.");
      return;
    }
    const validQuestions = draft.questions.filter((q) => q.question.trim().length > 0);
    if (validQuestions.length === 0) {
      toast.error("Add at least one question before saving.");
      return;
    }
    setSavingQuiz(true);
    try {
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "save_quiz",
        ...draft,
        status: targetStatus || draft.status,
        questions: validQuestions,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success(
        targetStatus === "published"
          ? "CBT Quiz published and parents notified!"
          : "CBT Quiz saved."
      );
      await qc.invalidateQueries({ queryKey: ["cbt-staff-list"] });
      setView("list");
      setDraft(null);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not save quiz.");
    } finally {
      setSavingQuiz(false);
    }
  };

  const handleToggleStatus = async (quiz, nextStatus) => {
    try {
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "update_status",
        quiz_id: quiz.id,
        status: nextStatus,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success(`Quiz marked as ${nextStatus}.`);
      qc.invalidateQueries({ queryKey: ["cbt-staff-list"] });
    } catch (err) {
      toast.error(err?.message || "Could not update quiz status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "delete_quiz",
        quiz_id: deleteTarget.id,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success("Quiz deleted.");
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["cbt-staff-list"] });
    } catch (err) {
      toast.error(err?.message || "Failed to delete quiz.");
    } finally {
      setDeleting(false);
    }
  };

  const handleSyncToCa = async () => {
    if (!resultsQuizId) return;
    setSyncingCa(true);
    try {
      const res = await base44.functions.invoke("cbtQuiz", {
        action: "sync_to_ca",
        quiz_id: resultsQuizId,
        ca_field: syncCaField,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success(
        `Synced ${payload.synced} student score(s) to ${syncCaField.toUpperCase()} (out of ${payload.max_ca_score}).` +
          (payload.skipped_locked > 0 ? ` ${payload.skipped_locked} locked grade(s) skipped.` : "")
      );
      refetchResults();
      qc.invalidateQueries({ queryKey: ["cbt-staff-list"] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to sync scores.");
    } finally {
      setSyncingCa(false);
    }
  };

  const updateQuestion = (idx, patch) => {
    setDraft((prev) => {
      const next = [...prev.questions];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, questions: next };
    });
  };

  const updateOption = (idx, optKey, val) => {
    setDraft((prev) => {
      const next = [...prev.questions];
      next[idx] = {
        ...next[idx],
        options: { ...next[idx].options, [optKey]: val },
      };
      return { ...prev, questions: next };
    });
  };

  const removeQuestion = (idx) => {
    setDraft((prev) => {
      const next = prev.questions.filter((_, i) => i !== idx);
      return { ...prev, questions: next.length > 0 ? next : [emptyQuestion()] };
    });
  };

  if (subLoading || (canUseCbt && isLoading)) return <PageSkeleton />;

  if (!canUseCbt) {
    return (
      <PageFeatureLocked
        featureKey="aiCbtQuizzes"
        subscription={subscription}
        userRole={userRole}
        title="AI-Powered CBT, Online Homework & CA Gradebook Sync"
        description="Generate Nigerian-curriculum CBT quizzes with AI, auto-grade student submissions, and sync scores directly into CA1 or CA2 gradebooks."
      />
    );
  }

  return (
    <div style={FONT_BODY} className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] pb-24">
      {/* Royal Blue Header Band */}
      <div className="bg-[#0A52D4] text-white px-4 sm:px-6 pt-5 pb-6 border-b border-[#0842AE]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.8px] uppercase font-semibold text-white/75 mb-1">
              Computer-Based Testing & Homework
            </p>
            <h1 style={FONT_HEADLINE} className="text-[24px] sm:text-[28px] font-bold leading-tight">
              AI-Powered CBT & Quizzes
            </h1>
            <p className="text-[13px] text-white/80 mt-1 max-w-xl">
              Generate auto-graded quizzes with AI or manually, assign to any class, and sync scores directly into CA1/CA2 gradebooks.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {view !== "list" && (
              <button
                type="button"
                onClick={() => setView("list")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-none transition-colors"
              >
                <Icon name="arrow_back" style={{ fontSize: "16px" }} />
                All Quizzes
              </button>
            )}
            {view === "list" && (
              <button
                type="button"
                onClick={openNewBuilder}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold bg-white text-[#0A52D4] hover:bg-[#F3F3FE] rounded-none transition-colors"
              >
                <Icon name="add" style={{ fontSize: "18px" }} />
                Create CBT Quiz
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* ==================== LIST VIEW ==================== */}
        {view === "list" && (
          <>
            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Total Quizzes", value: stats.total, icon: "quiz" },
                { label: "Active / Published", value: stats.published, icon: "publish" },
                { label: "Submissions", value: stats.totalSubs, icon: "assignment_turned_in" },
                {
                  label: "Avg Score",
                  value: stats.overallAvg != null ? `${stats.overallAvg}%` : "—",
                  icon: "analytics",
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 rounded-none"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                      {kpi.label}
                    </span>
                    <Icon name={kpi.icon} style={{ fontSize: "18px" }} className="text-[#0A52D4] dark:text-[#B4C5FF]" />
                  </div>
                  <div style={FONT_MONO} className="text-[22px] font-bold text-[#191B23] dark:text-[#E1E2ED] tabular-nums">
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Filters */}
            <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[160px]">
                <select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="all">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[160px]">
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            </div>

            {/* Quizzes List */}
            {filteredQuizzes.length === 0 ? (
              <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-10 text-center">
                <Icon name="quiz" style={{ fontSize: "36px" }} className="text-[#0A52D4] dark:text-[#B4C5FF] mb-2" />
                <h2 style={FONT_HEADLINE} className="text-[18px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                  No CBT quizzes yet
                </h2>
                <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1 max-w-md mx-auto">
                  Create your first auto-graded CBT test or online homework in seconds using our AI Question Generator.
                </p>
                <button
                  type="button"
                  onClick={openNewBuilder}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] rounded-none"
                >
                  <Icon name="auto_awesome" style={{ fontSize: "16px" }} />
                  Create First CBT Quiz
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredQuizzes.map((q) => {
                  const statusColor =
                    q.status === "published"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                      : q.status === "closed"
                        ? "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";

                  return (
                    <div
                      key={q.id}
                      className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-col justify-between gap-3 rounded-none"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${statusColor}`}>
                              {q.status}
                            </span>
                            <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] border border-[#C3C6D7] dark:border-[#434654]">
                              {QUIZ_TYPES.find((t) => t.value === q.quiz_type)?.label || "CBT Test"}
                            </span>
                            {q.ca_target && q.ca_target !== "none" && (
                              <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]">
                                {q.ca_target.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <span style={FONT_MONO} className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                            {q.question_count} Qs · {q.total_marks} pts
                          </span>
                        </div>

                        <h3 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                          {q.title}
                        </h3>
                        <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                          {q.subject} · <strong className="text-[#191B23] dark:text-[#E1E2ED]">{q.class_name}</strong>
                          {q.time_limit_minutes > 0 ? ` · ${q.time_limit_minutes} mins` : " · Untimed"}
                          {q.due_date ? ` · Due ${q.due_date}` : ""}
                        </p>

                        <div className="mt-3 pt-3 border-t border-[#C3C6D7]/60 dark:border-[#434654] flex items-center justify-between text-[12px]">
                          <span className="text-[#434654] dark:text-[#C3C6D7]">
                            <strong style={FONT_MONO} className="text-[#191B23] dark:text-[#E1E2ED]">
                              {q.submission_count}
                            </strong>{" "}
                            submitted
                            {q.synced_count > 0 && (
                              <span className="ml-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                                ({q.synced_count} synced)
                              </span>
                            )}
                          </span>
                          <span style={FONT_MONO} className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                            {q.avg_percentage != null ? `Avg ${q.avg_percentage}%` : "No scores yet"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#C3C6D7]/60 dark:border-[#434654]">
                        <button
                          type="button"
                          onClick={() => openResults(q)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] rounded-none"
                        >
                          <Icon name="leaderboard" style={{ fontSize: "15px" }} />
                          Results & CA Sync
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBuilder(q)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-[12px] font-semibold border border-[#C3C6D7] dark:border-[#434654] text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] rounded-none"
                        >
                          <Icon name="edit" style={{ fontSize: "15px" }} />
                          Edit
                        </button>
                        {q.status !== "published" ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(q, "published")}
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-[12px] font-semibold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-none"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(q, "closed")}
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-[12px] font-semibold border border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] rounded-none"
                          >
                            Close
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          aria-label="Delete quiz"
                          className="inline-flex items-center justify-center w-8 h-8 border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-none"
                        >
                          <Icon name="delete" style={{ fontSize: "16px" }} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ==================== BUILDER VIEW ==================== */}
        {view === "builder" && draft && (
          <div className="space-y-5">
            {/* Quiz Details Card */}
            <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 sm:p-5 space-y-4">
              <h2 style={FONT_HEADLINE} className="text-[17px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                {draft.id ? "Edit CBT Quiz" : "New CBT Quiz / Online Homework"}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className={LABEL_CLS}>Quiz Title *</label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="e.g. Week 4 Fractions CBT Test"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Class *</label>
                  <select
                    value={draft.class_id}
                    onChange={(e) => setDraft({ ...draft, class_id: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="">Select class...</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>Subject *</label>
                  <input
                    list="cbt-subject-list"
                    value={draft.subject}
                    onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                    placeholder="e.g. Mathematics"
                    className={INPUT_CLS}
                  />
                  <datalist id="cbt-subject-list">
                    {subjects.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className={LABEL_CLS}>Quiz Type</label>
                  <select
                    value={draft.quiz_type}
                    onChange={(e) => setDraft({ ...draft, quiz_type: e.target.value })}
                    className={INPUT_CLS}
                  >
                    {QUIZ_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>Term</label>
                  <select
                    value={draft.term}
                    onChange={(e) => setDraft({ ...draft, term: e.target.value })}
                    className={INPUT_CLS}
                  >
                    {TERMS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>Time Limit (Minutes, 0 = Untimed)</label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={draft.time_limit_minutes}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        time_limit_minutes: e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                    onBlur={(e) => {
                      if (e.target.value === "") setDraft({ ...draft, time_limit_minutes: 0 });
                    }}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Due Date (Optional)</label>
                  <input
                    type="date"
                    value={draft.due_date}
                    onChange={(e) => setDraft({ ...draft, due_date: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Default Gradebook CA Target</label>
                  <select
                    value={draft.ca_target}
                    onChange={(e) => setDraft({ ...draft, ca_target: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="none">Practice only (No CA sync)</option>
                    <option value="ca1">CA1 (max {gradingWeights.ca1} marks)</option>
                    <option value="ca2">CA2 (max {gradingWeights.ca2} marks)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={LABEL_CLS}>Instructions for Students</label>
                <textarea
                  rows={2}
                  value={draft.instructions}
                  onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-[13px] text-[#191B23] dark:text-[#E1E2ED] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.show_answers_after}
                    onChange={(e) => setDraft({ ...draft, show_answers_after: e.target.checked })}
                    className="w-4 h-4 accent-[#0A52D4]"
                  />
                  Show correct answers & explanations after submission
                </label>
                <label className="inline-flex items-center gap-2 text-[13px] text-[#191B23] dark:text-[#E1E2ED] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.allow_retake}
                    onChange={(e) => setDraft({ ...draft, allow_retake: e.target.checked })}
                    className="w-4 h-4 accent-[#0A52D4]"
                  />
                  Allow students to retake quiz
                </label>
              </div>
            </div>

            {/* AI Question Generator Panel */}
            <div className="bg-[#F3F3FE] dark:bg-[#191B23] border-2 border-[#0A52D4] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Icon name="auto_awesome" style={{ fontSize: "20px" }} className="text-[#0A52D4] dark:text-[#B4C5FF]" />
                  <h3 style={FONT_HEADLINE} className="text-[15px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                    AI Question Generator (Nigerian Curriculum)
                  </h3>
                </div>
                <span style={FONT_MONO} className="text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                  Uses 3 School AI Credits
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className={LABEL_CLS}>Topic to Generate Questions On</label>
                  <input
                    type="text"
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                    placeholder="e.g. Quadratic Equations, Photosynthesis, Parts of Speech..."
                    className="w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Questions</label>
                  <select
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                    className="w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] rounded-none"
                  >
                    <option value={5}>5 Questions</option>
                    <option value={10}>10 Questions</option>
                    <option value={15}>15 Questions</option>
                    <option value={20}>20 Questions</option>
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>Difficulty</label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value)}
                    className="w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] rounded-none"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard / Exam</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={generatingAi}
                onClick={handleGenerateAi}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] disabled:opacity-50 rounded-none"
              >
                <Icon name={generatingAi ? "hourglass_top" : "auto_awesome"} style={{ fontSize: "16px" }} />
                {generatingAi ? "Generating Questions..." : `Generate ${aiCount} MCQ Questions with AI`}
              </button>
            </div>

            {/* Questions Editor */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                  Questions ({draft.questions.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, questions: [...draft.questions, emptyQuestion()] })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-[12px] font-semibold border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] rounded-none"
                >
                  <Icon name="add" style={{ fontSize: "16px" }} />
                  Add Question
                </button>
              </div>

              {draft.questions.map((q, idx) => (
                <div
                  key={q.id || idx}
                  className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={FONT_MONO} className="text-[12px] font-bold text-[#0A52D4] dark:text-[#B4C5FF]">
                      QUESTION {idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] uppercase text-[#434654] dark:text-[#C3C6D7]">Marks:</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={q.marks ?? ""}
                        onChange={(e) =>
                          updateQuestion(idx, {
                            marks: e.target.value === "" ? "" : Number(e.target.value),
                          })
                        }
                        onBlur={(e) => {
                          if (!Number(e.target.value)) updateQuestion(idx, { marks: 1 });
                        }}
                        className="w-16 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2 py-1 text-[13px] text-center rounded-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        className="text-red-600 hover:text-red-700 p-1"
                        title="Remove question"
                      >
                        <Icon name="close" style={{ fontSize: "18px" }} />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={q.question}
                    onChange={(e) => updateQuestion(idx, { question: e.target.value })}
                    placeholder="Type the question text here..."
                    className={INPUT_CLS}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {["A", "B", "C", "D"].map((opt) => {
                      const isCorrect = q.correct_option === opt;
                      return (
                        <div
                          key={opt}
                          className={`flex items-center gap-2 border p-2 ${
                            isCorrect
                              ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20"
                              : "border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => updateQuestion(idx, { correct_option: opt })}
                            title="Mark as correct answer"
                            className={`w-7 h-7 shrink-0 text-[12px] font-bold flex items-center justify-center border ${
                              isCorrect
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] border-[#C3C6D7] dark:border-[#434654]"
                            }`}
                          >
                            {opt}
                          </button>
                          <input
                            type="text"
                            value={q.options?.[opt] || ""}
                            onChange={(e) => updateOption(idx, opt, e.target.value)}
                            placeholder={`Option ${opt}`}
                            className="flex-1 bg-transparent text-[13px] text-[#191B23] dark:text-[#E1E2ED] focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <input
                      type="text"
                      value={q.explanation || ""}
                      onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                      placeholder="Optional explanation shown to student after submission..."
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Save Actions */}
            <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setView("list")}
                className="px-4 py-2.5 text-[13px] font-semibold border border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7] rounded-none"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={savingQuiz}
                  onClick={() => handleSaveQuiz("draft")}
                  className="px-4 py-2.5 text-[13px] font-semibold border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] disabled:opacity-50 rounded-none"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={savingQuiz}
                  onClick={() => handleSaveQuiz("published")}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] disabled:opacity-50 rounded-none"
                >
                  <Icon name="publish" style={{ fontSize: "16px" }} />
                  {savingQuiz ? "Saving..." : "Publish to Class"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== RESULTS & CA SYNC VIEW ==================== */}
        {view === "results" && (
          <div className="space-y-4">
            {resultsLoading || !resultsData ? (
              <PageSkeleton />
            ) : (
              <>
                <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                      {resultsData.quiz.subject} · {resultsData.quiz.class_name}
                    </p>
                    <h2 style={FONT_HEADLINE} className="text-[20px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                      {resultsData.quiz.title}
                    </h2>
                  </div>

                  {/* 1-Click Sync to CA Gradebook */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={syncCaField}
                      onChange={(e) => setSyncCaField(e.target.value)}
                      className="min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] rounded-none"
                    >
                      <option value="ca1">Sync to CA1 (/{gradingWeights.ca1})</option>
                      <option value="ca2">Sync to CA2 (/{gradingWeights.ca2})</option>
                    </select>
                    <button
                      type="button"
                      disabled={syncingCa || resultsData.summary.submitted_count === 0}
                      onClick={handleSyncToCa}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] disabled:opacity-50 rounded-none"
                    >
                      <Icon name="sync" style={{ fontSize: "16px" }} />
                      {syncingCa ? "Syncing..." : "Sync Scores to Gradebook"}
                    </button>
                  </div>
                </div>

                {/* Summary Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { label: "Submitted", value: `${resultsData.summary.submitted_count}/${resultsData.summary.total_students}` },
                    { label: "Pending", value: resultsData.summary.pending_count },
                    { label: "Class Average", value: `${resultsData.summary.avg_percentage}%` },
                    { label: "Highest Score", value: `${resultsData.summary.highest_percentage}%` },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-3.5"
                    >
                      <div className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                        {s.label}
                      </div>
                      <div style={FONT_MONO} className="text-[20px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-1">
                        {s.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Student Results Table */}
                <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                        <th className="px-4 py-3 text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Student
                        </th>
                        <th className="px-4 py-3 text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Status
                        </th>
                        <th className="px-4 py-3 text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Score
                        </th>
                        <th className="px-4 py-3 text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Time
                        </th>
                        <th className="px-4 py-3 text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Gradebook Sync
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C3C6D7]/60 dark:divide-[#434654]">
                      {resultsData.rows.map((row) => {
                        const sub = row.submission;
                        return (
                          <tr key={row.student_id} className="text-[13px]">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                                {row.student_name}
                              </div>
                              {row.admission_number && (
                                <div style={FONT_MONO} className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                                  {row.admission_number}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {sub ? (
                                <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  Submitted
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                  Pending
                                </span>
                              )}
                            </td>
                            <td style={FONT_MONO} className="px-4 py-3 font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                              {sub ? `${sub.score}/${sub.total_marks} (${sub.percentage}%)` : "—"}
                            </td>
                            <td style={FONT_MONO} className="px-4 py-3 text-[#434654] dark:text-[#C3C6D7]">
                              {sub ? formatDuration(sub.duration_seconds) : "—"}
                            </td>
                            <td className="px-4 py-3">
                              {sub?.synced_to_grade ? (
                                <span className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  ✓ {String(sub.synced_ca_field || "").toUpperCase()} ({sub.synced_ca_score})
                                </span>
                              ) : sub ? (
                                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Not synced</span>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <ConfirmDeleteDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete CBT Quiz"
        description={`Delete "${deleteTarget?.title || "this quiz"}" and all its student submissions? This cannot be undone.`}
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </div>
  );
}
