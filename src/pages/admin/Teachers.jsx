import { useState, useMemo, useEffect } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { UserPlus } from "@/lib/icons";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useNotifications } from "@/hooks/useNotifications";
import { checkStaffLimit } from "@/components/subscription/LimitGuard";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import BulkImportDialog from "@/components/shared/BulkImportDialog";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import ArchiveRecordDialog from "@/components/admin/ArchiveRecordDialog";
import PendingProfileApprovals from "@/components/admin/PendingProfileApprovals";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import EmailInput from "@/components/shared/EmailInput";
import { upperName } from "@/lib/nameCase";
import { formatNigerianPhone } from "@/lib/phone";
import { deriveTeacherLevel } from "@/lib/teacherGeofence";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

const PAGE_STEP = 30;

function getInitials(name, fallback = "ST") {
  const words = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function getSchoolInitials(name) {
  const words = (name || "School")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getStaffBadge(category) {
  if (category === "in") {
    return { label: "In", className: "bg-[#DCFCE7] text-[#14532D]" };
  }
  if (category === "leave") {
    return { label: "Leave", className: "bg-[#FEF3C7] text-[#78350F]" };
  }
  return { label: "Absent", className: "bg-[#FFDAD6] text-[#93000A]" };
}

export default function Teachers() {
  const { school, adminLevel, isMultiLevel, loading: schoolLoading } = useSchoolContext();
  const isScopedAdmin = adminLevel === "primary" || adminLevel === "secondary";
  // The royal blue band runs behind the phone's status bar.
  useStatusBarTint("#0A52D4");
  const { subscription, userRole } = useSubscription(school?.id);
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  const defaultCampus = school?.school_type === "secondary" ? "secondary" : "primary";
  const campusOptions =
    school?.school_type === "nursery_primary"
      ? ["primary"]
      : school?.school_type === "secondary"
        ? ["secondary"]
        : ["primary", "secondary", "both"];

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    first_name: "",
    surname: "",
    email: "",
    subject: "",
    phone: "",
    level: defaultCampus,
  });

  useEffect(() => {
    if (open && !form.level) {
      setForm((f) => ({ ...f, level: defaultCampus }));
    }
  }, [open, defaultCampus, form.level]);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all"); // "all" | "primary" | "secondary" | "unassigned"
  const [statusTab, setStatusTab] = useState("all"); // "all" | "in" | "absent" | "leave"
  const effectiveLevelFilter = isScopedAdmin ? adminLevel : levelFilter;
  const [limitModal, setLimitModal] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const toggleSelectTeacher = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const today = format(new Date(), "yyyy-MM-dd");

  useEffect(() => {
    setVisibleCount(PAGE_STEP);
  }, [search, statusTab, effectiveLevelFilter]);

  const { data: teachers = [], isLoading } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Teacher.filter({ school_id: school.id }).then((r) =>
            (Array.isArray(r) ? r : r?.items || []).filter((t) => !t.is_archived)
          )
        : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Class.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  const { data: schoolAdmins = [] } = useQuery({
    queryKey: ["school-admins", school?.id],
    queryFn: () =>
      school
        ? base44.entities.SchoolAdmin.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  const { data: teacherAttendance = [] } = useQuery({
    queryKey: ["teacher-attendance-today", school?.id, today],
    queryFn: () =>
      school
        ? base44.entities.TeacherAttendance.filter(
            { school_id: school.id, date: today },
            { limit: 500, fields: ["date", "teacher_id", "status", "clock_in_time"] }
          ).then((r) => (Array.isArray(r) ? r : r?.items || []))
        : [],
    enabled: !!school,
  });

  const resetForm = () =>
    setForm({ first_name: "", surname: "", email: "", subject: "", phone: "", level: defaultCampus });

  const createMutation = useMutation({
    mutationFn: (data) =>
      base44.entities.Teacher.create({ ...data, school_id: school.id, status: "active" }),
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ["teachers", school?.id] });
      const prev = qc.getQueryData(["teachers", school?.id]);
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        ...data,
        school_id: school.id,
        status: "active",
      };
      qc.setQueryData(["teachers", school?.id], (old = []) => [...old, optimistic]);
      return { prev };
    },
    onSuccess: () => {
      setOpen(false);
      resetForm();
      toast.success("Staff member added");
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(["teachers", school?.id], ctx.prev);
      toast.error("Couldn't add staff member. Try again.");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["teachers"] }),
  });

  const handleTeacherImport = async (rows) => {
    let success = 0;
    let failed = 0;
    const errors = [];
    for (const row of rows) {
      const limitCheck = checkStaffLimit(subscription, teachers.length + success);
      if (limitCheck) {
        failed++;
        errors.push(`Row skipped: ${limitCheck.message}`);
        continue;
      }
      const name = upperName(row.full_name || row.name || "");
      const email = row.email || "";
      if (!name || !email) {
        failed++;
        errors.push(`Row skipped: missing full_name or email (${name || email || "unknown"})`);
        continue;
      }
      const levelVal = (row.level || "").toLowerCase().trim();
      const payload = {
        full_name: name,
        email,
        school_id: school.id,
        status: "active",
        subject: row.subject || undefined,
        phone: row.phone || undefined,
        level:
          levelVal === "primary" || levelVal === "secondary" || levelVal === "both"
            ? levelVal
            : undefined,
      };
      Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);
      await base44.entities.Teacher.create(payload);
      success++;
    }
    qc.invalidateQueries({ queryKey: ["teachers"] });
    return { success, failed, errors };
  };

  // Map clock-ins by teacher_id (earliest/first record for today)
  const clockInByTeacher = useMemo(() => {
    const map = new Map();
    teacherAttendance.forEach((a) => {
      if (a.date === today && a.teacher_id && !map.has(a.teacher_id)) {
        map.set(a.teacher_id, a);
      }
    });
    return map;
  }, [teacherAttendance, today]);

  // Map assigned classes per teacher
  const classesByTeacher = useMemo(() => {
    const map = new Map();
    classes.forEach((c) => {
      const ids = new Set([c.teacher_id, ...(Array.isArray(c.teacher_ids) ? c.teacher_ids : [])].filter(Boolean));
      ids.forEach((tid) => {
        if (!map.has(tid)) map.set(tid, []);
        map.get(tid).push(c.name);
      });
    });
    return map;
  }, [classes]);

  // Map sub-admin titles by user_id
  const adminByUserId = useMemo(() => {
    const map = new Map();
    schoolAdmins.forEach((a) => {
      if (a.user_id) map.set(a.user_id, a);
    });
    return map;
  }, [schoolAdmins]);

  // Enrich staff rows with live attendance status & metadata
  const enrichedStaff = useMemo(() => {
    return teachers.map((teacher) => {
      const clockIn = clockInByTeacher.get(teacher.id) || null;
      const isLeave = teacher.status === "inactive";
      const category = isLeave ? "leave" : clockIn ? "in" : "absent";
      const assignedClassNames = classesByTeacher.get(teacher.id) || [];
      const adminGrant = teacher.user_id ? adminByUserId.get(teacher.user_id) : null;
      const resolvedLevel = teacher.level || deriveTeacherLevel(classes, teacher.id) || null;
      const levelFallback =
        resolvedLevel === "both"
          ? "Primary & Secondary"
          : resolvedLevel
            ? `${resolvedLevel} staff`
            : "";
      const roleLabel =
        teacher.subject && adminGrant?.title
          ? `${teacher.subject} · ${adminGrant.title}`
          : teacher.subject || adminGrant?.title || levelFallback;

      return {
        teacher,
        clockIn,
        category,
        assignedClassNames,
        adminGrant,
        resolvedLevel,
        roleLabel,
      };
    });
  }, [teachers, clockInByTeacher, classesByTeacher, adminByUserId, classes]);

  const campusCounts = useMemo(() => {
    let primary = 0;
    let secondary = 0;
    let unassigned = 0;
    enrichedStaff.forEach((item) => {
      const lv = item.resolvedLevel;
      if (lv === "primary") primary++;
      else if (lv === "secondary") secondary++;
      else if (lv === "both") {
        primary++;
        secondary++;
      } else {
        unassigned++;
      }
    });
    return {
      all: enrichedStaff.length,
      primary,
      secondary,
      unassigned,
    };
  }, [enrichedStaff]);

  const levelFilteredStaff = useMemo(() => {
    if (effectiveLevelFilter === "all") return enrichedStaff;
    if (effectiveLevelFilter === "unassigned") {
      return enrichedStaff.filter((item) => !item.resolvedLevel);
    }
    return enrichedStaff.filter(
      (item) =>
        item.resolvedLevel === effectiveLevelFilter || item.resolvedLevel === "both"
    );
  }, [enrichedStaff, effectiveLevelFilter]);

  const counts = useMemo(() => {
    let inCount = 0;
    let absentCount = 0;
    let leaveCount = 0;
    levelFilteredStaff.forEach((item) => {
      if (item.category === "in") inCount++;
      else if (item.category === "leave") leaveCount++;
      else absentCount++;
    });
    return {
      all: levelFilteredStaff.length,
      in: inCount,
      absent: absentCount,
      leave: leaveCount,
    };
  }, [levelFilteredStaff]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    const categoryOrder = { in: 0, absent: 1, leave: 2 };

    return levelFilteredStaff
      .filter((item) => (statusTab === "all" ? true : item.category === statusTab))
      .filter((item) => {
        if (!q) return true;
        const { teacher, roleLabel, assignedClassNames, resolvedLevel } = item;
        return (
          teacher.full_name?.toLowerCase().includes(q) ||
          teacher.subject?.toLowerCase().includes(q) ||
          teacher.email?.toLowerCase().includes(q) ||
          teacher.level?.toLowerCase().includes(q) ||
          resolvedLevel?.toLowerCase().includes(q) ||
          roleLabel?.toLowerCase().includes(q) ||
          assignedClassNames.some((cn) => cn?.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const ca = categoryOrder[a.category] ?? 1;
        const cb = categoryOrder[b.category] ?? 1;
        if (ca !== cb) return ca - cb;
        return (a.teacher.full_name || "").localeCompare(b.teacher.full_name || "");
      });
  }, [levelFilteredStaff, statusTab, search]);

  const shownStaff = useMemo(
    () => filteredStaff.slice(0, visibleCount),
    [filteredStaff, visibleCount]
  );

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);

  const handleOpenAddStaff = () => {
    const check = checkStaffLimit(subscription, teachers.length);
    if (check) {
      setLimitModal(check.message);
      return;
    }
    setOpen(true);
  };

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["teachers", school?.id] }),
      qc.invalidateQueries({ queryKey: ["classes", school?.id] }),
      qc.invalidateQueries({ queryKey: ["school-admins", school?.id] }),
      qc.invalidateQueries({ queryKey: ["teacher-attendance-today", school?.id] }),
    ]);

  if (schoolLoading) return <PageSkeleton variant="band" rows={6} label="Loading staff directory" />;

  const statusTabs = [
    { key: "all", label: `All (${counts.all})` },
    { key: "in", label: `In (${counts.in})` },
    { key: "absent", label: `Absent (${counts.absent})` },
    { key: "leave", label: `Leave (${counts.leave})` },
  ];

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Administrative Header (Shell Parity) */}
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
                    aria-label="Search staff and students"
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
                {counts.all.toLocaleString()} staff · {counts.in.toLocaleString()} on campus today
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Staff directory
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
          <PendingProfileApprovals schoolId={school?.id} />

          {/* Search, Attendance Filter & Actions Strip */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
              <Icon
                name="search"
                style={{ fontSize: "20px" }}
                className="text-[#434654] dark:text-[#C3C6D7] pl-3 shrink-0"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Filter staff by name, role, or department"
                placeholder="Search name, role, or dept..."
                className="w-full bg-transparent border-0 px-2 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] dark:placeholder:text-[#8D90A0] focus:outline-none focus:ring-0 rounded-none"
              />
            </div>

            {isScopedAdmin ? (
              <div className="px-3 py-1.5 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 border border-[#0A52D4]/30 text-[11px] font-semibold uppercase tracking-[0.5px] text-[#0A52D4] dark:text-[#B4C5FF]">
                {adminLevel === "primary" ? "Primary Campus Staff" : "Secondary Campus Staff"}
              </div>
            ) : isMultiLevel && (
              <div
                role="tablist"
                aria-label="Filter by campus level"
                className={`grid border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] ${
                  campusCounts.unassigned > 0 ? "grid-cols-4" : "grid-cols-3"
                }`}
              >
                {(campusCounts.unassigned > 0
                  ? [
                      { key: "all", label: `All (${campusCounts.all})` },
                      { key: "primary", label: `Primary (${campusCounts.primary})` },
                      { key: "secondary", label: `Secondary (${campusCounts.secondary})` },
                      { key: "unassigned", label: `Unassigned (${campusCounts.unassigned})` },
                    ]
                  : [
                      { key: "all", label: `All Campuses (${campusCounts.all})` },
                      { key: "primary", label: `Primary (${campusCounts.primary})` },
                      { key: "secondary", label: `Secondary (${campusCounts.secondary})` },
                    ]
                ).map((lv) => {
                  const active = levelFilter === lv.key;
                  return (
                    <button
                      key={lv.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setLevelFilter(lv.key)}
                      className={`py-1.5 px-1.5 text-[11px] font-semibold uppercase tracking-[0.4px] rounded-none transition-colors whitespace-nowrap truncate tabular-nums ${
                        active
                          ? "bg-[#0A52D4] text-white"
                          : "bg-[#F3F3FE] dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#E7E7F2] dark:hover:bg-[#282A32]"
                      }`}
                    >
                      {lv.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div
              role="tablist"
              aria-label="Filter by attendance status"
              className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
            >
              {statusTabs.map((tab) => {
                const selected = statusTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setStatusTab(tab.key)}
                    className={`py-2 px-1 text-center rounded-none transition-colors duration-100 ${
                      selected
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    }`}
                  >
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003CA4]"
              >
                <Icon name="upload_file" style={{ fontSize: "18px" }} />
                <span>Import</span>
              </button>

              <button
                type="button"
                onClick={handleOpenAddStaff}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003CA4]"
              >
                <Icon name="person_add" style={{ fontSize: "18px" }} />
                <span>Add staff</span>
              </button>
            </div>
          </section>

          {/* Staff Roster List */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  FACULTY &amp; STAFF
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Teachers &amp; leads
                </h2>
              </div>
              <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                Showing {shownStaff.length.toLocaleString()} of {counts.all.toLocaleString()}
              </span>
            </div>

            {isLoading ? (
              <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="py-3 flex items-center justify-between gap-3 animate-pulse">
                    <div className="flex items-center gap-3 flex-1">
                      <div className="w-10 h-10 bg-[#DBE1FF]/60 dark:bg-[#334477]/60 shrink-0" />
                      <div className="flex flex-col gap-1.5 flex-1 max-w-[220px]">
                        <div className="h-4 bg-[#E7E7F2] dark:bg-[#282A32] w-3/4" />
                        <div className="h-3 bg-[#EDEDF8] dark:bg-[#282A32] w-full" />
                      </div>
                    </div>
                    <div className="w-12 h-5 bg-[#EDEDF8] dark:bg-[#282A32]" />
                  </div>
                ))}
              </div>
            ) : shownStaff.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 flex flex-col items-center justify-center text-center gap-3">
                <span className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
                  {enrichedStaff.length === 0
                    ? "No staff members added yet."
                    : "No staff members match your current search or filter."}
                </span>
                {enrichedStaff.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenAddStaff}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
                  >
                    <Icon name="person_add" style={{ fontSize: "18px" }} />
                    <span>Add staff</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setStatusTab("all");
                      if (!isScopedAdmin) setLevelFilter("all");
                    }}
                    className="text-[14px] leading-[18px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectMode((v) => !v);
                      setSelectedIds([]);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[11px] uppercase tracking-[0.6px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4] rounded-none"
                  >
                    <Icon name={selectMode ? "close" : "inventory_2"} style={{ fontSize: "15px" }} />
                    <span>{selectMode ? "Cancel selection" : "Select to archive"}</span>
                  </button>
                  {selectMode && selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setArchiveOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A52D4] text-white text-[11px] uppercase tracking-[0.6px] font-semibold hover:bg-[#003CA4] rounded-none"
                    >
                      <Icon name="inventory_2" style={{ fontSize: "15px" }} />
                      <span>Archive selected ({selectedIds.length})</span>
                    </button>
                  )}
                </div>

                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {shownStaff.map(({ teacher, clockIn, category, assignedClassNames, roleLabel }) => {
                    const badge = getStaffBadge(category);
                    const locationOrClass =
                      assignedClassNames.length > 0
                        ? assignedClassNames.join(", ")
                        : teacher.level
                          ? `${teacher.level.charAt(0).toUpperCase() + teacher.level.slice(1)} campus`
                          : teacher.email || "Faculty";

                    const statusNote =
                      category === "in"
                        ? clockIn?.clock_in_time
                          ? `Checked in ${clockIn.clock_in_time.slice(0, 5)}`
                          : "Checked in today"
                        : category === "leave"
                          ? "Approved leave"
                          : "Not checked in today";

                    const subtitle = `${locationOrClass} · ${statusNote}`;
                    const isChecked = selectedIds.includes(teacher.id);

                    return (
                      <li key={teacher.id} className="flex items-center gap-2">
                        {selectMode && (
                          <input
                            type="checkbox"
                            aria-label={`Select ${teacher.full_name}`}
                            checked={isChecked}
                            onChange={() => toggleSelectTeacher(teacher.id)}
                            className="w-4 h-4 accent-[#0A52D4] rounded-none shrink-0"
                          />
                        )}
                        <Link
                          to={`/admin/teachers/${teacher.id}`}
                          className="flex-1 min-w-0 py-3 flex items-center justify-between gap-3 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-10 h-10 bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF] flex items-center justify-center rounded-none shrink-0">
                              <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold">
                                {getInitials(teacher.full_name)}
                              </span>
                            </div>

                            <div className="flex flex-col gap-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  style={FONT_HEADLINE}
                                  className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                                >
                                  {teacher.full_name}
                                </span>
                                {roleLabel && (
                                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#737686] dark:text-[#8D90A0] truncate shrink-0 max-w-[45%]">
                                    {roleLabel}
                                  </span>
                                )}
                              </div>
                              <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                                {subtitle}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`px-2 py-1 rounded-none ${badge.className}`}>
                              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                                {badge.label}
                              </span>
                            </span>
                            <Icon
                              name="chevron_right"
                              style={{ fontSize: "18px" }}
                              className="text-[#0A52D4] dark:text-[#B4C5FF]"
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>

                {filteredStaff.length > shownStaff.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                    className="w-full py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    Show more ({(filteredStaff.length - shownStaff.length).toLocaleString()} remaining)
                  </button>
                )}
              </>
            )}
          </section>
        </div>

        <LimitReachedModal
          open={!!limitModal}
          onClose={() => setLimitModal(null)}
          message={limitModal || ""}
          userRole={userRole}
        />

        <BulkImportDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          title="Import Staff"
          templateHeaders={["full_name", "email", "subject", "phone", "level"]}
          templateRows={[["Chukwu Eze", "chukwu@school.com", "Mathematics", "08012345678", "primary"]]}
          requiredFields={[
            { csvKey: "full_name", label: "full_name" },
            { csvKey: "email", label: "email" },
          ]}
          onImport={handleTeacherImport}
        />

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="w-full max-w-[95vw] sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5" />
                Add staff
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>First Name</Label>
                  <Input
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    placeholder="Chukwu"
                    className="mt-1.5 h-10 rounded-none"
                  />
                </div>
                <div>
                  <Label>Surname</Label>
                  <Input
                    value={form.surname}
                    onChange={(e) => setForm({ ...form, surname: e.target.value })}
                    placeholder="Eze"
                    className="mt-1.5 h-10 rounded-none"
                  />
                </div>
              </div>
              <div>
                <Label>Email</Label>
                <EmailInput
                  value={form.email}
                  onChange={(v) => setForm({ ...form, email: v })}
                  placeholder="chukwu@school.com"
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>
              <div>
                <Label>Subject</Label>
                <Input
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Mathematics"
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>
              <div>
                <Label>Phone</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: formatNigerianPhone(e.target.value) })}
                  placeholder="+2348012345678"
                  inputMode="tel"
                  className="mt-1.5 h-10 rounded-none"
                />
              </div>
              <div>
                <Label>Campus</Label>
                <p className="text-xs text-muted-foreground mt-1 mb-1.5">
                  Select the campus used for geo-fenced clock-in and staff filtering.
                </p>
                <div className="flex flex-wrap gap-2">
                  {campusOptions.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setForm({ ...form, level: lvl })}
                      className={`flex-1 min-w-[72px] px-3 py-2 rounded-none text-sm font-semibold border transition-colors duration-100 ease-out ${
                        (form.level || defaultCampus) === lvl
                          ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                          : "border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4]"
                      }`}
                    >
                      {lvl === "both"
                        ? "Both"
                        : lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)} className="rounded-none">
                Cancel
              </Button>
              <Button
                onClick={() =>
                  createMutation.mutate({
                    ...form,
                    level: form.level || defaultCampus,
                    full_name: upperName(`${form.first_name} ${form.surname}`.trim()),
                  })
                }
                loading={createMutation.isPending}
                disabled={!form.first_name || !form.surname || !form.email}
                className="rounded-none"
              >
                {createMutation.isPending ? "Adding..." : "Add staff"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ArchiveRecordDialog
          open={archiveOpen}
          onClose={() => setArchiveOpen(false)}
          schoolId={school?.id}
          recordType="teacher"
          recordIds={selectedIds}
          onArchived={() => {
            setSelectedIds([]);
            setSelectMode(false);
            qc.invalidateQueries({ queryKey: ["teachers"] });
            qc.invalidateQueries({ queryKey: ["school-archive"] });
          }}
        />

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} allowDesktop />
      </div>
    </PullToRefresh>
  );
}