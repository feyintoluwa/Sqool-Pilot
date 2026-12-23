import { useState, useMemo, useEffect } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { UserPlus, Pencil } from "@/lib/icons";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useNotifications } from "@/hooks/useNotifications";
import { checkStudentLimit } from "@/components/subscription/LimitGuard";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import BulkImportDialog from "@/components/shared/BulkImportDialog";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import StudentForm from "@/components/students/StudentForm";
import ArchiveRecordDialog from "@/components/admin/ArchiveRecordDialog";
import StudentProfileModal from "@/components/students/StudentProfileModal";
import { upperName } from "@/lib/nameCase";
import { useSchoolDepartments, departmentLabel, normalizeDepartmentCode } from "@/lib/departments";
import { isSeniorSecondaryClass, syncStudentTermEnrollments } from "@/lib/subjectEnrollment";
import { resolveAdmissionNumberOnSave } from "@/lib/admissionNumber";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const PAGE_STEP = 30;

// Completion tracking: fields that constitute a "complete" student record
const COMPLETENESS_FIELDS = [
  "full_name",
  "admission_number",
  "date_of_birth",
  "gender",
  "class_id",
  "parent_name",
  "parent_email",
  "parent_phone",
  "address",
];

function getCompletionRate(data) {
  const filled = COMPLETENESS_FIELDS.filter((f) => data[f] && String(data[f]).trim() !== "");
  return Math.round((filled.length / COMPLETENESS_FIELDS.length) * 100);
}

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

function formatHomeroomName(fullName) {
  if (!fullName) return "";
  const honorifics = new Set(["mr", "mr.", "mrs", "mrs.", "ms", "ms.", "miss", "dr", "dr.", "prof", "prof."]);
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((p) => !honorifics.has(p.toLowerCase()));
  if (parts.length === 0) return fullName.trim();
  if (parts.length === 1) return parts[0];
  return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
}

function compactClassLabel(name) {
  const raw = (name || "").trim();
  if (!raw) return "Class";
  const gradeMatch = raw.match(/^grade\s*(\d+[a-z]?)$/i);
  if (gradeMatch) return `G${gradeMatch[1].toUpperCase()}`;
  const primaryMatch = raw.match(/^primary\s*(\d+[a-z]?)$/i);
  if (primaryMatch) return `P${primaryMatch[1].toUpperCase()}`;
  const nurseryMatch = raw.match(/^nursery\s*(\d+[a-z]?)$/i);
  if (nurseryMatch) return `N${nurseryMatch[1].toUpperCase()}`;
  return raw;
}

function formatStudentTag(student) {
  const code = (student?.admission_number || student?.student_id || "").trim();
  if (!code) return "";
  return code.startsWith("#") ? code : `#${code}`;
}

function getStudentBadge(student, todayStatus) {
  if (student?.status === "inactive") {
    return {
      label: "Inactive",
      className: "bg-[#FFDAD6] text-[#93000A]",
    };
  }
  if (student?.status === "transferred") {
    return {
      label: "Transferred",
      className: "bg-[#FEF3C7] text-[#78350F]",
    };
  }
  if (student?.status === "graduated") {
    return {
      label: "Graduated",
      className: "bg-[#DBE1FF] text-[#1B2E5F]",
    };
  }

  if (todayStatus === "present") {
    return { label: "In", className: "bg-[#DCFCE7] text-[#14532D]" };
  }
  if (todayStatus === "late") {
    return { label: "Late", className: "bg-[#FEF3C7] text-[#78350F]" };
  }
  if (todayStatus === "absent") {
    return { label: "Absent", className: "bg-[#FFDAD6] text-[#93000A]" };
  }
  if (todayStatus === "excused") {
    return { label: "Excused", className: "bg-[#DBE1FF] text-[#1B2E5F]" };
  }

  return { label: "Active", className: "bg-[#DCFCE7] text-[#14532D]" };
}

export default function Students() {
  const { school, adminLevel, isMultiLevel, loading: schoolLoading } = useSchoolContext();
  const isScopedAdmin = adminLevel === "primary" || adminLevel === "secondary";
  const navigate = useNavigate();
  // The royal blue band runs behind the phone's status bar.
  useStatusBarTint("#0A52D4");
  const { subscription, userRole } = useSubscription(school?.id);
  const { totalUnread } = useNotifications();
  const { departments: schoolDepartments } = useSchoolDepartments(school?.id);
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  const [open, setOpen] = useState(false);
  const [editStudent, setEditStudent] = useState(null);
  const [viewStudent, setViewStudent] = useState(null);
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all"); // "all" | "primary" | "secondary"
  const [limitModal, setLimitModal] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const toggleSelectStudent = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const today = format(new Date(), "yyyy-MM-dd");

  useEffect(() => {
    setVisibleCount(PAGE_STEP);
  }, [search, filterTab]);

  const { data: students = [], isLoading } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Student.filter({ school_id: school.id }).then((r) =>
            (Array.isArray(r) ? r : r?.items || []).filter((s) => !s.is_archived)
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

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Teacher.filter({ school_id: school.id }).then((r) =>
            (Array.isArray(r) ? r : r?.items || []).filter((t) => !t.is_archived)
          )
        : [],
    enabled: !!school,
  });

  const { data: todayAttendance = [] } = useQuery({
    queryKey: ["attendance-today-directory", school?.id, today],
    queryFn: () =>
      school
        ? base44.entities.Attendance.filter(
            { school_id: school.id, date: today },
            { limit: 5000, fields: ["student_id", "status", "date"] }
          ).then((r) => (Array.isArray(r) ? r : r?.items || []))
        : [],
    enabled: !!school,
  });

  const { data: allSubjects = [] } = useQuery({
    queryKey: ["subjects", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Subject.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AcademicYear.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  const resolveCurrentSessionTerm = () => {
    const yr = academicYears.find((y) => y.is_current) || academicYears[0] || null;
    let activeTerm = "term_1";
    if (Array.isArray(yr?.terms)) {
      const idx = yr.terms.findIndex(
        (t) => t.is_active || (t.start_date <= today && t.end_date >= today)
      );
      if (idx >= 0 && idx <= 2) activeTerm = `term_${idx + 1}`;
    }
    return { yearId: yr?.id || "default", term: activeTerm };
  };

  // Helper: ensure a ParentStudentLink exists for a given student + parent email
  const ensureParentLink = async (studentId, studentName, parentEmail) => {
    if (!parentEmail) return;
    const email = parentEmail.toLowerCase().trim();
    const existingRaw = await base44.entities.ParentStudentLink.filter({
      school_id: school.id,
      student_id: studentId,
    });
    const existing = Array.isArray(existingRaw) ? existingRaw : existingRaw?.items || [];
    const alreadyLinked = existing.find((l) => l.parent_email?.toLowerCase().trim() === email);
    if (!alreadyLinked) {
      await base44.entities.ParentStudentLink.create({
        school_id: school.id,
        parent_id: email,
        parent_email: email,
        student_id: studentId,
        student_name: studentName || "",
        relationship: "Guardian",
      });
      try {
        await base44.functions.invoke("claimAppRole", {
          role: "sync_parent_links",
          email,
          school_id: school.id,
        });
      } catch (_) {}
    }
  };

  const createMutation = useMutation({
    mutationFn: async (rawData) => {
      const { _adm_auto_suggested, ...data } = rawData;
      if (data.admission_number?.trim()) {
        const resolved = await resolveAdmissionNumberOnSave({
          schoolId: school.id,
          admissionNumber: data.admission_number.trim(),
          autoSuggested: Boolean(_adm_auto_suggested),
        });
        data.admission_number = resolved.admission_number;
        if (resolved.adjusted) {
          toast.info(`Admission number updated to ${resolved.admission_number}`, {
            description: `${resolved.previous} was just assigned by another staff member.`,
          });
        }
      }
      const student = await base44.entities.Student.create({
        ...data,
        school_id: school.id,
        status: "active",
      });
      await ensureParentLink(student.id, data.full_name, data.parent_email, data.parent_name);
      const cls = classes.find((c) => c.id === data.class_id);
      if (cls) {
        const { yearId, term } = resolveCurrentSessionTerm();
        const clsSubjects = allSubjects.filter((s) => s.class_id === cls.id);
        await syncStudentTermEnrollments({
          base44,
          schoolId: school.id,
          student,
          cls,
          classSubjects: clsSubjects,
          academicYearId: yearId,
          term,
        }).catch(() => {});
        await base44.functions
          .invoke("feeOperations", {
            action: "sync_student_fees",
            school_id: school.id,
            student_id: student.id,
            academic_year_id: yearId !== "default" ? yearId : undefined,
            term,
          })
          .catch(() => {});
      }
      return student;
    },
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ["students", school?.id] });
      const prev = qc.getQueryData(["students", school?.id]);
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        ...data,
        school_id: school.id,
        status: "active",
      };
      qc.setQueryData(["students", school?.id], (old = []) => [...old, optimistic]);
      return { prev };
    },
    onSuccess: () => {
      setOpen(false);
      toast.success("Student enrolled");
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(["students", school?.id], ctx.prev);
      toast.error(_err?.message || "Couldn't enroll student. Try again.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data: rawData }) => {
      const { _adm_auto_suggested: _unused, ...data } = rawData;
      if (data.admission_number?.trim()) {
        const resolved = await resolveAdmissionNumberOnSave({
          schoolId: school.id,
          admissionNumber: data.admission_number.trim(),
          autoSuggested: false,
          excludeStudentId: id,
        });
        data.admission_number = resolved.admission_number;
      }
      await base44.entities.Student.update(id, data);
      await ensureParentLink(id, data.full_name, data.parent_email, data.parent_name);
      const cls = classes.find((c) => c.id === data.class_id);
      if (cls) {
        const { yearId, term } = resolveCurrentSessionTerm();
        const clsSubjects = allSubjects.filter((s) => s.class_id === cls.id);
        await syncStudentTermEnrollments({
          base44,
          schoolId: school.id,
          student: { ...data, id },
          cls,
          classSubjects: clsSubjects,
          academicYearId: yearId,
          term,
        }).catch(() => {});
      }
      await base44.functions
        .invoke("feeOperations", {
          action: "sync_student_fees",
          school_id: school.id,
          student_id: id,
        })
        .catch(() => {});
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      toast.success("Student updated");
      const completionRate = getCompletionRate(data);
      base44.analytics.track({
        eventName: "student_record_update_completed",
        properties: {
          completion_rate: completionRate,
          is_fully_complete: completionRate === 100,
          has_parent_contact: !!(data.parent_email || data.parent_phone),
          has_medical_info: !!(data.blood_group || data.medical_notes),
        },
      });
    },
    onError: (_err) => {
      toast.error(_err?.message || "Couldn't update student. Try again.");
    },
  });

  const handleStudentImport = async (rows) => {
    let success = 0;
    let failed = 0;
    const errors = [];
    const existingAdm = new Set(students.filter((s) => s.admission_number).map((s) => s.admission_number));
    const batchAdm = new Set();
    for (const row of rows) {
      const limitCheck = checkStudentLimit(subscription, students.length + success);
      if (limitCheck) {
        failed++;
        errors.push(`Row skipped: ${limitCheck.message}`);
        continue;
      }
      const first = (row.first_name || "").trim();
      const last = (row.surname || row.last_name || "").trim();
      const name = upperName(`${first} ${last}`.trim() || (row.full_name || row.name || "").trim());
      if (!name) {
        failed++;
        errors.push("Row skipped: missing first_name and surname");
        continue;
      }
      const admNum = (row.admission_number || "").trim();
      if (admNum) {
        if (existingAdm.has(admNum)) {
          failed++;
          errors.push(`Duplicate admission number: ${admNum} (already in use)`);
          continue;
        }
        if (batchAdm.has(admNum)) {
          failed++;
          errors.push(`Duplicate admission number: ${admNum} (appears more than once in file)`);
          continue;
        }
        batchAdm.add(admNum);
      }
      const matchedClass = classes.find(
        (c) => c.name?.toLowerCase() === (row.class_name || row.class || "").toLowerCase()
      );
      const rawDept = normalizeDepartmentCode(row.department || "");
      const payload = {
        full_name: name,
        school_id: school.id,
        status: "active",
        gender: row.gender || undefined,
        religion: row.religion || undefined,
        department:
          matchedClass && !isSeniorSecondaryClass(matchedClass)
            ? undefined
            : rawDept || undefined,
        admission_number: row.admission_number || undefined,
        date_of_birth: row.date_of_birth || undefined,
        parent_name: row.parent_name ? upperName(row.parent_name) : undefined,
        parent_email: row.parent_email || undefined,
        parent_phone: row.parent_phone || undefined,
        address: row.address || undefined,
        class_id: matchedClass?.id || undefined,
      };
      Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);
      const student = await base44.entities.Student.create(payload);
      if (payload.parent_email) {
        await ensureParentLink(student.id, name, payload.parent_email, payload.parent_name);
      }
      if (matchedClass) {
        const { yearId, term } = resolveCurrentSessionTerm();
        await syncStudentTermEnrollments({
          base44,
          schoolId: school.id,
          student,
          cls: matchedClass,
          classSubjects: allSubjects.filter((s) => s.class_id === matchedClass.id),
          academicYearId: yearId,
          term,
        }).catch(() => {});
      }
      success++;
    }
    qc.invalidateQueries({ queryKey: ["students"] });
    qc.invalidateQueries({ queryKey: ["parent-links"] });
    return { success, failed, errors };
  };

  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) =>
        (a.name || "").localeCompare(b.name || "", undefined, { numeric: true, sensitivity: "base" })
      ),
    [classes]
  );

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const todayAttendanceMap = useMemo(() => {
    const map = new Map();
    todayAttendance.forEach((a) => {
      if (a.student_id) map.set(a.student_id, a.status);
    });
    return map;
  }, [todayAttendance]);

  const effectiveLevelFilter = isScopedAdmin ? adminLevel : levelFilter;

  // Filter tabs: All + sorted classes (scoped by effectiveLevelFilter in multi-level schools or sub-admin scope)
  const filterTabs = useMemo(() => {
    const levelClasses =
      effectiveLevelFilter === "all"
        ? sortedClasses
        : sortedClasses.filter((c) => c.level === effectiveLevelFilter);
    if (levelClasses.length > 0) {
      return [
        { key: "all", label: "All", fullLabel: "All classes" },
        ...levelClasses.map((c) => ({
          key: c.id,
          label: compactClassLabel(c.name),
          fullLabel: c.name,
        })),
      ];
    }
    return [
      { key: "all", label: "All", fullLabel: "All students" },
      { key: "status:active", label: "Active", fullLabel: "Active" },
      { key: "status:transferred", label: "Trans.", fullLabel: "Transferred" },
      { key: "status:graduated", label: "Grad.", fullLabel: "Graduated" },
      { key: "status:inactive", label: "Inact.", fullLabel: "Inactive" },
    ];
  }, [sortedClasses, effectiveLevelFilter]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, "");
    const statusOrder = { active: 0, graduated: 1, transferred: 2, inactive: 3 };

    return students
      .filter((s) => {
        if (effectiveLevelFilter !== "all") {
          const cls = classMap.get(s.class_id);
          if (cls?.level !== effectiveLevelFilter) return false;
        }
        if (filterTab === "all") return true;
        if (filterTab.startsWith("status:")) {
          const target = filterTab.slice(7);
          return (s.status || "active") === target;
        }
        return s.class_id === filterTab;
      })
      .filter((s) => {
        if (!q) return true;
        const clsName = classMap.get(s.class_id)?.name || "";
        return (
          s.full_name?.toLowerCase().includes(q) ||
          s.admission_number?.toLowerCase().includes(q) ||
          s.student_id?.toLowerCase().includes(q) ||
          clsName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const sa = statusOrder[a.status || "active"] ?? 0;
        const sb = statusOrder[b.status || "active"] ?? 0;
        if (sa !== sb) return sa - sb;
        return (a.full_name || "").localeCompare(b.full_name || "");
      });
  }, [students, filterTab, effectiveLevelFilter, search, classMap]);

  const shownStudents = useMemo(
    () => filteredStudents.slice(0, visibleCount),
    [filteredStudents, visibleCount]
  );

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);

  const classRangeSummary = useMemo(() => {
    if (sortedClasses.length === 0) return "";
    if (sortedClasses.length === 1) return sortedClasses[0].name;
    return `${sortedClasses[0].name}–${sortedClasses[sortedClasses.length - 1].name}`;
  }, [sortedClasses]);

  const unassignedSeniorCount = useMemo(
    () =>
      students.filter((s) => {
        if (["inactive", "transferred", "graduated"].includes(s.status)) return false;
        const cls = classMap.get(s.class_id);
        return isSeniorSecondaryClass(cls) && !normalizeDepartmentCode(s.department);
      }).length,
    [students, classMap]
  );

  const handleOpenEnroll = () => {
    const check = checkStudentLimit(subscription, students.length);
    if (check) {
      setLimitModal(check.message);
      return;
    }
    navigate("/admin/students/enroll");
  };

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["students", school?.id] }),
      qc.invalidateQueries({ queryKey: ["classes", school?.id] }),
      qc.invalidateQueries({ queryKey: ["teachers", school?.id] }),
      qc.invalidateQueries({ queryKey: ["attendance-today-directory", school?.id] }),
    ]);

  if (schoolLoading) return <PageSkeleton variant="band" rows={6} label="Loading student directory" />;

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
              <span className="text-[12px] leading-[16px] text-white truncate">
                {students.length.toLocaleString()} enrolled
                {classRangeSummary ? ` · ${classRangeSummary}` : ""}
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Student directory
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
          {unassignedSeniorCount > 0 && (
            <section className="bg-[#FEF3C7] border-b lg:border border-[#D97706] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon name="warning" style={{ fontSize: "18px" }} className="text-[#78350F] shrink-0" />
                <span className="text-[12px] font-semibold text-[#78350F]">
                  {unassignedSeniorCount} senior secondary student
                  {unassignedSeniorCount === 1 ? " has" : "s have"} no department assigned — flagged for review.
                </span>
              </div>
              <Link
                to="/admin/subjects"
                className="text-[12px] font-bold text-[#78350F] underline shrink-0"
              >
                Bulk assign in Departments &amp; Subjects →
              </Link>
            </section>
          )}

          {/* Search & Grade Filter Strip */}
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
                aria-label="Filter students by name or ID"
                placeholder="Search name or student ID..."
                className="w-full bg-transparent border-0 px-2 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] dark:placeholder:text-[#8D90A0] focus:outline-none focus:ring-0 rounded-none"
              />
            </div>

            {isScopedAdmin ? (
              <div className="px-3 py-1.5 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 border border-[#0A52D4]/30 text-[11px] font-semibold uppercase tracking-[0.5px] text-[#0A52D4] dark:text-[#B4C5FF]">
                {adminLevel === "primary" ? "Primary Campus View" : "Secondary Campus View"}
              </div>
            ) : isMultiLevel && (
              <div
                role="tablist"
                aria-label="Filter by campus level"
                className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
              >
                {[
                  { key: "all", label: "All Campuses" },
                  { key: "primary", label: "Primary" },
                  { key: "secondary", label: "Secondary" },
                ].map((lv) => {
                  const active = levelFilter === lv.key;
                  return (
                    <button
                      key={lv.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setLevelFilter(lv.key);
                        setFilterTab("all");
                      }}
                      className={`py-1.5 px-2 text-[11px] font-semibold uppercase tracking-[0.5px] rounded-none transition-colors ${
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
              aria-label="Filter by grade"
              className="flex overflow-x-auto scrollbar-thin border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
            >
              {filterTabs.map((tab) => {
                const selected = filterTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    title={tab.fullLabel}
                    aria-selected={selected}
                    onClick={() => setFilterTab(tab.key)}
                    className={`flex-1 min-w-[58px] py-2 px-2 text-center rounded-none whitespace-nowrap transition-colors duration-100 ${
                      selected
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    }`}
                  >
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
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
                onClick={handleOpenEnroll}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003CA4]"
              >
                <Icon name="person_add" style={{ fontSize: "18px" }} />
                <span>Enroll student</span>
              </button>
            </div>
          </section>

          {/* Student Roster List */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  ROSTER
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Active students
                </h2>
              </div>
              <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                Showing {shownStudents.length.toLocaleString()} of {students.length.toLocaleString()}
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
            ) : shownStudents.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 flex flex-col items-center justify-center text-center gap-3">
                <span className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
                  {students.length === 0
                    ? "No students enrolled yet."
                    : "No students match your current search or filter."}
                </span>
                {students.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenEnroll}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
                  >
                    <Icon name="person_add" style={{ fontSize: "18px" }} />
                    <span>Enroll student</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setFilterTab("all");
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
                  {shownStudents.map((student) => {
                    const cls = classMap.get(student.class_id);
                    const primaryTeacherId =
                      cls?.teacher_id ||
                      (Array.isArray(cls?.teacher_ids) && cls.teacher_ids.length > 0
                        ? cls.teacher_ids[0]
                        : null);
                    const teacher = primaryTeacherId ? teacherMap.get(primaryTeacherId) : null;
                    const homeroomShort = teacher ? formatHomeroomName(teacher.full_name) : "";
                    const classLabel = cls?.name || "Unassigned class";
                    const isSeniorCls = isSeniorSecondaryClass(cls);
                    const deptCode = normalizeDepartmentCode(student.department);
                    const deptDisplay = isSeniorCls
                      ? deptCode
                        ? departmentLabel(deptCode, schoolDepartments)
                        : "Needs Dept"
                      : "";
                    const classWithDept = deptDisplay ? `${classLabel} (${deptDisplay})` : classLabel;
                    const secondaryLine = homeroomShort
                      ? `${classWithDept} · Homeroom ${homeroomShort}`
                      : student.parent_name
                        ? `${classWithDept} · Guardian ${student.parent_name}`
                        : classWithDept;

                    const idTag = formatStudentTag(student);
                    const badge = getStudentBadge(student, todayAttendanceMap.get(student.id));
                    const isChecked = selectedIds.includes(student.id);

                    return (
                      <li key={student.id} className="flex items-center gap-2">
                        {selectMode && (
                          <input
                            type="checkbox"
                            aria-label={`Select ${student.full_name}`}
                            checked={isChecked}
                            onChange={() => toggleSelectStudent(student.id)}
                            className="w-4 h-4 accent-[#0A52D4] rounded-none shrink-0"
                          />
                        )}
                        <Link
                          to={`/admin/students/${student.id}`}
                          className="flex-1 min-w-0 py-3 flex items-center justify-between gap-3 hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-10 h-10 bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF] flex items-center justify-center rounded-none shrink-0">
                              <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold">
                                {getInitials(student.full_name)}
                              </span>
                            </div>

                            <div className="flex flex-col gap-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  style={FONT_HEADLINE}
                                  className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                                >
                                  {student.full_name}
                                </span>
                                {idTag && (
                                  <span
                                    style={FONT_MONO}
                                    className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#737686] dark:text-[#8D90A0] shrink-0"
                                  >
                                    {idTag}
                                  </span>
                                )}
                              </div>
                              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                                {secondaryLine}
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

                {filteredStudents.length > shownStudents.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
                    className="w-full py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    Show more ({(filteredStudents.length - shownStudents.length).toLocaleString()} remaining)
                  </button>
                )}
              </>
            )}
          </section>
        </div>

        {/* Enroll dialog */}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5" />
                Enroll student
              </DialogTitle>
            </DialogHeader>
            <StudentForm
              classes={classes}
              existingStudents={students}
              existingAdmissionNumbers={students
                .filter((s) => s.admission_number)
                .map((s) => s.admission_number)}
              onSubmit={(data) => createMutation.mutate(data)}
              onCancel={() => setOpen(false)}
              isPending={createMutation.isPending}
            />
          </DialogContent>
        </Dialog>

        {/* Edit dialog */}
        {editStudent && (
          <Dialog
            open
            onOpenChange={(o) => {
              if (!o) setEditStudent(null);
            }}
          >
            <DialogContent className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Pencil className="h-5 w-5" />
                  Edit Student
                </DialogTitle>
              </DialogHeader>
              <StudentForm
                classes={classes}
                existingStudents={students}
                existingAdmissionNumbers={students
                  .filter((s) => s.admission_number && s.id !== editStudent.id)
                  .map((s) => s.admission_number)}
                initial={editStudent}
                submitLabel="Save changes"
                isPending={updateMutation.isPending}
                onCancel={() => {
                  base44.analytics.track({
                    eventName: "student_record_edit_cancelled",
                    properties: { initial_completion_rate: getCompletionRate(editStudent) },
                  });
                  setEditStudent(null);
                }}
                onSubmit={(data) =>
                  updateMutation.mutate(
                    { id: editStudent.id, data },
                    { onSuccess: () => setEditStudent(null) }
                  )
                }
              />
            </DialogContent>
          </Dialog>
        )}

        {/* Profile modal */}
        {viewStudent && (
          <StudentProfileModal
            student={viewStudent}
            classes={classes}
            onClose={() => setViewStudent(null)}
          />
        )}

        <LimitReachedModal
          open={!!limitModal}
          onClose={() => setLimitModal(null)}
          message={limitModal || ""}
          userRole={userRole}
        />

        <BulkImportDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          title="Import Students"
          templateHeaders={[
            "first_name",
            "surname",
            "gender",
            "religion",
            "date_of_birth",
            "admission_number",
            "class_name",
            "parent_name",
            "parent_email",
            "parent_phone",
            "address",
          ]}
          templateRows={[
            [
              "Chukwu",
              "Eze",
              "male",
              "christian",
              "2010-05-14",
              "ADM001",
              "JSS1",
              "Ngozi Eze",
              "ngozi@email.com",
              "08012345678",
              "12 Allen Avenue, Lagos",
            ],
          ]}
          requiredFields={[{ csvKey: "first_name", label: "first_name" }]}
          onImport={handleStudentImport}
        />

        <ArchiveRecordDialog
          open={archiveOpen}
          onClose={() => setArchiveOpen(false)}
          schoolId={school?.id}
          recordType="student"
          recordIds={selectedIds}
          onArchived={() => {
            setSelectedIds([]);
            setSelectMode(false);
            qc.invalidateQueries({ queryKey: ["students"] });
            qc.invalidateQueries({ queryKey: ["school-archive"] });
          }}
        />

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} allowDesktop />
      </div>
    </PullToRefresh>
  );
}