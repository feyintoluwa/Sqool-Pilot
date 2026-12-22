import { useState, useEffect, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import {
  printLessonNote,
  printTextbookGuide,
  printQuestionPaper,
} from "@/lib/teachingPrint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";
const SELECT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 py-2 text-[13px] leading-[18px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const DEFAULT_CLASSES = [
  "Nursery 1",
  "Nursery 2",
  "Primary 1",
  "Primary 2",
  "Primary 3",
  "Primary 4",
  "Primary 5",
  "Primary 6",
  "JSS 1",
  "JSS 2",
  "JSS 3",
  "SS 1",
  "SS 2",
  "SS 3",
];

const TERMS = [
  { value: "term_1", label: "First Term" },
  { value: "term_2", label: "Second Term" },
  { value: "term_3", label: "Third Term" },
];

const TABS = [
  { key: "topics", label: "Find Topics", icon: "menu_book" },
  { key: "textbook", label: "Textbook Guide", icon: "auto_stories" },
  { key: "lesson_note", label: "Lesson Notes", icon: "edit_note" },
  { key: "questions", label: "Questions", icon: "quiz" },
  { key: "ask_ai", label: "Ask AI", icon: "chat" },
  { key: "library", label: "My Library", icon: "folder" },
  { key: "usage", label: "Usage", icon: "history" },
];

const newIdemKey = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

export default function TeacherAiAssistant() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { school, teacher } = useSchoolContext();
  const schoolId = school?.id || teacher?.school_id;
  const { getLimit } = useSubscription(schoolId);
  const maxAiQuestions = getLimit("aiQuestionsMax") || 10;
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState("topics");
  const [walletInfo, setWalletInfo] = useState(null);
  const [allowanceInfo, setAllowanceInfo] = useState(null);
  const [pricingMap, setPricingMap] = useState({});
  const [usageHistory, setUsageHistory] = useState([]);
  const [askQuestion, setAskQuestion] = useState("");
  const [askResult, setAskResult] = useState(null);
  const [simplifyResult, setSimplifyResult] = useState(null);
  const [remainingToday, setRemainingToday] = useState(null);
  const [limitToday, setLimitToday] = useState(15);

  // Shared context inputs
  const { currentTermValue } = useSchoolContext();
  const [classLevel, setClassLevel] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [term, setTerm] = useState("term_1");
  const [termSynced, setTermSynced] = useState(false);

  useEffect(() => {
    if (!termSynced && currentTermValue) {
      setTerm(currentTermValue);
      setTermSynced(true);
    }
  }, [currentTermValue, termSynced]);
  const [topic, setTopic] = useState("");
  const [subtopic, setSubtopic] = useState("");
  const [week, setWeek] = useState(1);

  // Tool-specific options
  const [duration, setDuration] = useState("40 minutes");
  const [notesFocus, setNotesFocus] = useState("");
  const [questionType, setQuestionType] = useState("mixed");
  const [questionCount, setQuestionCount] = useState(10);
  const [difficulty, setDifficulty] = useState("medium");
  const [examStyle, setExamStyle] = useState("class_test");
  const [questionFocus, setQuestionFocus] = useState("");
  const [showAnswers, setShowAnswers] = useState(true);

  // Results state
  const [topicsResult, setTopicsResult] = useState(null);
  const [topicsCached, setTopicsCached] = useState(false);
  const [savedSchemes, setSavedSchemes] = useState([]);
  const [checkingTopicsCache, setCheckingTopicsCache] = useState(false);
  const [guideResult, setGuideResult] = useState(null);
  const [guideCached, setGuideCached] = useState(false);
  const [noteResult, setNoteResult] = useState(null);
  const [noteSavedId, setNoteSavedId] = useState(null);
  const [editingNote, setEditingNote] = useState(false);
  const [questionsResult, setQuestionsResult] = useState(null);
  const [questionsSavedId, setQuestionsSavedId] = useState(null);
  const [guideSavedId, setGuideSavedId] = useState(null);
  const [libraryFilter, setLibraryFilter] = useState("all");

  // Load school's classes & subjects to offer smart defaults
  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }).then(toArray),
    enabled: !!schoolId,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects", schoolId],
    queryFn: () => base44.entities.Subject.filter({ school_id: schoolId }).then(toArray),
    enabled: !!schoolId,
  });

  const { data: libraryData = [], isLoading: libraryLoading } = useQuery({
    queryKey: ["teaching-resources", schoolId],
    queryFn: async () => {
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "list_resources",
        school_id: schoolId,
      });
      return res?.data?.resources || [];
    },
    enabled: !!schoolId,
  });

  const loadWalletSummary = () => {
    if (!schoolId) return;
    base44.functions
      .invoke("teacherAiAssistant", { action: "wallet_summary", school_id: schoolId })
      .then((res) => {
        const d = res?.data || res;
        if (d?.wallet) setWalletInfo(d.wallet);
        if (d?.allowance) {
          setAllowanceInfo(d.allowance);
          setRemainingToday(d.allowance.daily_remaining);
          setLimitToday(d.allowance.daily_limit);
        }
        if (d?.pricing) setPricingMap(d.pricing);
        if (Array.isArray(d?.history)) setUsageHistory(d.history);
      })
      .catch(() => {});
  };

  const loadSavedSchemes = () => {
    if (!schoolId) return;
    base44.functions
      .invoke("teacherAiAssistant", { action: "list_saved_topics", school_id: schoolId })
      .then((res) => {
        const list = res?.data?.saved || res?.saved || [];
        if (Array.isArray(list)) setSavedSchemes(list);
      })
      .catch(() => {});
  };

  // Load wallet, pricing, quota & saved schemes once
  useEffect(() => {
    loadWalletSummary();
    loadSavedSchemes();
  }, [schoolId]);

  // Automatically display an already-saved Scheme of Work when class/subject/term changes (0 credits)
  useEffect(() => {
    if (activeTab !== "topics" || !schoolId || !classLevel.trim() || !subjectName.trim()) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setCheckingTopicsCache(true);
      base44.functions
        .invoke("teacherAiAssistant", {
          action: "check_topics_cache",
          school_id: schoolId,
          class_level: classLevel.trim(),
          subject_name: subjectName.trim(),
          term,
        })
        .then((res) => {
          if (cancelled) return;
          const d = res?.data || res;
          if (d?.cached && d?.data?.weeks?.length > 0) {
            setTopicsResult(d.data);
            setTopicsCached(true);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setCheckingTopicsCache(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, schoolId, classLevel, subjectName, term]);

  const classOptions = useMemo(() => {
    const names = classes.map((c) => c.name).filter(Boolean);
    const merged = [...new Set([...names, ...DEFAULT_CLASSES])];
    return merged;
  }, [classes]);

  const subjectOptions = useMemo(() => {
    const names = subjects.map((s) => s.name).filter(Boolean);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }, [subjects]);

  // Pre-fill default class/subject for teacher convenience
  useEffect(() => {
    if (!classLevel && classes.length > 0) {
      const mine = classes.find(
        (c) =>
          teacher?.id &&
          (c.teacher_id === teacher.id ||
            (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacher.id)))
      );
      setClassLevel(mine?.name || classes[0].name || "JSS 1");
    }
  }, [classes, teacher, classLevel]);

  useEffect(() => {
    if (!subjectName && teacher?.subject) {
      setSubjectName(String(teacher.subject).split(",")[0].trim());
    }
  }, [teacher, subjectName]);

  const costOf = (key, fallback = 1) =>
    typeof pricingMap?.[key]?.credit_cost === "number" ? pricingMap[key].credit_cost : fallback;

  const confirmExpensive = (label, cost) => {
    if (cost >= 10) {
      return window.confirm(
        `${label} will use up to ${cost} AI credits from your school's wallet (0 credits if already cached). Continue?`
      );
    }
    return true;
  };

  const updateQuota = (data) => {
    if (typeof data?.wallet_available === "number") {
      setWalletInfo((w) => (w ? { ...w, available_credits: data.wallet_available } : { available_credits: data.wallet_available }));
    }
    if (data?.allowance) {
      setAllowanceInfo(data.allowance);
      setRemainingToday(data.allowance.daily_remaining);
      setLimitToday(data.allowance.daily_limit);
    } else if (typeof data?.remaining_today === "number") {
      setRemainingToday(data.remaining_today);
    }
    if (data?.credits_charged > 0) {
      loadWalletSummary();
    }
  };

  const askMutation = useMutation({
    mutationFn: async () => {
      if (!askQuestion.trim()) throw new Error("Enter a question first.");
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "ask_ai",
        school_id: schoolId,
        class_level: classLevel.trim(),
        subject_name: subjectName.trim(),
        question: askQuestion.trim(),
        idempotency_key: newIdemKey("ask"),
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (d) => {
      setAskResult(d.data);
      updateQuota(d);
      toast.success(`Answer ready (${d.credits_charged || 1} cr)`);
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || "Could not answer question."),
  });

  const simplifyMutation = useMutation({
    mutationFn: async (text) => {
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "simplify_explanation",
        school_id: schoolId,
        class_level: classLevel.trim(),
        topic: topic.trim(),
        text: String(text || "").slice(0, 2000),
        idempotency_key: newIdemKey("simp"),
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (d) => {
      setSimplifyResult(d.data);
      updateQuota(d);
      toast.success(`Simplified explanation ready (${d.credits_charged || 1} cr)`);
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || "Could not simplify explanation."),
  });

  // ── AI Mutations ──────────────────────────────────────────────────────────
  const topicsMutation = useMutation({
    mutationFn: async (refresh = false) => {
      if (!classLevel.trim() || !subjectName.trim()) {
        throw new Error("Select or enter both a class level and a subject.");
      }
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "list_topics",
        school_id: schoolId,
        class_level: classLevel.trim(),
        subject_name: subjectName.trim(),
        term,
        refresh,
        idempotency_key: newIdemKey("topics"),
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (d) => {
      setTopicsResult(d.data);
      setTopicsCached(Boolean(d.cached));
      updateQuota(d);
      if (!d.cached) loadSavedSchemes();
      toast.success(
        d.cached
          ? "Loaded saved scheme of work (0 credits)"
          : "Scheme of work generated & saved for future reuse"
      );
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || "Could not load topics."),
  });

  const guideMutation = useMutation({
    mutationFn: async ({ topicOverride, mode = "explain_topic", refresh = false } = {}) => {
      const t = (topicOverride || topic).trim();
      if (!classLevel.trim() || !subjectName.trim() || !t) {
        throw new Error("Enter class level, subject, and topic.");
      }
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: mode,
        school_id: schoolId,
        class_level: classLevel.trim(),
        subject_name: subjectName.trim(),
        topic: t,
        refresh,
        idempotency_key: newIdemKey(mode),
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (d) => {
      setGuideResult(d.data);
      setGuideCached(Boolean(d.cached));
      setGuideSavedId(null);
      updateQuota(d);
      toast.success(d.cached ? "Loaded textbook guide from cache" : "Textbook guide ready");
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || "Could not explain topic."),
  });

  const lessonNoteMutation = useMutation({
    mutationFn: async ({ topicOverride, subtopicOverride, weekOverride } = {}) => {
      const t = (topicOverride || topic).trim();
      if (!classLevel.trim() || !subjectName.trim() || !t) {
        throw new Error("Enter class level, subject, and topic.");
      }
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "generate_lesson_note",
        school_id: schoolId,
        class_level: classLevel.trim(),
        subject_name: subjectName.trim(),
        term,
        week: weekOverride || week,
        topic: t,
        subtopic: (subtopicOverride ?? subtopic).trim(),
        duration,
        notes_focus: notesFocus.trim(),
        idempotency_key: newIdemKey("note"),
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (d) => {
      setNoteResult(d.data);
      setNoteSavedId(null);
      setEditingNote(false);
      updateQuota(d);
      toast.success("Lesson note generated");
    },
    onError: (e) =>
      toast.error(e?.response?.data?.error || e?.message || "Could not generate lesson note."),
  });

  const questionsMutation = useMutation({
    mutationFn: async ({ topicOverride } = {}) => {
      const t = (topicOverride || topic).trim();
      if (!classLevel.trim() || !subjectName.trim() || !t) {
        throw new Error("Enter class level, subject, and topic.");
      }
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "generate_questions",
        school_id: schoolId,
        class_level: classLevel.trim(),
        subject_name: subjectName.trim(),
        topic: t,
        question_type: questionType,
        count: questionCount,
        difficulty,
        exam_style: examStyle,
        extra_focus: questionFocus.trim(),
        idempotency_key: newIdemKey("qset"),
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (d) => {
      setQuestionsResult(d.data);
      setQuestionsSavedId(null);
      updateQuota(d);
      toast.success("Questions generated");
    },
    onError: (e) =>
      toast.error(e?.response?.data?.error || e?.message || "Could not generate questions."),
  });

  const saveMutation = useMutation({
    mutationFn: async ({ resource_type, title, content, id, share = false }) => {
      const matchedClass = classes.find((c) => c.name === classLevel);
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "save_resource",
        school_id: schoolId,
        id: id || undefined,
        class_id: matchedClass?.id || "",
        class_name: classLevel.trim(),
        subject_name: subjectName.trim(),
        term,
        week: Number(week) || 1,
        resource_type,
        topic: topic.trim() || title,
        title,
        content,
        is_shared_with_school: share,
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return { resource_type, resource: data.resource };
    },
    onSuccess: ({ resource_type, resource }) => {
      qc.invalidateQueries({ queryKey: ["teaching-resources", schoolId] });
      if (resource_type === "lesson_note") setNoteSavedId(resource?.id || null);
      if (resource_type === "textbook_guide") setGuideSavedId(resource?.id || null);
      if (resource_type === "questions") setQuestionsSavedId(resource?.id || null);
      toast.success("Saved to My Library");
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || "Could not save resource."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const res = await base44.functions.invoke("teacherAiAssistant", {
        action: "delete_resource",
        school_id: schoolId,
        id,
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return id;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teaching-resources", schoolId] });
      toast.success("Removed from library");
    },
    onError: (e) => toast.error(e?.message || "Could not delete resource."),
  });

  // Jump from a discovered curriculum topic straight into any tool
  const launchFromTopic = (wk, targetTab) => {
    const t = wk.topic;
    const sub = Array.isArray(wk.subtopics) ? wk.subtopics.join(", ") : "";
    setTopic(t);
    setSubtopic(sub);
    setWeek(wk.week || 1);
    setActiveTab(targetTab);
    if (targetTab === "textbook") {
      guideMutation.mutate({ topicOverride: t });
    } else if (targetTab === "lesson_note") {
      lessonNoteMutation.mutate({
        topicOverride: t,
        subtopicOverride: sub,
        weekOverride: wk.week || 1,
      });
    } else if (targetTab === "questions") {
      questionsMutation.mutate({ topicOverride: t });
    }
  };

  const openSavedResource = (res) => {
    setClassLevel(res.class_name || classLevel);
    setSubjectName(res.subject_name || subjectName);
    setTerm(res.term || "term_1");
    setWeek(res.week || 1);
    setTopic(res.topic || "");
    if (res.resource_type === "textbook_guide") {
      setGuideResult(res.content);
      setGuideSavedId(res.id);
      setGuideCached(false);
      setActiveTab("textbook");
    } else if (res.resource_type === "lesson_note") {
      setNoteResult(res.content);
      setNoteSavedId(res.id);
      setEditingNote(false);
      setActiveTab("lesson_note");
    } else if (res.resource_type === "questions") {
      setQuestionsResult(res.content);
      setQuestionsSavedId(res.id);
      setActiveTab("questions");
    }
  };

  const copyPlainText = (text, label = "Copied to clipboard") => {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(label))
      .catch(() => toast.error("Could not copy text."));
  };

  const filteredLibrary = useMemo(() => {
    if (libraryFilter === "all") return libraryData;
    return libraryData.filter((r) => r.resource_type === libraryFilter);
  }, [libraryData, libraryFilter]);

  const meta = { classLevel, subjectName, term, week, topic };

  return (
    <div
      style={FONT_BODY}
      className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-10"
    >
      {/* Royal Blue Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-5 flex flex-col gap-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95 truncate">
              {school?.name || "SQOOL PILOT"}
            </span>
            <span className="text-[14px] leading-[20px] text-white/90">Faculty · Teaching AI</span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {walletInfo && (
              <span
                style={FONT_MONO}
                className="px-2 py-1 border border-white/40 bg-[#003CA4] text-white text-[11px] leading-[14px] font-semibold rounded-none tabular-nums"
                title="School AI credits available"
              >
                School: {walletInfo.available_credits} cr
              </span>
            )}
            {remainingToday !== null && (
              <span
                style={FONT_MONO}
                className="px-2 py-1 border border-white/40 bg-[#003CA4] text-white text-[11px] leading-[14px] font-semibold rounded-none tabular-nums"
                title="Your personal daily AI allowance remaining"
              >
                Today: {remainingToday}/{limitToday} cr
              </span>
            )}
            <button
              type="button"
              onClick={() => outletCtx.openSidebar?.()}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4]"
            >
              <Icon name="menu" style={{ fontSize: "20px" }} />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <h1
            style={FONT_HEADLINE}
            className="text-[26px] lg:text-[32px] leading-[32px] lg:leading-[38px] tracking-[-0.25px] font-bold text-white"
          >
            AI Teaching Assistant
          </h1>
          <p className="text-[13px] leading-[18px] text-white/90">
            NERDC/WAEC-aligned topics, textbook-style explanations, lesson notes &amp; exam questions.
          </p>
        </div>
      </header>

      {/* Sticky Navigation Tabs */}
      <nav
        aria-label="AI Teaching Assistant tools"
        className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] sticky top-0 z-10"
      >
        <div className="flex items-stretch overflow-x-auto no-scrollbar lg:px-4">
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-3.5 py-3 border-b-2 text-[13px] leading-[18px] whitespace-nowrap shrink-0 rounded-none inline-flex items-center gap-1.5 transition-colors duration-100 ${
                  active
                    ? "border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] bg-[#F3F3FE] dark:bg-[#282A32] font-semibold"
                    : "border-transparent text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white"
                }`}
              >
                <Icon name={t.icon} style={{ fontSize: "16px" }} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="flex-1 w-full max-w-5xl lg:px-6 lg:pt-4 flex flex-col gap-3">
        {/* Shared Class / Subject / Term Selector (shown on generator tabs) */}
        {activeTab !== "library" && activeTab !== "usage" && (
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="ai-class" className={LABEL_CLS}>
                  CLASS LEVEL *
                </label>
                <input
                  id="ai-class"
                  list="ai-class-list"
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  placeholder="e.g. SS 2, JSS 1, Primary 5"
                  className={INPUT_CLS}
                />
                <datalist id="ai-class-list">
                  {classOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ai-subject" className={LABEL_CLS}>
                  SUBJECT *
                </label>
                <input
                  id="ai-subject"
                  list="ai-subject-list"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="e.g. Biology, Mathematics"
                  className={INPUT_CLS}
                />
                <datalist id="ai-subject-list">
                  {subjectOptions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="ai-term" className={LABEL_CLS}>
                  TERM
                </label>
                <select
                  id="ai-term"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  className={SELECT_CLS}
                >
                  {TERMS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeTab !== "topics" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <label htmlFor="ai-topic" className={LABEL_CLS}>
                    TOPIC *
                  </label>
                  <input
                    id="ai-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Photosynthesis, Quadratic Equations, Demand and Supply"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="ai-week" className={LABEL_CLS}>
                    WEEK
                  </label>
                  <input
                    id="ai-week"
                    type="number"
                    min="1"
                    max="14"
                    value={week}
                    onChange={(e) => setWeek(e.target.value === "" ? "" : Number(e.target.value))}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (!v || v < 1) setWeek(1);
                      else if (v > 14) setWeek(14);
                    }}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── TAB 1: FIND TOPICS ─────────────────────────────────────────── */}
        {activeTab === "topics" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                {checkingTopicsCache
                  ? "Checking saved schemes of work…"
                  : "Every generated scheme is saved automatically — searching it again opens instantly at 0 credits."}
              </p>
              <button
                type="button"
                disabled={topicsMutation.isPending}
                onClick={() => {
                  if (!confirmExpensive("Generate Scheme of Work", costOf("scheme_of_work", 15))) return;
                  topicsMutation.mutate(false);
                }}
                className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                <Icon name="search" style={{ fontSize: "17px" }} />
                <span>
                  {topicsMutation.isPending
                    ? "Finding topics…"
                    : `Find topics (${costOf("scheme_of_work", 15)} cr · 0 if saved)`}
                </span>
              </button>
            </div>

            {savedSchemes.length > 0 && (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/60 dark:bg-[#191B23] p-2.5 flex flex-col gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
                  Saved schemes of work ({savedSchemes.length}) · Click to open free (0 cr)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {savedSchemes.slice(0, 12).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setClassLevel(sc.class_level);
                        setSubjectName(sc.subject_name);
                        setTerm(sc.term);
                      }}
                      className="px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[11px] font-semibold hover:border-[#0A52D4] hover:text-[#0A52D4] rounded-none"
                    >
                      {sc.class_level} · {sc.subject_name} ·{" "}
                      {sc.term === "term_2" ? "T2" : sc.term === "term_3" ? "T3" : "T1"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {topicsResult?.weeks?.length > 0 && (
              <div className="flex flex-col gap-2.5 pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
                <div className="flex items-center justify-between gap-2">
                  <span className={LABEL_CLS}>
                    {classLevel} · {subjectName} · {TERMS.find((t) => t.value === term)?.label}
                  </span>
                  <div className="flex items-center gap-2">
                    {topicsCached && (
                      <span className="px-2 py-0.5 bg-[#DCFCE7] text-[#14532D] text-[10px] font-semibold uppercase rounded-none">
                        Cached (0 credits)
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={topicsMutation.isPending}
                      onClick={() => {
                        if (!confirmExpensive("Regenerate Scheme of Work", costOf("scheme_of_work", 15))) return;
                        topicsMutation.mutate(true);
                      }}
                      className="text-[11px] font-semibold text-[#0A52D4] hover:underline"
                    >
                      Regenerate
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {topicsResult.weeks.map((wk) => (
                    <div
                      key={wk.week}
                      className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/60 dark:bg-[#191B23] p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            style={FONT_MONO}
                            className="px-1.5 py-0.5 bg-[#0A52D4] text-white text-[10px] font-semibold rounded-none"
                          >
                            WK {wk.week}
                          </span>
                          <p style={FONT_HEADLINE} className="text-[15px] font-semibold">
                            {wk.topic}
                          </p>
                        </div>
                        {Array.isArray(wk.subtopics) && wk.subtopics.length > 0 && (
                          <ul className="mt-2 list-disc list-inside text-[12px] text-[#434654] dark:text-[#C3C6D7] space-y-0.5">
                            {wk.subtopics.map((st, idx) => (
                              <li key={idx}>{st}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
                        <button
                          type="button"
                          onClick={() => launchFromTopic(wk, "textbook")}
                          className="px-2 py-1 border border-[#0A52D4] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[11px] font-semibold rounded-none hover:bg-[#DBE1FF]/30"
                        >
                          Explain
                        </button>
                        <button
                          type="button"
                          onClick={() => launchFromTopic(wk, "lesson_note")}
                          className="px-2 py-1 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none hover:bg-[#003CA4]"
                        >
                          Lesson note
                        </button>
                        <button
                          type="button"
                          onClick={() => launchFromTopic(wk, "questions")}
                          className="px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[11px] font-semibold rounded-none hover:bg-[#E7E7F2]"
                        >
                          Set questions
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── TAB 2: TEXTBOOK GUIDE ──────────────────────────────────────── */}
        {activeTab === "textbook" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Full textbook-style explanation with definitions, worked examples, board diagram
                guide, and exam pitfalls.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={guideMutation.isPending}
                  onClick={() => guideMutation.mutate({ mode: "explain_topic" })}
                  className="px-3.5 py-2 border border-[#0A52D4] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[13px] font-semibold rounded-none hover:bg-[#DBE1FF]/30 disabled:opacity-60"
                >
                  {guideMutation.isPending ? "Writing…" : `Explain (${costOf("explain_topic", 2)} cr)`}
                </button>
                <button
                  type="button"
                  disabled={guideMutation.isPending}
                  onClick={() => {
                    if (!confirmExpensive("Generate Full Textbook Chapter", costOf("textbook_chapter", 20))) return;
                    guideMutation.mutate({ mode: "textbook_chapter" });
                  }}
                  className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <Icon name="auto_stories" style={{ fontSize: "17px" }} />
                  <span>
                    {guideMutation.isPending
                      ? "Writing chapter…"
                      : `Full Chapter (${costOf("textbook_chapter", 20)} cr)`}
                  </span>
                </button>
              </div>
            </div>

            {guideResult && (
              <div className="space-y-4 pt-3 border-t border-[#C3C6D7] dark:border-[#434654]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                      {guideResult.title || topic}
                    </h2>
                    {guideCached && (
                      <span className="inline-block mt-1 px-2 py-0.5 bg-[#DCFCE7] text-[#14532D] text-[10px] font-semibold uppercase rounded-none">
                        Served from cache (0 credits)
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={saveMutation.isPending}
                      onClick={() =>
                        saveMutation.mutate({
                          id: guideSavedId,
                          resource_type: "textbook_guide",
                          title: guideResult.title || topic,
                          content: guideResult,
                        })
                      }
                      className="px-3 py-1.5 border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#DBE1FF]/30"
                    >
                      {guideSavedId ? "Saved ✓" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => printTextbookGuide(guideResult, meta, school)}
                      className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4]"
                    >
                      Print / PDF
                    </button>
                  </div>
                </div>

                {guideResult.overview && (
                  <div className="space-y-2">
                    <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 text-[14px] leading-[22px]">
                      {guideResult.overview}
                    </div>
                    <button
                      type="button"
                      disabled={simplifyMutation.isPending}
                      onClick={() => simplifyMutation.mutate(guideResult.overview)}
                      className="px-2.5 py-1 border border-[#C3C6D7] text-[11px] font-semibold text-[#0A52D4] rounded-none hover:border-[#0A52D4]"
                    >
                      {simplifyMutation.isPending
                        ? "Simplifying…"
                        : `Simplify explanation (${costOf("simplify_explanation", 1)} cr)`}
                    </button>
                    {simplifyResult && (
                      <div className="border border-[#15803D]/40 bg-[#DCFCE7]/40 dark:bg-[#14532D]/20 p-3 text-[13px] space-y-1">
                        <p className="font-semibold text-[#14532D] dark:text-[#86EFAC]">Simplified Version</p>
                        <p>{simplifyResult.simple_explanation}</p>
                        {simplifyResult.everyday_analogy && (
                          <p className="italic text-[12px]">Analogy: {simplifyResult.everyday_analogy}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {guideResult.key_terms?.length > 0 && (
                  <div>
                    <span className={LABEL_CLS}>KEY TERMS &amp; DEFINITIONS</span>
                    <div className="mt-1.5 border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                      {guideResult.key_terms.map((k, i) => (
                        <div key={i} className="p-2.5 text-[13px] grid grid-cols-1 sm:grid-cols-3 gap-1">
                          <span className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                            {k.term}
                          </span>
                          <span className="sm:col-span-2">{k.definition}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(guideResult.sections || []).map((s, i) => (
                  <div key={i} className="space-y-1.5">
                    <h3 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#0A52D4] dark:text-[#B4C5FF]">
                      {s.heading}
                    </h3>
                    <p className="text-[14px] leading-[22px] whitespace-pre-wrap">{s.explanation}</p>
                    {s.key_points?.length > 0 && (
                      <ul className="list-disc list-inside text-[13px] space-y-1 pl-1">
                        {s.key_points.map((pt, j) => (
                          <li key={j}>{pt}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}

                {guideResult.worked_examples?.length > 0 && (
                  <div className="space-y-2">
                    <span className={LABEL_CLS}>WORKED EXAMPLES</span>
                    {guideResult.worked_examples.map((ex, i) => (
                      <div
                        key={i}
                        className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 text-[13px] space-y-1.5"
                      >
                        <p className="font-semibold">{ex.title}</p>
                        <p>{ex.problem}</p>
                        {ex.steps?.length > 0 && (
                          <ol className="list-decimal list-inside space-y-0.5 pl-1">
                            {ex.steps.map((st, j) => (
                              <li key={j}>{st}</li>
                            ))}
                          </ol>
                        )}
                        <p className="font-semibold text-[#14532D] dark:text-[#86EFAC]">
                          Answer: {ex.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {guideResult.board_diagram_guide && (
                  <div className="border border-[#0A52D4]/40 bg-[#DBE1FF]/25 dark:bg-[#334477]/25 p-3 text-[13px]">
                    <span className={LABEL_CLS}>BOARD DIAGRAM / ILLUSTRATION GUIDE</span>
                    <p className="mt-1 whitespace-pre-wrap">{guideResult.board_diagram_guide}</p>
                  </div>
                )}

                {guideResult.exam_pitfalls?.length > 0 && (
                  <div className="border border-[#D97706] bg-[#FEF3C7]/60 dark:bg-[#78350F]/25 p-3 text-[13px]">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#78350F] dark:text-[#FDE68A]">
                      COMMON EXAM PITFALLS
                    </span>
                    <ul className="mt-1 list-disc list-inside space-y-0.5 text-[#78350F] dark:text-[#FDE68A]">
                      {guideResult.exam_pitfalls.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {guideResult.summary?.length > 0 && (
                  <div>
                    <span className={LABEL_CLS}>CHAPTER SUMMARY</span>
                    <ul className="mt-1 list-disc list-inside text-[13px] space-y-0.5">
                      {guideResult.summary.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ── TAB 3: LESSON NOTES ────────────────────────────────────────── */}
        {activeTab === "lesson_note" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="ln-subtopic" className={LABEL_CLS}>
                  SUB-TOPIC (OPTIONAL)
                </label>
                <input
                  id="ln-subtopic"
                  value={subtopic}
                  onChange={(e) => setSubtopic(e.target.value)}
                  placeholder="e.g. Light & dark reactions"
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="ln-duration" className={LABEL_CLS}>
                  DURATION
                </label>
                <select
                  id="ln-duration"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="35 minutes">35 minutes</option>
                  <option value="40 minutes">40 minutes</option>
                  <option value="45 minutes">45 minutes</option>
                  <option value="80 minutes (Double period)">80 minutes (Double period)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="ln-focus" className={LABEL_CLS}>
                  EXTRA FOCUS (OPTIONAL)
                </label>
                <input
                  id="ln-focus"
                  value={notesFocus}
                  onChange={(e) => setNotesFocus(e.target.value)}
                  placeholder="e.g. Keep language simple"
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <button
              type="button"
              disabled={lessonNoteMutation.isPending}
              onClick={() => lessonNoteMutation.mutate({})}
              className="w-full sm:w-auto sm:self-end px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              <Icon name="edit_note" style={{ fontSize: "17px" }} />
              <span>
                {lessonNoteMutation.isPending
                  ? "Generating lesson note…"
                  : `Generate lesson note (${costOf("lesson_note", 5)} cr)`}
              </span>
            </button>

            {noteResult && (
              <div className="space-y-4 pt-3 border-t border-[#C3C6D7] dark:border-[#434654]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 style={FONT_HEADLINE} className="text-[18px] font-bold">
                    {noteResult.topic || topic}
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingNote((v) => !v)}
                      className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold rounded-none"
                    >
                      {editingNote ? "Done editing" : "Edit note"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyPlainText(
                          `${noteResult.topic}\n\n${noteResult.board_note}\n\nEvaluation:\n${(
                            noteResult.evaluation_questions || []
                          ).join("\n")}\n\nAssignment:\n${noteResult.assignment || ""}`,
                          "Lesson note copied"
                        )
                      }
                      className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold rounded-none"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={saveMutation.isPending}
                      onClick={() =>
                        saveMutation.mutate({
                          id: noteSavedId,
                          resource_type: "lesson_note",
                          title: `Week ${noteResult.week || week}: ${noteResult.topic || topic}`,
                          content: noteResult,
                        })
                      }
                      className="px-3 py-1.5 border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none"
                    >
                      {noteSavedId ? "Saved ✓" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => printLessonNote(noteResult, meta, school)}
                      className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none"
                    >
                      Print / PDF
                    </button>
                  </div>
                </div>

                {/* Objectives */}
                <div>
                  <span className={LABEL_CLS}>BEHAVIORAL OBJECTIVES</span>
                  <ol className="mt-1 list-decimal list-inside text-[13px] space-y-0.5">
                    {(noteResult.behavioral_objectives || []).map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ol>
                </div>

                {/* Presentation steps */}
                {noteResult.presentation_steps?.length > 0 && (
                  <div>
                    <span className={LABEL_CLS}>PRESENTATION STEPS</span>
                    <div className="mt-1.5 border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                      {noteResult.presentation_steps.map((s, i) => (
                        <div key={i} className="p-2.5 grid grid-cols-1 md:grid-cols-5 gap-2 text-[12px]">
                          <div className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                            {s.step}
                            {s.timing ? ` (${s.timing})` : ""}
                          </div>
                          <div className="md:col-span-2">
                            <span className="text-[10px] uppercase font-semibold text-[#737686] block">
                              Teacher
                            </span>
                            {s.teacher_activity}
                          </div>
                          <div className="md:col-span-2">
                            <span className="text-[10px] uppercase font-semibold text-[#737686] block">
                              Students
                            </span>
                            {s.student_activity}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Chalkboard / Student Note */}
                <div>
                  <span className={LABEL_CLS}>CONTENT / CHALKBOARD NOTE</span>
                  {editingNote ? (
                    <textarea
                      rows={10}
                      value={noteResult.board_note || ""}
                      onChange={(e) =>
                        setNoteResult((n) => ({ ...n, board_note: e.target.value }))
                      }
                      className={`${INPUT_CLS} mt-1.5`}
                    />
                  ) : (
                    <div className="mt-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 text-[13px] leading-[21px] whitespace-pre-wrap">
                      {noteResult.board_note}
                    </div>
                  )}
                </div>

                {/* Evaluation */}
                <div>
                  <span className={LABEL_CLS}>EVALUATION QUESTIONS</span>
                  <ol className="mt-1 list-decimal list-inside text-[13px] space-y-0.5">
                    {(noteResult.evaluation_questions || []).map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ol>
                </div>

                {/* Assignment */}
                <div>
                  <span className={LABEL_CLS}>ASSIGNMENT</span>
                  {editingNote ? (
                    <textarea
                      rows={3}
                      value={noteResult.assignment || ""}
                      onChange={(e) =>
                        setNoteResult((n) => ({ ...n, assignment: e.target.value }))
                      }
                      className={`${INPUT_CLS} mt-1`}
                    />
                  ) : (
                    <p className="mt-1 text-[13px] whitespace-pre-wrap">{noteResult.assignment}</p>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── TAB 4: QUESTION GENERATOR ──────────────────────────────────── */}
        {activeTab === "questions" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="q-type" className={LABEL_CLS}>
                  TYPE
                </label>
                <select
                  id="q-type"
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="mixed">Mixed</option>
                  <option value="mcq">Objective (A–D)</option>
                  <option value="fill_blank">Fill in the blank</option>
                  <option value="theory">Theory / Essay</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="q-count" className={LABEL_CLS}>
                  COUNT (MAX {maxAiQuestions})
                </label>
                <input
                  id="q-count"
                  type="number"
                  min="3"
                  max={maxAiQuestions}
                  value={questionCount === "" ? "" : Math.min(questionCount, maxAiQuestions)}
                  onChange={(e) =>
                    setQuestionCount(e.target.value === "" ? "" : Number(e.target.value))
                  }
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    setQuestionCount(Math.min(Math.max(v || 3, 3), maxAiQuestions));
                  }}
                  style={FONT_MONO}
                  className={INPUT_CLS}
                />
                {maxAiQuestions < 50 && (
                  <span className="text-[10px] text-muted-foreground">
                    Up to 50 questions per set on Pro &amp; Max plans.
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="q-diff" className={LABEL_CLS}>
                  DIFFICULTY
                </label>
                <select
                  id="q-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="q-style" className={LABEL_CLS}>
                  EXAM STYLE
                </label>
                <select
                  id="q-style"
                  value={examStyle}
                  onChange={(e) => setExamStyle(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="class_test">Class Test / CA</option>
                  <option value="bece">BECE (JSS)</option>
                  <option value="waec_neco">WAEC / NECO (SS)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                value={questionFocus}
                onChange={(e) => setQuestionFocus(e.target.value)}
                placeholder="Optional focus (e.g. include word problems or calculations)"
                className={`${INPUT_CLS} flex-1`}
              />
              <button
                type="button"
                disabled={questionsMutation.isPending}
                onClick={() => {
                  const qCost = questionCount > 20 ? costOf("questions_50", 12) : costOf("questions_10", 3);
                  if (!confirmExpensive(`Generate ${questionCount} Questions`, qCost)) return;
                  questionsMutation.mutate({});
                }}
                className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Icon name="quiz" style={{ fontSize: "17px" }} />
                <span>
                  {questionsMutation.isPending
                    ? "Setting questions…"
                    : `Generate (${questionCount > 20 ? costOf("questions_50", 12) : costOf("questions_10", 3)} cr)`}
                </span>
              </button>
            </div>

            {questionsResult && (
              <div className="space-y-4 pt-3 border-t border-[#C3C6D7] dark:border-[#434654]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 style={FONT_HEADLINE} className="text-[18px] font-bold">
                      {questionsResult.title || topic}
                    </h2>
                    {questionsResult.instructions && (
                      <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                        {questionsResult.instructions}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAnswers((v) => !v)}
                      className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold rounded-none"
                    >
                      {showAnswers ? "Hide answers" : "Show answers"}
                    </button>
                    <button
                      type="button"
                      disabled={saveMutation.isPending}
                      onClick={() =>
                        saveMutation.mutate({
                          id: questionsSavedId,
                          resource_type: "questions",
                          title: questionsResult.title || topic,
                          content: questionsResult,
                        })
                      }
                      className="px-3 py-1.5 border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none"
                    >
                      {questionsSavedId ? "Saved ✓" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => printQuestionPaper(questionsResult, meta, school, false)}
                      className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none"
                    >
                      Student PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => printQuestionPaper(questionsResult, meta, school, true)}
                      className="px-3 py-1.5 border border-[#14532D] bg-[#DCFCE7] text-[#14532D] text-[12px] font-semibold rounded-none"
                    >
                      Marking Scheme PDF
                    </button>
                  </div>
                </div>

                {questionsResult.objective?.length > 0 && (
                  <div className="space-y-2">
                    <span className={LABEL_CLS}>SECTION A: OBJECTIVE</span>
                    {questionsResult.objective.map((q, i) => (
                      <div
                        key={i}
                        className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/60 dark:bg-[#191B23] p-3 text-[13px] space-y-1.5"
                      >
                        <p className="font-semibold">
                          {i + 1}. {q.question}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[12px] pl-3">
                          {["A", "B", "C", "D"].map((letter) => (
                            <p key={letter}>
                              <strong className="mr-1">{letter}.</strong>
                              {q.options?.[letter] || ""}
                            </p>
                          ))}
                        </div>
                        {showAnswers && (
                          <p className="text-[12px] text-[#14532D] dark:text-[#86EFAC] pt-1 border-t border-[#C3C6D7]/60">
                            <strong>Answer: {q.correct_option}</strong>
                            {q.explanation ? ` — ${q.explanation}` : ""}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {questionsResult.fill_in_blank?.length > 0 && (
                  <div className="space-y-2">
                    <span className={LABEL_CLS}>SECTION B: FILL IN THE BLANK</span>
                    {questionsResult.fill_in_blank.map((q, i) => (
                      <div
                        key={i}
                        className="border border-[#C3C6D7] dark:border-[#434654] p-2.5 text-[13px]"
                      >
                        <p>
                          <strong>{i + 1}.</strong> {q.question}
                        </p>
                        {showAnswers && (
                          <p className="text-[12px] text-[#14532D] dark:text-[#86EFAC] mt-1">
                            <strong>Answer:</strong> {q.answer}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {questionsResult.theory?.length > 0 && (
                  <div className="space-y-2">
                    <span className={LABEL_CLS}>SECTION C: THEORY / ESSAY</span>
                    {questionsResult.theory.map((q, i) => (
                      <div
                        key={i}
                        className="border border-[#C3C6D7] dark:border-[#434654] p-3 text-[13px] space-y-1.5"
                      >
                        <p className="font-semibold">
                          {i + 1}. {q.question}
                          {q.marks ? (
                            <span style={FONT_MONO} className="ml-2 text-[11px] text-[#434654]">
                              ({q.marks} marks)
                            </span>
                          ) : null}
                        </p>
                        {showAnswers && (
                          <div className="text-[12px] text-[#14532D] dark:text-[#86EFAC] bg-[#DCFCE7]/40 dark:bg-[#14532D]/20 p-2 whitespace-pre-wrap">
                            <strong>Model Answer:</strong> {q.model_answer}
                            {q.marking_points?.length > 0 && (
                              <ul className="list-disc list-inside mt-1">
                                {q.marking_points.map((pt, j) => (
                                  <li key={j}>{pt}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ── TAB: ASK AI TEACHER (1 credit) ─────────────────────────────── */}
        {activeTab === "ask_ai" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <span className={LABEL_CLS}>ASK AI TEACHER</span>
            <textarea
              rows={3}
              value={askQuestion}
              onChange={(e) => setAskQuestion(e.target.value)}
              placeholder="Ask any teaching, classroom, or subject question..."
              className={INPUT_CLS}
            />
            <button
              type="button"
              disabled={askMutation.isPending || !askQuestion.trim()}
              onClick={() => askMutation.mutate()}
              className="self-end px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
            >
              {askMutation.isPending ? "Thinking…" : `Ask AI (${costOf("ask_ai", 1)} cr)`}
            </button>
            {askResult && (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-4 space-y-2 text-[14px]">
                <p className="whitespace-pre-wrap leading-[22px]">{askResult.answer}</p>
                {askResult.key_points?.length > 0 && (
                  <ul className="list-disc list-inside text-[13px] space-y-0.5">
                    {askResult.key_points.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                )}
                {askResult.classroom_tip && (
                  <p className="text-[12px] text-[#0A52D4] dark:text-[#B4C5FF] font-semibold pt-1">
                    Classroom tip: {askResult.classroom_tip}
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* ── TAB: PERSONAL USAGE HISTORY ────────────────────────────────── */}
        {activeTab === "usage" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                <span className={LABEL_CLS}>SCHOOL AVAILABLE</span>
                <p style={FONT_MONO} className="text-lg font-bold mt-0.5">
                  {walletInfo?.available_credits ?? "—"} cr
                </p>
              </div>
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                <span className={LABEL_CLS}>MY DAILY LEFT</span>
                <p style={FONT_MONO} className="text-lg font-bold mt-0.5">
                  {allowanceInfo ? `${allowanceInfo.daily_remaining}/${allowanceInfo.daily_limit} cr` : "—"}
                </p>
              </div>
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                <span className={LABEL_CLS}>MY MONTHLY LEFT</span>
                <p style={FONT_MONO} className="text-lg font-bold mt-0.5">
                  {allowanceInfo ? `${allowanceInfo.monthly_remaining}/${allowanceInfo.monthly_limit} cr` : "—"}
                </p>
              </div>
            </div>

            <span className={`${LABEL_CLS} block pt-2`}>MY RECENT AI USAGE</span>
            {usageHistory.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No AI credit transactions yet.</p>
            ) : (
              <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 text-[12px]">
                {usageHistory.map((tx) => (
                  <li key={tx.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{tx.note || tx.feature_label}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {tx.date_key || ""} · {tx.status}
                      </p>
                    </div>
                    <span
                      style={FONT_MONO}
                      className={`font-semibold shrink-0 ${
                        tx.status === "released" ? "text-muted-foreground line-through" : "text-[#0A52D4]"
                      }`}
                    >
                      {tx.credits} cr
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* ── TAB 5: MY LIBRARY ──────────────────────────────────────────── */}
        {activeTab === "library" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={LABEL_CLS}>SAVED TEACHING RESOURCES</span>
              <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654]">
                {[
                  { k: "all", label: "All" },
                  { k: "lesson_note", label: "Notes" },
                  { k: "textbook_guide", label: "Guides" },
                  { k: "questions", label: "Questions" },
                ].map((f, idx) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() => setLibraryFilter(f.k)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-none ${
                      idx > 0 ? "border-l border-[#C3C6D7] dark:border-[#434654]" : ""
                    } ${
                      libraryFilter === f.k
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {libraryLoading ? (
              <div className="py-10 text-center text-[13px] text-[#434654]">Loading library…</div>
            ) : filteredLibrary.length === 0 ? (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                No saved resources yet. Generate a textbook guide, lesson note, or question set and
                click <strong>Save</strong> to keep it here for reuse.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredLibrary.map((r) => (
                  <div
                    key={r.id}
                    className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p style={FONT_HEADLINE} className="text-[15px] font-semibold truncate">
                          {r.title}
                        </p>
                        <span className="px-1.5 py-0.5 bg-[#DBE1FF] text-[#1B2E5F] text-[10px] font-semibold uppercase rounded-none shrink-0">
                          {r.resource_type === "lesson_note"
                            ? "Lesson Note"
                            : r.resource_type === "textbook_guide"
                            ? "Guide"
                            : "Questions"}
                        </span>
                      </div>
                      <p style={FONT_MONO} className="text-[11px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                        {[r.class_name, r.subject_name].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openSavedResource(r)}
                        className="px-2.5 py-1 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(r.id)}
                        className="px-2.5 py-1 border border-[#C3C6D7] text-[#BA1A1A] text-[11px] font-semibold rounded-none hover:bg-[#FFDAD6]/30"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
