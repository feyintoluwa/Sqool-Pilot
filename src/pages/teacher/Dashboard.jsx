import { useState, useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { useNotifications } from "@/hooks/useNotifications";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { classifyDate, getClosedLabel } from "@/lib/schoolCalendar";
import { getActiveTermValue } from "@/lib/academicTerm";
import AttendanceOverview from "@/components/teacher/AttendanceOverview";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import SchoolLogoMark from "@/components/shared/SchoolLogoMark";
import PageSkeleton from "@/components/shared/PageSkeleton";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

function getSchoolInitials(name) {
  const words = (name || "School").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getGreeting(date) {
  const hour = date.getHours();
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatTermLabel(termVal) {
  if (!termVal) return "Current term";
  return termVal.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function TeacherDashboard() {
  const { school, teacher, loading: schoolLoading } = useSchoolContext();
  const { calendarData } = useSchoolCalendar();
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [showMyAttendance, setShowMyAttendance] = useState(false);

  useStatusBarTint("#0A52D4");

  const now = new Date();
  const today = format(now, "yyyy-MM-dd");
  const schoolId = school?.id || teacher?.school_id || null;

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.Class.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const myClasses = useMemo(() => {
    if (!teacher) return [];
    return classes.filter(
      (c) =>
        c.teacher_id === teacher.id ||
        (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacher.id))
    );
  }, [classes, teacher]);

  const myClassIds = useMemo(() => myClasses.map((c) => c.id), [myClasses]);

  const { data: students = [] } = useQuery({
    queryKey: ["students", "teacher-classes", myClassIds.join(",")],
    queryFn: () =>
      myClassIds.length > 0
        ? base44.entities.Student.filter({ class_id: { $in: myClassIds } }).then(toArray)
        : [],
    enabled: myClassIds.length > 0,
  });

  const { data: todayAttendance = [], dataUpdatedAt: attUpdatedAt } = useQuery({
    queryKey: ["attendance-today-teacher", schoolId, today],
    queryFn: () =>
      schoolId
        ? base44.entities.Attendance.filter({ school_id: schoolId, date: today }).then(toArray)
        : [],
    enabled: !!schoolId,
  });

  const { data: teacherTodayRecords = [] } = useQuery({
    queryKey: ["teacher-attendance-today", teacher?.id, today],
    queryFn: () =>
      teacher
        ? base44.entities.TeacherAttendance.filter({ teacher_id: teacher.id, date: today }).then(
            toArray
          )
        : [],
    enabled: !!teacher,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.AcademicYear.filter({ school_id: schoolId }).then(toArray)
        : [],
    enabled: !!schoolId,
  });

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );
  const activeTermValue = getActiveTermValue(currentYear);

  const { data: termGrades = [] } = useQuery({
    queryKey: ["teacher-dashboard-grades", schoolId, myClassIds.join(","), activeTermValue],
    queryFn: () =>
      schoolId && myClassIds.length > 0
        ? base44.entities.GradeEntry.filter(
            {
              school_id: schoolId,
              class_id: { $in: myClassIds },
              term: activeTermValue,
            },
            undefined,
            500
          ).then(toArray)
        : [],
    enabled: !!schoolId && myClassIds.length > 0,
  });

  const { data: notices = [] } = useQuery({
    queryKey: ["teacher-dashboard-notices", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.Notice.filter({ school_id: schoolId }, "-created_date", 10).then(toArray)
        : [],
    enabled: !!schoolId,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["teacher-dashboard-subjects", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.Subject.filter({ school_id: schoolId }, undefined, 300).then(toArray)
        : [],
    enabled: !!schoolId,
  });

  const todayInfo = useMemo(() => classifyDate(today, calendarData), [today, calendarData]);
  const isTodayClosed = !todayInfo.isExpectedSchoolDay;

  const activeStudents = useMemo(
    () => students.filter((s) => myClassIds.includes(s.class_id) && s.status !== "inactive"),
    [students, myClassIds]
  );

  // Active class selection (defaults to first assigned class)
  const activeClass = useMemo(() => {
    if (myClasses.length === 0) return null;
    if (selectedClassId) {
      const found = myClasses.find((c) => c.id === selectedClassId);
      if (found) return found;
    }
    return myClasses[0];
  }, [myClasses, selectedClassId]);

  const activeClassStudents = useMemo(
    () =>
      activeClass
        ? activeStudents.filter((s) => s.class_id === activeClass.id)
        : [],
    [activeStudents, activeClass]
  );

  const activeClassAttendance = useMemo(
    () =>
      activeClass && !isTodayClosed
        ? todayAttendance.filter((a) => a.class_id === activeClass.id)
        : [],
    [todayAttendance, activeClass, isTodayClosed]
  );

  const presentInClass = useMemo(
    () =>
      activeClassAttendance.filter(
        (a) => a.status === "present" || a.status === "late" || a.status === "excused"
      ).length,
    [activeClassAttendance]
  );
  const absentInClass = useMemo(
    () => activeClassAttendance.filter((a) => a.status === "absent").length,
    [activeClassAttendance]
  );

  const classAttendanceRateStr = useMemo(() => {
    if (isTodayClosed) return "Closed";
    if (activeClassAttendance.length === 0) return "—";
    return `${((presentInClass / activeClassAttendance.length) * 100).toFixed(1)}%`;
  }, [isTodayClosed, activeClassAttendance.length, presentInClass]);

  // Grading progress across active class (or all assigned classes)
  const gradingSummary = useMemo(() => {
    const scopeStudents = activeClass ? activeClassStudents : activeStudents;
    const scopeIds = new Set(scopeStudents.map((s) => s.id));
    const gradedStudentIds = new Set();
    termGrades.forEach((g) => {
      if (g.student_id && scopeIds.has(g.student_id)) {
        gradedStudentIds.add(g.student_id);
      }
    });
    const total = scopeStudents.length;
    const graded = gradedStudentIds.size;
    return {
      total,
      graded,
      remaining: Math.max(0, total - graded),
    };
  }, [activeClass, activeClassStudents, activeStudents, termGrades]);

  // Relevant school notices for teachers
  const teacherNotices = useMemo(
    () =>
      notices
        .filter((n) => !n.target_audience || n.target_audience === "all" || n.target_audience === "teachers")
        .slice(0, 2),
    [notices]
  );

  // Per-class rows for Section 2 ("Assigned classes")
  const classRows = useMemo(() => {
    return myClasses.map((cls) => {
      const clsStudents = activeStudents.filter((s) => s.class_id === cls.id);
      const clsAtt = todayAttendance.filter((a) => a.class_id === cls.id);
      const clsSubjects = subjects.filter((s) => s.class_id === cls.id);
      const present = clsAtt.filter(
        (a) => a.status === "present" || a.status === "late" || a.status === "excused"
      ).length;
      const marked = clsAtt.length > 0;
      const levelLabel = cls.level
        ? `${cls.level.charAt(0).toUpperCase() + cls.level.slice(1)}`
        : "Homeroom";
      const subjectLine =
        clsSubjects.length > 0
          ? `${levelLabel} · ${clsSubjects.length} ${clsSubjects.length === 1 ? "subject" : "subjects"}`
          : teacher?.subject
            ? `${levelLabel} · ${teacher.subject}`
            : levelLabel;

      let statusLabel = "Pending";
      let statusCls = "bg-[#FEF3C7] text-[#78350F]";
      if (isTodayClosed) {
        statusLabel = "Closed";
        statusCls = "bg-[#E7E7F2] text-[#434654]";
      } else if (marked) {
        statusLabel = `${present}/${clsAtt.length} in`;
        statusCls = "bg-[#DCFCE7] text-[#14532D]";
      }

      return {
        cls,
        studentCount: clsStudents.length,
        subjectLine,
        statusLabel,
        statusCls,
        isSelected: activeClass?.id === cls.id,
      };
    });
  }, [myClasses, activeStudents, todayAttendance, subjects, teacher?.subject, isTodayClosed, activeClass?.id]);

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["classes", schoolId] }),
      qc.invalidateQueries({ queryKey: ["students", "teacher-classes"] }),
      qc.invalidateQueries({ queryKey: ["attendance-today-teacher", schoolId] }),
      qc.invalidateQueries({ queryKey: ["teacher-attendance-today", teacher?.id] }),
      qc.invalidateQueries({ queryKey: ["teacher-dashboard-grades", schoolId] }),
      qc.invalidateQueries({ queryKey: ["teacher-dashboard-notices", schoolId] }),
    ]);

  if (schoolLoading) return <PageSkeleton variant="band" rows={4} label="Loading dashboard" />;

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const facultySubtitle =
    (teacher?.department || "").trim() ||
    (teacher?.subject || "").trim() ||
    "Faculty";
  const teacherName = teacher?.full_name || "Teacher";
  const greeting = getGreeting(now);
  const headerDate = format(now, "EEEE, d MMM");
  const updatedTimeStr = format(attUpdatedAt ? new Date(attUpdatedAt) : now, "HH:mm");
  const teacherClockIn = teacherTodayRecords[0] || null;

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Faculty Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SchoolLogoMark
                schoolId={schoolId}
                schoolName={schoolName}
                sizeClass="w-9 h-9"
                fallbackClassName="bg-white text-[#0A52D4]"
                textClassName="text-[14px] leading-[18px] tracking-tight font-semibold"
              />
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                  {schoolName}
                </span>
                <span className="text-[14px] leading-[20px] font-normal text-white truncate">
                  {facultySubtitle}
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
                    aria-label="Search students and classes"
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
              <span className="text-[12px] leading-[16px] text-white truncate">
                {headerDate} · {activeClass ? `Homeroom ${activeClass.name}` : "No class assigned"}
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                {greeting}, {teacherName}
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

        <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
          {/* Section 1: Active Class, Student Count & Today's Attendance Rate */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-2">
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  ACTIVE CLASS
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED] truncate"
                >
                  {activeClass
                    ? `${activeClass.name}${teacher?.subject ? ` · ${teacher.subject}` : ""}`
                    : "No class assigned"}
                </h2>
              </div>

              {isTodayClosed ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 px-2 py-1 bg-[#E7E7F2] text-[#434654] rounded-none shrink-0"
                >
                  <span className="w-2 h-2 bg-[#434654] inline-block" aria-hidden="true" />
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                    Closed
                  </span>
                </span>
              ) : (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded-none shrink-0"
                >
                  <span className="w-2 h-2 bg-[#15803D] inline-block" aria-hidden="true" />
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                    Updated {updatedTimeStr}
                  </span>
                </span>
              )}
            </div>

            {/* Optional class switcher when teacher has multiple assigned classes */}
            {myClasses.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {myClasses.map((cls) => {
                  const selected = activeClass?.id === cls.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setSelectedClassId(cls.id)}
                      className={`px-2.5 py-1 text-[11px] leading-[14px] tracking-[0.4px] font-semibold uppercase border rounded-none shrink-0 transition-colors duration-100 ${
                        selected
                          ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                          : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] border-[#C3C6D7] dark:border-[#434654] hover:bg-[#F3F3FE]"
                      }`}
                    >
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 3-Column Sharp Hairline Metric Strip */}
            <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
              <div className="p-3 flex flex-col gap-2 min-w-0">
                <div className="w-6 h-1 bg-[#0A52D4]" />
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED] truncate"
                >
                  {activeClass ? activeClass.name : "—"}
                </span>
                <div className="flex flex-col">
                  <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    Class
                  </span>
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                    {myClasses.length} {myClasses.length === 1 ? "assigned" : "classes"}
                  </span>
                </div>
              </div>

              <div className="p-3 flex flex-col gap-2 min-w-0">
                <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                >
                  {activeClassStudents.length}
                </span>
                <div className="flex flex-col">
                  <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    Students
                  </span>
                  <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                    {isTodayClosed
                      ? todayInfo.label || "School closed"
                      : activeClassAttendance.length > 0
                        ? `${presentInClass} in · ${absentInClass} absent`
                        : "Not marked yet"}
                  </span>
                </div>
              </div>

              <div className="p-3 flex flex-col gap-2 min-w-0">
                <div className={`w-6 h-1 ${isTodayClosed ? "bg-[#94A3B8]" : "bg-[#15803D]"}`} />
                <span
                  style={FONT_HEADLINE}
                  className={`text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums ${
                    isTodayClosed ? "text-[#434654] dark:text-[#C3C6D7]" : "text-[#15803D]"
                  }`}
                >
                  {classAttendanceRateStr}
                </span>
                <div className="flex flex-col">
                  <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    Attendance
                  </span>
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                    {isTodayClosed ? "Excluded" : "Today's rate"}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to="/teacher/attendance"
              className="flex items-center justify-between pt-1 text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] transition-colors duration-100 ease-out"
            >
              <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold">
                Open class attendance roll
              </span>
              <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
            </Link>
          </section>

          {/* Section 2: Assigned Classes / Today's Classes */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  TODAY&apos;S CLASSES
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Assigned classes
                </h2>
              </div>
              <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                {myClasses.length} {myClasses.length === 1 ? "class" : "classes"}
              </span>
            </div>

            {classRows.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-6 text-center">
                <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  No classes assigned yet
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                  Contact your school admin to assign you to a class.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {classRows.map(({ cls, studentCount, subjectLine, statusLabel, statusCls }) => (
                  <li key={cls.id}>
                    <Link
                      to="/teacher/class"
                      className="py-3 flex items-center justify-between gap-3 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out"
                    >
                      <div className="flex items-center gap-4 min-w-0 flex-1">
                        <span
                          style={FONT_MONO}
                          className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 w-12"
                        >
                          {String(studentCount).padStart(2, "0")} std
                        </span>
                        <div className="pl-4 border-l border-[#C3C6D7] dark:border-[#434654] flex flex-col gap-0.5 min-w-0">
                          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] truncate">
                            {subjectLine}
                          </span>
                          <span
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {cls.name}
                          </span>
                        </div>
                      </div>
                      <span className={`px-2 py-1 rounded-none shrink-0 ${statusCls}`}>
                        <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                          {statusLabel}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Section 3: Grading & Daily Alerts */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  IMPORTANT INFORMATION
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Alerts &amp; grading
                </h2>
              </div>
              <Link
                to="/teacher/notices"
                className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4] shrink-0"
              >
                View all
              </Link>
            </div>

            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
              {/* Item 1: Grading status */}
              <li>
                <Link
                  to="/teacher/grades"
                  className="px-3 py-3 flex items-center gap-3 hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] transition-colors duration-100"
                >
                  <div className="w-7 h-7 bg-[#FEF3C7] text-[#78350F] flex items-center justify-center rounded-none shrink-0">
                    <Icon name="grading" style={{ fontSize: "18px" }} />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                      {activeClass ? `${activeClass.name} · ` : ""}
                      {formatTermLabel(activeTermValue)} grading
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {gradingSummary.total > 0
                        ? `${gradingSummary.graded} of ${gradingSummary.total} graded · ${gradingSummary.remaining} remaining`
                        : "Open Grades to record class results"}
                    </span>
                  </div>
                </Link>
              </li>

              {/* Item 2: Teacher's own staff clock-in status */}
              <li>
                <Link
                  to="/teacher/my-attendance"
                  className="px-3 py-3 flex items-center gap-3 hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] transition-colors duration-100"
                >
                  <div className="w-7 h-7 bg-[#DBE1FF] text-[#1B2E5F] flex items-center justify-center rounded-none shrink-0">
                    <Icon name="assignment_ind" style={{ fontSize: "18px" }} />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                      {isTodayClosed
                        ? getClosedLabel(todayInfo)
                        : teacherClockIn
                          ? `Clocked in at ${String(teacherClockIn.clock_in_time || "").slice(0, 5)}`
                          : "Staff clock-in pending"}
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      {isTodayClosed
                        ? "School closed today · Excluded from attendance"
                        : teacherClockIn
                          ? `${teacherClockIn.status === "late" ? "Late arrival" : "On time"}${
                              teacherClockIn.clock_out_time
                                ? ` · Out ${String(teacherClockIn.clock_out_time).slice(0, 5)}`
                                : " · Tap to manage clock-out"
                            }`
                          : "Open My Attendance to verify and clock in"}
                    </span>
                  </div>
                </Link>
              </li>

              {/* Latest school notices (if any) */}
              {teacherNotices.map((notice) => (
                <li key={notice.id}>
                  <Link
                    to="/teacher/notices"
                    className="px-3 py-3 flex items-center gap-3 hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    <div className="w-7 h-7 bg-[#DBE1FF] text-[#1B2E5F] flex items-center justify-center rounded-none shrink-0">
                      <Icon name="campaign" style={{ fontSize: "18px" }} />
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                        {notice.title}
                      </span>
                      <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                        {notice.content || "View school announcement"}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Expandable Personal Attendance History (preserves AttendanceOverview cleanly) */}
          {teacher && schoolId && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setShowMyAttendance((v) => !v)}
                className="flex items-center justify-between gap-3 w-full text-left"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    PERSONAL RECORD
                  </span>
                  <span
                    style={FONT_HEADLINE}
                    className="text-[18px] leading-[24px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    My attendance history
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] shrink-0">
                  <span>{showMyAttendance ? "Hide" : "Show"}</span>
                  <Icon
                    name={showMyAttendance ? "expand_less" : "expand_more"}
                    style={{ fontSize: "20px" }}
                  />
                </span>
              </button>

              {showMyAttendance && (
                <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
                  <AttendanceOverview teacherId={teacher.id} schoolId={schoolId} />
                </div>
              )}
            </section>
          )}
        </div>

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}