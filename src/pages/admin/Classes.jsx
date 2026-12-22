import { useState, useRef, useMemo, useEffect } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useNotifications } from "@/hooks/useNotifications";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import MultiTeacherPicker from "@/components/classes/MultiTeacherPicker";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";
import SmartConfirmDialog from "@/components/shared/SmartConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { detectClassLevelMismatch } from "@/lib/smartChecks";
import { isSeniorSecondaryClass } from "@/lib/subjectEnrollment";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";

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

function getClassCode(name) {
  const clean = (name || "").replace(/\s+/g, "").toUpperCase();
  if (!clean) return "CL";
  if (clean.length <= 4) return clean;
  const words = (name || "").trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0].slice(0, 2) + words[words.length - 1].slice(0, 2)).toUpperCase();
  }
  return clean.slice(0, 4);
}

function getShortTeacherName(fullName) {
  const parts = (fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "Unassigned";
  return `${parts[0][0]}. ${parts[parts.length - 1]}`;
}

export default function Classes() {
  const { school, adminLevel, loading: schoolLoading } = useSchoolContext();
  const isScopedAdmin = adminLevel === "primary" || adminLevel === "secondary";
  const { user } = useAuth();
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const defaultClassLevel = school?.school_type === "secondary" ? "secondary" : "primary";
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    teacher_ids: [],
    level: defaultClassLevel,
    uses_departments: undefined,
    is_graduating_class: false,
    capacity: 30,
  });

  useEffect(() => {
    if (!open) {
      setForm((f) => ({ ...f, level: defaultClassLevel }));
    }
  }, [defaultClassLevel, open]);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [manageTeachersClass, setManageTeachersClass] = useState(null);
  const [manageTeacherIds, setManageTeacherIds] = useState([]);
  const [editClass, setEditClass] = useState(null);
  const [editForm, setEditForm] = useState({
    name: "",
    level: "primary",
    uses_departments: undefined,
    is_graduating_class: false,
    capacity: 30,
  });
  const [mismatchConfirm, setMismatchConfirm] = useState(null);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all"); // all | primary | jss | ss
  const [notifOpen, setNotifOpen] = useState(false);
  const pendingActionRef = useRef(null);

  const today = format(new Date(), "yyyy-MM-dd");

  const checkAndExecute = (name, level, action) => {
    const mismatch = detectClassLevelMismatch(name, level);
    if (mismatch) {
      pendingActionRef.current = action;
      setMismatchConfirm({ message: mismatch.message });
    } else {
      action();
    }
  };

  const { data: rawClasses = [], isLoading: classesLoading } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      school ? base44.entities.Class.filter({ school_id: school.id }).then(toArray) : [],
    enabled: !!school,
  });

  const classes = useMemo(
    () => (isScopedAdmin ? rawClasses.filter((c) => c.level === adminLevel) : rawClasses),
    [rawClasses, isScopedAdmin, adminLevel]
  );

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Teacher.filter({ school_id: school.id })
            .then(toArray)
            .then((arr) => arr.filter((t) => !t.is_archived))
        : [],
    enabled: !!school,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Student.filter(
            { school_id: school.id },
            undefined,
            1000,
            undefined,
            ["full_name", "class_id", "status", "is_archived"]
          )
            .then(toArray)
            .then((arr) => arr.filter((s) => !s.is_archived))
        : [],
    enabled: !!school,
  });

  const { data: todayAttendance = [] } = useQuery({
    queryKey: ["attendance-today-classes", school?.id, today],
    queryFn: () =>
      school
        ? base44.entities.Attendance.filter({ school_id: school.id, date: today }, undefined, 1000).then(toArray)
        : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => {
      if (!school?.id) throw new Error("School not loaded");
      const teacher_ids = data.teacher_ids || [];
      return base44.entities.Class.create({
        ...data,
        school_id: school.id,
        teacher_ids,
        teacher_id: teacher_ids[0] || "",
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      setOpen(false);
      setForm({
        name: "",
        teacher_ids: [],
        level: defaultClassLevel,
        uses_departments: undefined,
        is_graduating_class: false,
        capacity: 30,
      });
      toast.success("Class created");
    },
    onError: () => toast.error("Couldn't create class. Reload and try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = classes.find((c) => c.id === id);
      if (!record) throw new Error("Class not found");
      await archiveAndDelete("Class", record, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      toast.success("Class moved to Recycle Bin");
    },
    onError: () => toast.error("Couldn't delete class. Try again."),
  });

  const manageTeachersMutation = useMutation({
    mutationFn: ({ classId, teacherIds }) =>
      base44.entities.Class.update(classId, {
        teacher_ids: teacherIds,
        teacher_id: teacherIds[0] || "",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      setManageTeachersClass(null);
      setManageTeacherIds([]);
      toast.success("Teachers updated");
    },
    onError: () => toast.error("Couldn't update teachers. Try again."),
  });

  const updateMutation = useMutation({
    mutationFn: ({ classId, data }) => base44.entities.Class.update(classId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      setEditClass(null);
      toast.success("Class updated");
    },
    onError: () => toast.error("Couldn't update class. Try again."),
  });

  const teacherById = useMemo(() => {
    const m = new Map();
    teachers.forEach((t) => m.set(t.id, t));
    return m;
  }, [teachers]);

  const enrichedClasses = useMemo(() => {
    return classes
      .map((cls) => {
        const ids =
          Array.isArray(cls.teacher_ids) && cls.teacher_ids.length > 0
            ? cls.teacher_ids
            : cls.teacher_id
              ? [cls.teacher_id]
              : [];
        const classTeachers = ids.map((id) => teacherById.get(id)).filter(Boolean);
        const clsStudents = students.filter(
          (s) => s.class_id === cls.id && s.status !== "inactive"
        );
        const clsAtt = todayAttendance.filter((a) => a.class_id === cls.id);
        const present = clsAtt.filter((a) =>
          ["present", "late", "excused"].includes(a.status)
        ).length;
        const attRate = clsAtt.length > 0 ? ((present / clsAtt.length) * 100).toFixed(1) : null;
        const isSS = isSeniorSecondaryClass(cls);
        const category = cls.level === "primary" ? "primary" : isSS ? "ss" : "jss";
        const covered = classTeachers.length > 0;
        const teacherLabel =
          classTeachers.length === 0
            ? "Unassigned"
            : classTeachers.length === 1
              ? getShortTeacherName(classTeachers[0].full_name)
              : `${getShortTeacherName(classTeachers[0].full_name)} +${classTeachers.length - 1}`;

        return {
          cls,
          classTeachers,
          studentCount: clsStudents.length,
          capacity: cls.capacity || 30,
          attRate,
          isSS,
          category,
          covered,
          teacherLabel,
        };
      })
      .sort((a, b) => (a.cls.name || "").localeCompare(b.cls.name || ""));
  }, [classes, teacherById, students, todayAttendance]);

  const stats = useMemo(() => {
    const total = enrichedClasses.length;
    const covered = enrichedClasses.filter((c) => c.covered).length;
    const unassigned = total - covered;
    return { total, covered, unassigned };
  }, [enrichedClasses]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedClasses.filter((item) => {
      if (levelFilter !== "all" && item.category !== levelFilter) return false;
      if (!q) return true;
      const inName = (item.cls.name || "").toLowerCase().includes(q);
      const inLevel = (item.cls.level || "").toLowerCase().includes(q);
      const inTeacher = item.classTeachers.some((t) =>
        (t.full_name || "").toLowerCase().includes(q)
      );
      return inName || inLevel || inTeacher;
    });
  }, [enrichedClasses, levelFilter, search]);

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["classes", school?.id] }),
      qc.invalidateQueries({ queryKey: ["teachers", school?.id] }),
      qc.invalidateQueries({ queryKey: ["students", school?.id] }),
      qc.invalidateQueries({ queryKey: ["attendance-today-classes", school?.id] }),
    ]);

  if (schoolLoading) return <PageSkeleton variant="band" rows={5} label="Loading classes" />;

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const filterTabs = [
    { key: "all", label: "All" },
    { key: "primary", label: "Primary" },
    { key: "jss", label: "Junior" },
    { key: "ss", label: "Senior" },
  ];

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Administrative Header */}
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
                  Administration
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
                    aria-label="Search classes"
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
                {stats.total} active {stats.total === 1 ? "class" : "classes"} ·{" "}
                {students.length.toLocaleString()} students
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Classes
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
          {/* Section 1: Coverage Summary & Filters */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            {/* 3-Column Sharp Hairline Strip */}
            <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
              <div className="p-3 flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  TOTAL
                </span>
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                >
                  {stats.total}
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Sections
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  COVERED
                </span>
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF]"
                >
                  {stats.covered}
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Homerooms
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  UNASSIGNED
                </span>
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#D97706]"
                >
                  {String(stats.unassigned).padStart(2, "0")}
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Need teacher
                </span>
              </div>
            </div>

            {/* Search Input */}
            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none">
              <Icon
                name="search"
                style={{ fontSize: "20px" }}
                className="text-[#434654] dark:text-[#C3C6D7] pl-3 shrink-0"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Filter classes by grade, level, or teacher"
                placeholder="Search class, level, or teacher..."
                className="w-full bg-transparent border-0 px-2.5 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none focus:ring-0 rounded-none"
              />
            </div>

            {/* Segmented Level Filter Tabs */}
            <div
              className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
              role="tablist"
              aria-label="Filter by level"
            >
              {filterTabs.map((tab) => {
                const selected = levelFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setLevelFilter(tab.key)}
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

            {/* 2-Column Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/admin/subjects"
                className="inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
              >
                <Icon name="menu_book" style={{ fontSize: "18px" }} />
                <span>Subjects</span>
              </Link>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
              >
                <Icon name="add_box" style={{ fontSize: "18px" }} />
                <span>Add class</span>
              </button>
            </div>
          </section>

          {/* Section 2: Active Classes Roster */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  DIRECTORY
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Active classes
                </h2>
              </div>
              <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                Showing {filteredClasses.length} of {stats.total}
              </span>
            </div>

            {classesLoading ? (
              <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="py-3 flex items-center gap-3 animate-pulse">
                    <div className="w-10 h-10 bg-[#DBE1FF]/60 shrink-0" />
                    <div className="flex flex-col gap-1.5 flex-1 max-w-[240px]">
                      <div className="h-4 bg-[#E7E7F2] w-1/2" />
                      <div className="h-3 bg-[#EDEDF8] w-3/4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredClasses.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 text-center">
                <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  {stats.total === 0 ? "No classes created yet" : "No classes match your filter"}
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                  {stats.total === 0
                    ? "Add your first class to organize students, teachers, and subjects."
                    : "Try clearing your search or level filter."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {filteredClasses.map(
                  ({ cls, classTeachers, studentCount, capacity, attRate, covered, teacherLabel }) => (
                    <li
                      key={cls.id}
                      className="py-3 flex items-center justify-between gap-2 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] flex items-center justify-center rounded-none shrink-0">
                          <span className="text-[12px] leading-[16px] font-semibold tabular-nums">
                            {getClassCode(cls.name)}
                          </span>
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span
                              style={FONT_HEADLINE}
                              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                            >
                              {cls.name}
                            </span>
                            <span
                              style={FONT_MONO}
                              className="text-[12px] leading-[16px] font-semibold tabular-nums text-[#737686] dark:text-[#8D90A0] shrink-0"
                            >
                              {studentCount}/{capacity}
                            </span>
                            {cls.is_graduating_class && (
                              <span className="px-1.5 py-0.5 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[10px] leading-[14px] tracking-[0.5px] font-semibold uppercase rounded-none shrink-0">
                                Graduating
                              </span>
                            )}
                          </div>
                          <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                            {teacherLabel} · {studentCount}{" "}
                            {studentCount === 1 ? "student" : "students"}
                            {attRate !== null ? ` · ${attRate}%` : ""}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-1 rounded-none ${
                            covered
                              ? "bg-[#DCFCE7] text-[#14532D]"
                              : "bg-[#FEF3C7] text-[#78350F]"
                          }`}
                        >
                          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                            {covered ? "Covered" : "Open"}
                          </span>
                        </span>

                        <button
                          type="button"
                          title="Manage teachers"
                          aria-label={`Manage teachers for ${cls.name}`}
                          onClick={() => {
                            const ids = classTeachers.map((t) => t.id);
                            setManageTeachersClass(cls);
                            setManageTeacherIds(ids);
                          }}
                          className="w-8 h-8 inline-flex items-center justify-center border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] hover:border-[#0A52D4] rounded-none transition-colors duration-100"
                        >
                          <Icon name="group" style={{ fontSize: "16px" }} />
                        </button>

                        <button
                          type="button"
                          title="Edit class"
                          aria-label={`Edit ${cls.name}`}
                          onClick={() => {
                            setEditClass(cls);
                            setEditForm({
                              name: cls.name,
                              level: cls.level || "primary",
                              uses_departments: cls.uses_departments,
                              is_graduating_class: cls.is_graduating_class === true,
                              capacity: cls.capacity || 30,
                            });
                          }}
                          className="w-8 h-8 inline-flex items-center justify-center border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] hover:border-[#0A52D4] rounded-none transition-colors duration-100"
                        >
                          <Icon name="edit" style={{ fontSize: "16px" }} />
                        </button>

                        <button
                          type="button"
                          title="Delete class"
                          aria-label={`Delete ${cls.name}`}
                          onClick={() => setConfirmDelete(cls)}
                          className="w-8 h-8 inline-flex items-center justify-center border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:text-[#BA1A1A] hover:border-[#BA1A1A] rounded-none transition-colors duration-100"
                        >
                          <Icon name="delete" style={{ fontSize: "16px" }} />
                        </button>
                      </div>
                    </li>
                  )
                )}
              </ul>
            )}
          </section>
        </div>

        {/* Manage Teachers Dialog */}
        <Dialog
          open={!!manageTeachersClass}
          onOpenChange={(o) => {
            if (!o) {
              setManageTeachersClass(null);
              setManageTeacherIds([]);
            }
          }}
        >
          <DialogContent className="sm:max-w-md rounded-none">
            <DialogHeader>
              <DialogTitle>Manage teachers</DialogTitle>
            </DialogHeader>
            <div className="py-2 space-y-3">
              <p className="text-sm text-muted-foreground">
                Assign one or more teachers to <strong>{manageTeachersClass?.name}</strong>. The
                first selected becomes the primary class teacher.
              </p>
              <div>
                <Label>Teachers</Label>
                <div className="mt-1.5">
                  <MultiTeacherPicker
                    teachers={teachers}
                    selected={manageTeacherIds}
                    onChange={setManageTeacherIds}
                    placeholder="Select teachers..."
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setManageTeachersClass(null);
                  setManageTeacherIds([]);
                }}
                className="rounded-none"
              >
                Cancel
              </Button>
              <Button
                onClick={() =>
                  manageTeachersMutation.mutate({
                    classId: manageTeachersClass.id,
                    teacherIds: manageTeacherIds,
                  })
                }
                loading={manageTeachersMutation.isPending}
                className="rounded-none"
              >
                {manageTeachersMutation.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Class Dialog */}
        <Dialog open={!!editClass} onOpenChange={(o) => { if (!o) setEditClass(null); }}>
          <DialogContent className="sm:max-w-md rounded-none">
            <DialogHeader>
              <DialogTitle>Edit class</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label>Class Name</Label>
                <Input
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  placeholder="e.g. JSS1, SS2A"
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>
              <div>
                <Label>Level</Label>
                <Select
                  value={editForm.level}
                  onValueChange={(v) =>
                    setEditForm({
                      ...editForm,
                      level: v,
                      ...(v === "primary" ? { uses_departments: false } : {}),
                    })
                  }
                >
                  <SelectTrigger className="mt-1.5 h-10 rounded-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="primary">Primary</SelectItem>
                    <SelectItem value="secondary">Secondary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {editForm.level === "secondary" && (
                <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={isSeniorSecondaryClass({
                      name: editForm.name,
                      uses_departments: editForm.uses_departments,
                    })}
                    onChange={(e) =>
                      setEditForm({ ...editForm, uses_departments: e.target.checked })
                    }
                    className="h-4 w-4"
                  />
                  <span>Senior Secondary class (uses Science / Arts / Commercial departments)</span>
                </label>
              )}
              <label className="flex items-start gap-2.5 text-sm cursor-pointer pt-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-2.5">
                <input
                  type="checkbox"
                  checked={editForm.is_graduating_class === true}
                  onChange={(e) =>
                    setEditForm({ ...editForm, is_graduating_class: e.target.checked })
                  }
                  className="h-4 w-4 mt-0.5 shrink-0"
                />
                <span className="flex flex-col">
                  <span className="font-semibold text-[13px] text-[#191B23] dark:text-[#E1E2ED]">
                    Final graduating class
                  </span>
                  <span className="text-[11px] leading-[15px] text-[#434654] dark:text-[#C3C6D7]">
                    Active students in this class will be automatically graduated and moved to School Archive when an academic year is archived.
                  </span>
                </span>
              </label>
              <div>
                <Label>Capacity</Label>
                <Input
                  type="number"
                  min="1"
                  value={editForm.capacity}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      capacity: e.target.value === "" ? "" : parseInt(e.target.value, 10),
                    })
                  }
                  placeholder="30"
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditClass(null)} className="rounded-none">
                Cancel
              </Button>
              <Button
                onClick={() =>
                  checkAndExecute(editForm.name, editForm.level, () =>
                    updateMutation.mutate({
                      classId: editClass.id,
                      data: {
                        name: editForm.name,
                        level: editForm.level,
                        uses_departments:
                          editForm.level === "primary" ? false : editForm.uses_departments,
                        is_graduating_class: editForm.is_graduating_class === true,
                        capacity:
                          editForm.capacity === "" || !editForm.capacity ? 30 : editForm.capacity,
                      },
                    })
                  )
                }
                loading={updateMutation.isPending}
                disabled={!editForm.name}
                className="rounded-none"
              >
                {updateMutation.isPending ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDeleteDialog
          open={!!confirmDelete}
          onOpenChange={(o) => {
            if (!o) setConfirmDelete(null);
          }}
          onConfirm={() => {
            deleteMutation.mutate(confirmDelete.id);
            setConfirmDelete(null);
          }}
          loading={deleteMutation.isPending}
          title={`Delete ${confirmDelete?.name || "this class"}?`}
          description="Students in this class will remain enrolled but lose their class assignment. This can't be undone."
          confirmLabel="Delete class"
        />

        {/* Create Class Dialog */}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-md rounded-none">
            <DialogHeader>
              <DialogTitle>Create class</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label>Class Name</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. JSS1, SS2A"
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>
              <div>
                <Label>Level</Label>
                <Select
                  value={form.level}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      level: v,
                      ...(v === "primary" ? { uses_departments: false } : {}),
                    })
                  }
                >
                  <SelectTrigger className="mt-1.5 h-10 rounded-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="primary">Primary</SelectItem>
                    <SelectItem value="secondary">Secondary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.level === "secondary" && (
                <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={isSeniorSecondaryClass({
                      name: form.name,
                      uses_departments: form.uses_departments,
                    })}
                    onChange={(e) => setForm({ ...form, uses_departments: e.target.checked })}
                    className="h-4 w-4"
                  />
                  <span>Senior Secondary class (uses Science / Arts / Commercial departments)</span>
                </label>
              )}
              <label className="flex items-start gap-2.5 text-sm cursor-pointer pt-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-2.5">
                <input
                  type="checkbox"
                  checked={form.is_graduating_class === true}
                  onChange={(e) =>
                    setForm({ ...form, is_graduating_class: e.target.checked })
                  }
                  className="h-4 w-4 mt-0.5 shrink-0"
                />
                <span className="flex flex-col">
                  <span className="font-semibold text-[13px] text-[#191B23] dark:text-[#E1E2ED]">
                    Final graduating class
                  </span>
                  <span className="text-[11px] leading-[15px] text-[#434654] dark:text-[#C3C6D7]">
                    Active students in this class will be automatically graduated and moved to School Archive when an academic year is archived.
                  </span>
                </span>
              </label>
              <div>
                <Label>
                  Assign Teachers{" "}
                  <span className="text-xs text-muted-foreground font-normal">(optional)</span>
                </Label>
                <div className="mt-1.5">
                  <MultiTeacherPicker
                    teachers={teachers}
                    selected={form.teacher_ids}
                    onChange={(ids) => setForm({ ...form, teacher_ids: ids })}
                    placeholder="Select teachers..."
                  />
                </div>
              </div>
              <div>
                <Label>Capacity</Label>
                <Input
                  type="number"
                  min="1"
                  value={form.capacity}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      capacity: e.target.value === "" ? "" : parseInt(e.target.value, 10),
                    })
                  }
                  placeholder="30"
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)} className="rounded-none">
                Cancel
              </Button>
              <Button
                onClick={() =>
                  checkAndExecute(form.name, form.level, () =>
                    createMutation.mutate({
                      ...form,
                      capacity: form.capacity === "" || !form.capacity ? 30 : form.capacity,
                    })
                  )
                }
                loading={createMutation.isPending}
                disabled={!form.name}
                className="rounded-none"
              >
                {createMutation.isPending ? "Creating..." : "Create Class"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <SmartConfirmDialog
          open={!!mismatchConfirm}
          title="Class level looks off"
          description={mismatchConfirm?.message}
          onContinue={() => {
            pendingActionRef.current?.();
            pendingActionRef.current = null;
            setMismatchConfirm(null);
          }}
          onBack={() => {
            pendingActionRef.current = null;
            setMismatchConfirm(null);
          }}
          continueLabel="Continue anyway"
        />

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}