import { useState, useEffect, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useParentContext } from "@/hooks/useParentContext";
import { useNotifications } from "@/hooks/useNotifications";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { resolveActiveTerm } from "@/lib/academicTerm";
import { resolveStudentEnrolledSubjects, normalizeSubjectKey } from "@/lib/subjectEnrollment";
import StudentReportCardButton from "@/components/grades/StudentReportCardButton";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

const TERM_TABS = [
  { key: "term_1", label: "Term 1" },
  { key: "term_2", label: "Term 2" },
  { key: "term_3", label: "Term 3" },
];

function getSchoolInitials(name) {
  const words = (name || "School").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getStandingLetter(avg) {
  if (avg >= 70) return "A";
  if (avg >= 60) return "B";
  if (avg >= 50) return "C";
  if (avg >= 40) return "D";
  return "F";
}

function getGradeBadgeCls(score, grade) {
  const g = String(grade || "").toUpperCase();
  if (g.startsWith("A") || score >= 70) return "bg-[#DCFCE7] text-[#14532D]";
  if (g.startsWith("B") || score >= 60) return "bg-[#DBE1FF] text-[#1B2E5F]";
  if (g.startsWith("C") || g.startsWith("D") || score >= 40) return "bg-[#FEF3C7] text-[#78350F]";
  return "bg-[#FFDAD6] text-[#93000A]";
}

function formatShortDate(dateStr) {
  if (!dateStr) return "—";
  try {
    return format(parseISO(String(dateStr).slice(0, 10)), "dd MMM");
  } catch {
    return String(dateStr).slice(0, 10);
  }
}

export default function ParentGrades() {
  const {
    linkedStudents,
    schoolId,
    activeChild: activeChildObj,
    selectedChildId: activeChildId,
    setSelectedChildId,
    loading,
  } = useParentContext();
  const { context } = useAuthorization();
  const { subscription, userRole } = useSubscription(schoolId);
  const { totalUnread, markRead } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const [academicYearId, setAcademicYearId] = useState("");
  const [termFilter, setTermFilter] = useState("term_1");
  const [termInitialized, setTermInitialized] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    markRead("grade");
  }, []);

  // Reset year & term when switching between children in different schools
  useEffect(() => {
    setAcademicYearId("");
    setTermInitialized(false);
  }, [schoolId]);

  const now = new Date();

  const { data: schools = [] } = useQuery({
    queryKey: ["school-parent-header", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.School.filter({ id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.AcademicYear.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  // Auto-select current academic year & active term once loaded
  useEffect(() => {
    if (academicYears.length === 0) return;
    const current = academicYears.find((y) => y.is_current) || academicYears[0];
    if (!academicYearId && current?.id) {
      setAcademicYearId(current.id);
    }
    if (!termInitialized && current) {
      const active = resolveActiveTerm(current);
      if (active?.value) setTermFilter(active.value);
      setTermInitialized(true);
    }
  }, [academicYears, academicYearId, termInitialized]);

  const { data: classes = [] } = useQuery({
    queryKey: ["parent-classes", schoolId],
    queryFn: () =>
      base44.entities.Class.filter({ school_id: schoolId }).then(toArray),
    enabled: !!schoolId,
  });

  const { data: classSubjects = [] } = useQuery({
    queryKey: ["parent-class-subjects", schoolId, activeChildObj?.class_id],
    queryFn: () =>
      base44.entities.Subject.filter({
        school_id: schoolId,
        class_id: activeChildObj.class_id,
      }).then(toArray),
    enabled: Boolean(schoolId && activeChildObj?.class_id),
  });

  const { data: childEnrollments = [] } = useQuery({
    queryKey: ["parent-subject-enrollments", schoolId, activeChildId, academicYearId, termFilter],
    queryFn: () =>
      base44.entities.StudentSubjectEnrollment.filter({
        school_id: schoolId,
        student_id: activeChildId,
        academic_year_id: academicYearId || "default",
        term: termFilter,
      }).then(toArray),
    enabled: Boolean(schoolId && activeChildId),
  });

  const { data: grades = [], isLoading: gradesLoading } = useQuery({
    queryKey: ["grade-entries-parent", termFilter, activeChildId, academicYearId],
    queryFn: () =>
      base44.entities.GradeEntry.filter({
        student_id: activeChildId,
        term: termFilter,
        school_id: schoolId,
        academic_year_id: academicYearId,
      }).then(toArray),
    enabled: !!activeChildId && !!schoolId && !!academicYearId,
  });

  const { data: termComments = [] } = useQuery({
    queryKey: ["student-term-comment-parent", activeChildId, termFilter, academicYearId],
    queryFn: () =>
      base44.entities.StudentTermComment.filter({
        student_id: activeChildId,
        term: termFilter,
        school_id: schoolId,
        academic_year_id: academicYearId,
      }).then(toArray),
    enabled: !!activeChildId && !!schoolId && !!academicYearId,
  });

  const overallComment = (termComments?.[0]?.comment || "").trim();
  const activeChildClass = classes.find((c) => c.id === activeChildObj?.class_id) || null;
  const activeYear = academicYears.find((y) => y.id === academicYearId) || academicYears[0] || null;

  const resolvedChildEnrollment = useMemo(
    () =>
      resolveStudentEnrolledSubjects({
        student: activeChildObj,
        cls: activeChildClass,
        classSubjects,
        enrollments: childEnrollments,
        academicYearId: academicYearId || "default",
        term: termFilter,
        freezeToExplicitSnapshot: true,
      }),
    [activeChildObj, activeChildClass, classSubjects, childEnrollments, academicYearId, termFilter]
  );

  const allowedChildSubjectSet = useMemo(
    () =>
      resolvedChildEnrollment.subjects.length > 0
        ? new Set(resolvedChildEnrollment.subjects.map((s) => s.subject_key))
        : null,
    [resolvedChildEnrollment]
  );

  const childGrades = useMemo(() => {
    const filtered = grades.filter(
      (g) =>
        g.report_published &&
        (!allowedChildSubjectSet || allowedChildSubjectSet.has(normalizeSubjectKey(g.subject)))
    );
    const seen = new Set();
    return filtered.filter((g) => {
      const k = normalizeSubjectKey(g.subject);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [grades, allowedChildSubjectSet]);

  const sortedByScore = useMemo(
    () => [...childGrades].sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0)),
    [childGrades]
  );

  const recentGrades = useMemo(
    () =>
      [...childGrades].sort((a, b) =>
        (b.updated_date || b.created_date || "").localeCompare(
          a.updated_date || a.created_date || ""
        )
      ),
    [childGrades]
  );

  const avgTotal = useMemo(() => {
    if (childGrades.length === 0) return null;
    const sum = childGrades.reduce((s, g) => s + (Number(g.total) || 0), 0);
    return sum / childGrades.length;
  }, [childGrades]);

  const bestSubject = sortedByScore[0] || null;
  const standingLetter = avgTotal !== null ? getStandingLetter(avgTotal) : "—";

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["grade-entries-parent", termFilter, activeChildId] }),
      qc.invalidateQueries({ queryKey: ["student-term-comment-parent", activeChildId] }),
      qc.invalidateQueries({ queryKey: ["parent-subject-enrollments", schoolId, activeChildId] }),
    ]);

  if (loading) return <PageSkeleton variant="band" rows={5} label="Loading grades" />;

  const schoolName = schools[0]?.name || context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const headerDate = format(now, "EEEE, d MMM");
  const termLabel = TERM_TABS.find((t) => t.key === termFilter)?.label || "Term 1";
  const getClassName = (classId) => classes.find((c) => c.id === classId)?.name || "—";

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Guardian Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <span className="text-[14px] leading-[18px] tracking-tight font-semibold">
                  {schoolInitials}
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                  {schoolName}
                </span>
                <span className="text-[14px] leading-[20px] font-normal text-white truncate">
                  Guardian Portal
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <GlobalSearch
                disableShortcut
                renderTrigger={({ openSearch }) => (
                  <button
                    type="button"
                    onClick={openSearch}
                    aria-label="Search school updates"
                    className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
                  >
                    <Icon name="search" style={{ fontSize: "20px" }} />
                  </button>
                )}
              />
              <button
                type="button"
                onClick={() => outletCtx.toggleSidebar?.()}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
              >
                <Icon name="menu" style={{ fontSize: "20px" }} />
              </button>
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[12px] leading-[16px] tabular-nums text-white truncate">
                {headerDate} · {linkedStudents.length}{" "}
                {linkedStudents.length === 1 ? "child" : "children"} enrolled
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Grades &amp; marks
              </h1>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={totalUnread > 0 ? "Notifications, unread alerts" : "Notifications"}
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                <Icon name="notifications" style={{ fontSize: "20px" }} />
              </button>
              {totalUnread > 0 && (
                <span
                  role="status"
                  aria-label="Unread alerts"
                  className="absolute top-1.5 right-1.5 inline-block w-2 h-2 bg-[#D97706] rounded-none pointer-events-none"
                />
              )}
            </div>
          </div>
        </header>

        {linkedStudents.length === 0 ? (
          <div className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 py-10 text-center">
            <p className="text-[15px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
              No children linked
            </p>
            <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              Ask the school admin to link your account to your child&apos;s record.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
            {/* Section 1: Child Switcher & Academic Standing */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  MY CHILDREN ({linkedStudents.length})
                </span>
                <span
                  role="status"
                  className="inline-flex items-center gap-1 px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded-none shrink-0"
                >
                  <span className="w-2 h-2 bg-[#15803D] inline-block" aria-hidden="true" />
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                    {termLabel} · Live
                  </span>
                </span>
              </div>

              {/* Child Switcher */}
              <div
                role="tablist"
                aria-label="Select child"
                className={`grid border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] ${
                  linkedStudents.length === 1 ? "grid-cols-1" : "grid-cols-2"
                }`}
              >
                {linkedStudents.map((child) => {
                  const selected = activeChildId === child.id;
                  const clsName = getClassName(child.class_id);
                  return (
                    <button
                      key={child.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedChildId(child.id)}
                      className={`py-2 px-3 text-left rounded-none transition-colors duration-100 truncate ${
                        selected
                          ? "bg-[#0A52D4] text-white"
                          : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                      }`}
                    >
                      <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold block truncate">
                        {child.full_name} · {clsName}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 3-Column Sharp Hairline Summary Strip */}
              <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#15803D]" />
                  <span
                    style={FONT_HEADLINE}
                    className={`text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums ${
                      avgTotal !== null ? "text-[#15803D]" : "text-[#191B23] dark:text-[#E1E2ED]"
                    }`}
                  >
                    {avgTotal !== null ? `${avgTotal.toFixed(1)}%` : "—"}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Term avg
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {activeYear?.name || "Current session"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#0A52D4]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {childGrades.length}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Subjects
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      {activeChildClass?.name || "Enrolled"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#0A52D4] dark:text-[#B4C5FF]"
                  >
                    {standingLetter}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Standing
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      {bestSubject ? `Top: ${bestSubject.subject}` : "No marks yet"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Report Card PDF Download */}
              {childGrades.length > 0 && (
                <div className="pt-0.5">
                  <StudentReportCardButton
                    studentId={activeChildId}
                    classId={activeChildObj?.class_id}
                    schoolId={schoolId}
                    term={termFilter}
                    label="Download report card"
                    subscription={subscription}
                    userRole={userRole || "parent"}
                  />
                </div>
              )}
            </section>

            {/* Section 2: Subject Breakdown */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    TERM BREAKDOWN
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Subject grades
                  </h2>
                </div>
                {academicYears.length > 1 ? (
                  <select
                    aria-label="Select academic year"
                    value={academicYearId}
                    onChange={(e) => setAcademicYearId(e.target.value)}
                    className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[12px] font-semibold px-2 py-1 rounded-none focus:outline-none focus:border-[#0A52D4]"
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                    {activeYear?.name || ""}
                  </span>
                )}
              </div>

              {/* 3-Column Term Switcher */}
              <div
                className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                role="tablist"
                aria-label="Select term"
              >
                {TERM_TABS.map((tab) => {
                  const selected = termFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setTermFilter(tab.key)}
                      className={`py-2 text-center rounded-none transition-colors duration-100 ${
                        selected
                          ? "bg-[#0A52D4] text-white"
                          : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                      }`}
                    >
                      <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {gradesLoading ? (
                <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="py-3 flex items-center justify-between gap-3 animate-pulse">
                      <div className="flex flex-col gap-1.5 flex-1 max-w-[200px]">
                        <div className="h-4 bg-[#E7E7F2] w-3/4" />
                        <div className="h-3 bg-[#EDEDF8] w-full" />
                      </div>
                      <div className="h-6 w-14 bg-[#E7E7F2]" />
                    </div>
                  ))}
                </div>
              ) : sortedByScore.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 text-center">
                  <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    No published grades for {termLabel}
                  </p>
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                    Grades will appear here once the school publishes your child&apos;s report card.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {sortedByScore.map((g) => {
                    const score = Number(g.total) || 0;
                    const badgeCls = getGradeBadgeCls(score, g.grade);
                    return (
                      <li
                        key={g.id || g.subject}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <span
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {g.subject}
                          </span>
                          <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                            CA1 {g.ca1 ?? "—"} · CA2 {g.ca2 ?? "—"} · Exam {g.exam ?? "—"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            style={FONT_MONO}
                            className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                          >
                            {score}%
                          </span>
                          <span className={`px-2 py-1 rounded-none min-w-[30px] text-center ${badgeCls}`}>
                            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                              {g.grade || getStandingLetter(score)}
                            </span>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Teacher's Term Comment */}
              {overallComment && (
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3.5 py-3 flex items-start gap-3">
                  <div className="w-7 h-7 bg-[#DBE1FF] text-[#1B2E5F] flex items-center justify-center rounded-none shrink-0 mt-0.5">
                    <Icon name="chat" style={{ fontSize: "16px" }} />
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      TEACHER&apos;S COMMENT
                    </span>
                    <p className="text-[13px] leading-[19px] text-[#191B23] dark:text-[#E1E2ED] whitespace-pre-line">
                      {overallComment}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Section 3: Recent Test Marks */}
            {recentGrades.length > 0 && (
              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
                <div className="flex items-end justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      ASSESSMENTS
                    </span>
                    <h2
                      style={FONT_HEADLINE}
                      className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      Recent test marks
                    </h2>
                  </div>
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    {termLabel}
                  </span>
                </div>

                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {recentGrades.slice(0, 5).map((g) => {
                    const score = Number(g.total) || 0;
                    const badgeCls = getGradeBadgeCls(score, g.grade);
                    return (
                      <li
                        key={`recent-${g.id || g.subject}`}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <span
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {g.subject}
                          </span>
                          <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                            {formatShortDate(g.updated_date || g.created_date)} ·{" "}
                            {activeChildClass?.name || "Assessment"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            style={FONT_MONO}
                            className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                          >
                            {score}/100
                          </span>
                          <span className={`px-2 py-1 rounded-none ${badgeCls}`}>
                            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                              {score}%
                            </span>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}