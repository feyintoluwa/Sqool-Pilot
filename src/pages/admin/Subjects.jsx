import { useState, useMemo, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAuth } from "@/lib/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import PageSkeleton from "@/components/shared/PageSkeleton";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import MultiClassPicker from "@/components/subjects/MultiClassPicker";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import StudentSubjectEnrollmentModal from "@/components/students/StudentSubjectEnrollmentModal";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { archiveAndDelete } from "@/lib/recycleBin";
import {
  DEFAULT_DEPARTMENTS,
  useSchoolDepartments,
  normalizeDepartmentCode,
  departmentLabel,
} from "@/lib/departments";
import {
  isSeniorSecondaryClass,
  classifySubject,
  normalizeSubjectKey,
  resolveStudentEnrolledSubjects,
  syncStudentTermEnrollments,
} from "@/lib/subjectEnrollment";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

function getSchoolInitials(name) {
  const words = (name || "School")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function Subjects() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  const [notifOpen, setNotifOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("departments"); // "departments" | "compulsory" | "allocations"

  // Department CRUD state
  const { rawDepartments, departments, isLoading: deptsLoading } = useSchoolDepartments(school?.id);
  const seededSchoolRef = useRef("");
  const [deptDialogOpen, setDeptDialogOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ name: "", description: "" });
  const [deletingDept, setDeletingDept] = useState(null);
  const [selectedDeptCode, setSelectedDeptCode] = useState("science");

  // Subject CRUD state
  const [filterClass, setFilterClass] = useState("all");
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [subjectForm, setSubjectForm] = useState({
    name: "",
    category: "compulsory", // "compulsory" | "department"
    department_codes: [],
    class_ids: [],
    teacher_id: "",
  });
  const [editSubject, setEditSubject] = useState(null);
  const [editForm, setEditForm] = useState({
    name: "",
    teacher_id: "",
    category: "compulsory",
    department_codes: [],
  });

  // Student Allocations & Bulk Assignment state
  const { currentYear: activeSchoolYear, currentTermValue: activeSchoolTerm } = useSchoolContext();
  const [allocYearId, setAllocYearId] = useState("");
  const [allocTerm, setAllocTerm] = useState("term_1");
  const [allocSynced, setAllocSynced] = useState(false);

  useEffect(() => {
    if (allocSynced) return;
    if (activeSchoolYear?.id && !allocYearId) setAllocYearId(activeSchoolYear.id);
    if (activeSchoolTerm) {
      setAllocTerm(activeSchoolTerm);
      if (activeSchoolYear?.id) setAllocSynced(true);
    }
  }, [activeSchoolYear, activeSchoolTerm, allocYearId, allocSynced]);
  const [allocClassFilter, setAllocClassFilter] = useState("all");
  const [allocDeptFilter, setAllocDeptFilter] = useState("all"); // "all" | "unassigned" | deptCode
  const [allocSearch, setAllocSearch] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [bulkDeptCode, setBulkDeptCode] = useState("science");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [syncingClass, setSyncingClass] = useState(false);
  const [enrollmentModalStudent, setEnrollmentModalStudent] = useState(null);

  const { data: subjects = [], isLoading: subjectsLoading } = useQuery({
    queryKey: ["subjects", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Subject.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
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
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Student.filter({ school_id: school.id }).then((r) =>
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

  useEffect(() => {
    if (!allocYearId && academicYears.length > 0) {
      const curr = academicYears.find((y) => y.is_current) || academicYears[0];
      if (curr?.id) setAllocYearId(curr.id);
    }
  }, [academicYears, allocYearId]);

  useEffect(() => {
    if (departments.length > 0 && !departments.some((d) => d.code === selectedDeptCode)) {
      setSelectedDeptCode(departments[0].code);
    }
    if (departments.length > 0 && !departments.some((d) => d.code === bulkDeptCode)) {
      setBulkDeptCode(departments[0].code);
    }
  }, [departments, selectedDeptCode, bulkDeptCode]);

  // One-time safe seed of Science, Arts, Commercial Department entities for schools with 0 rows
  useEffect(() => {
    if (!school?.id || deptsLoading) return;
    const rows = Array.isArray(rawDepartments) ? rawDepartments : [];
    if (rows.length === 0 && seededSchoolRef.current !== school.id) {
      seededSchoolRef.current = school.id;
      base44.entities.Department.bulkCreate(
        DEFAULT_DEPARTMENTS.map((d) => ({
          school_id: school.id,
          name: d.name,
          code: d.code,
          description: `${d.name} academic department`,
          is_default: true,
        }))
      )
        .then(() => qc.invalidateQueries({ queryKey: ["departments", school.id] }))
        .catch(() => {});
    }
  }, [school?.id, deptsLoading, rawDepartments, qc]);

  const effectiveAllocYear = allocYearId || "default";

  const { data: termEnrollments = [] } = useQuery({
    queryKey: ["class-subject-enrollments", school?.id, effectiveAllocYear, allocTerm],
    queryFn: () =>
      school
        ? base44.entities.StudentSubjectEnrollment.filter({
            school_id: school.id,
            academic_year_id: effectiveAllocYear,
            term: allocTerm,
          }).then((r) => (Array.isArray(r) ? r : r?.items || []))
        : [],
    enabled: !!school,
  });

  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) =>
        (a.name || "").localeCompare(b.name || "", undefined, { numeric: true })
      ),
    [classes]
  );
  const seniorClasses = useMemo(
    () => sortedClasses.filter((c) => isSeniorSecondaryClass(c)),
    [sortedClasses]
  );
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const getClassName = (id) => classMap.get(id)?.name || "—";
  const getTeacherName = (id) => teachers.find((t) => t.id === id)?.full_name || "Unassigned";

  // ── Department Mutations ───────────────────────────────────────────────────
  const saveDeptMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = deptForm.name.trim();
      if (!trimmedName) throw new Error("Enter a department name");
      const code = editingDept
        ? editingDept.code
        : normalizeDepartmentCode(trimmedName);
      if (!code) throw new Error("Department name must contain letters or numbers");

      if (!editingDept && departments.some((d) => d.code === code)) {
        throw new Error(`A department matching "${trimmedName}" already exists.`);
      }

      if (editingDept?.id) {
        return base44.entities.Department.update(editingDept.id, {
          name: trimmedName,
          description: deptForm.description.trim(),
        });
      }
      return base44.entities.Department.create({
        school_id: school.id,
        name: trimmedName,
        code,
        description: deptForm.description.trim(),
        is_default: false,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["departments", school?.id] });
      setDeptDialogOpen(false);
      setEditingDept(null);
      setDeptForm({ name: "", description: "" });
      toast.success(editingDept ? "Department updated" : "Department created");
    },
    onError: (err) => toast.error(err?.message || "Could not save department."),
  });

  const deleteDeptMutation = useMutation({
    mutationFn: async (dept) => {
      const assignedStudents = students.filter(
        (s) =>
          !["inactive", "transferred", "graduated"].includes(s.status) &&
          normalizeDepartmentCode(s.department) === dept.code
      );
      if (assignedStudents.length > 0) {
        throw new Error(
          `Cannot delete ${dept.label}: ${assignedStudents.length} active student(s) are assigned to it. Reassign those students first.`
        );
      }
      // Detach this department code from any multi-department subjects or remove single-department subjects?
      // Safely remove only the deleted code from department_codes so subjects & historical results are never lost!
      const affectedSubjects = subjects.filter((s) =>
        (s.department_codes || []).map(normalizeDepartmentCode).includes(dept.code)
      );
      await Promise.all(
        affectedSubjects.map((s) => {
          const remaining = (s.department_codes || [])
            .map(normalizeDepartmentCode)
            .filter((c) => c !== dept.code);
          return base44.entities.Subject.update(s.id, {
            department_codes: remaining,
            category: remaining.length > 0 ? "department" : "elective",
            is_compulsory: false,
          });
        })
      );
      if (dept.id) {
        await archiveAndDelete("Department", dept, user);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["departments", school?.id] });
      qc.invalidateQueries({ queryKey: ["subjects", school?.id] });
      setDeletingDept(null);
      toast.success("Department deleted");
    },
    onError: (err) => {
      setDeletingDept(null);
      toast.error(err?.message || "Could not delete department.");
    },
  });

  // ── Subject Mutations (Enforcing Compulsory vs Department Separation) ──────
  const createSubjectMutation = useMutation({
    mutationFn: async (data) => {
      const trimmed = data.name.trim();
      const normKey = normalizeSubjectKey(trimmed);
      if (!trimmed) throw new Error("Enter a subject name");
      if (!data.class_ids || data.class_ids.length === 0) {
        throw new Error("Select at least one class");
      }

      const isCompulsory = data.category === "compulsory";
      const deptCodes = isCompulsory
        ? []
        : (data.department_codes || []).map(normalizeDepartmentCode).filter(Boolean);

      if (!isCompulsory && deptCodes.length === 0) {
        throw new Error("Select at least one department for a department-specific subject");
      }

      const toCreate = [];
      const toUpdate = [];

      for (const cid of data.class_ids) {
        const existingInClass = subjects.find(
          (s) => s.class_id === cid && normalizeSubjectKey(s.name) === normKey
        );
        const clsName = getClassName(cid);

        if (existingInClass) {
          const existingCat = classifySubject(existingInClass);
          if (isCompulsory && existingCat === "department") {
            throw new Error(
              `"${trimmed}" is already a Department-specific subject in ${clsName}. Compulsory and department subjects must remain separate.`
            );
          }
          if (!isCompulsory && existingCat === "compulsory") {
            throw new Error(
              `"${trimmed}" is already designated as a Compulsory subject shared by all students in ${clsName}.`
            );
          }
          if (!isCompulsory && existingCat === "department") {
            // Merge department codes onto existing department subject in that class without creating duplicate rows!
            const mergedCodes = Array.from(
              new Set([
                ...(existingInClass.department_codes || []).map(normalizeDepartmentCode),
                ...deptCodes,
              ])
            );
            toUpdate.push({
              id: existingInClass.id,
              payload: {
                department_codes: mergedCodes,
                category: "department",
                is_compulsory: false,
                ...(data.teacher_id ? { teacher_id: data.teacher_id } : {}),
              },
            });
            continue;
          }
          // Already compulsory in this class — skip duplicate creation
          continue;
        }

        toCreate.push({
          name: trimmed,
          class_id: cid,
          school_id: school.id,
          teacher_id: data.teacher_id || "",
          category: isCompulsory ? "compulsory" : "department",
          is_compulsory: isCompulsory,
          department_codes: deptCodes,
        });
      }

      if (toUpdate.length === 0 && toCreate.length === 0) {
        throw new Error(`"${trimmed}" already exists in the selected class(es).`);
      }

      await Promise.all(
        toUpdate.map((u) => base44.entities.Subject.update(u.id, u.payload))
      );
      if (toCreate.length > 0) {
        await base44.entities.Subject.bulkCreate(toCreate);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["subjects"] });
      qc.invalidateQueries({ queryKey: ["class-subjects"] });
      setSubjectModalOpen(false);
      setSubjectForm({
        name: "",
        category: "compulsory",
        department_codes: [],
        class_ids: [],
        teacher_id: "",
      });
      toast.success("Subject saved");
    },
    onError: (err) => toast.error(err?.message || "Could not add subject."),
  });

  const updateSubjectMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      const isComp = data.category === "compulsory";
      const deptCodes = isComp
        ? []
        : (data.department_codes || []).map(normalizeDepartmentCode).filter(Boolean);
      if (!isComp && deptCodes.length === 0) {
        throw new Error("Select at least one department or mark as Compulsory.");
      }

      // Prevent duplicate subject name collision in the same class
      const target = subjects.find((s) => s.id === id);
      const normKey = normalizeSubjectKey(data.name);
      const conflict = subjects.find(
        (s) =>
          s.id !== id &&
          s.class_id === target?.class_id &&
          normalizeSubjectKey(s.name) === normKey
      );
      if (conflict) {
        throw new Error(`Another "${data.name.trim()}" record already exists in this class.`);
      }

      return base44.entities.Subject.update(id, {
        name: data.name.trim(),
        teacher_id: data.teacher_id || "",
        category: isComp ? "compulsory" : "department",
        is_compulsory: isComp,
        department_codes: deptCodes,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["subjects"] });
      qc.invalidateQueries({ queryKey: ["class-subjects"] });
      setEditSubject(null);
      toast.success("Subject updated");
    },
    onError: (err) => toast.error(err?.message || "Could not update subject."),
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: async (id) => {
      const record = subjects.find((s) => s.id === id);
      if (!record) throw new Error("Subject not found");
      await archiveAndDelete("Subject", record, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["subjects"] });
      qc.invalidateQueries({ queryKey: ["class-subjects"] });
      toast.success("Subject moved to Recycle Bin");
    },
  });

  // ── Derived Subject Views ──────────────────────────────────────────────────
  const compulsorySubjects = useMemo(
    () =>
      subjects
        .filter((s) => classifySubject(s) === "compulsory")
        .filter((s) => filterClass === "all" || s.class_id === filterClass),
    [subjects, filterClass]
  );

  const departmentSubjects = useMemo(
    () =>
      subjects
        .filter((s) => classifySubject(s) === "department")
        .filter((s) =>
          (s.department_codes || []).map(normalizeDepartmentCode).includes(selectedDeptCode)
        )
        .filter((s) => filterClass === "all" || s.class_id === filterClass),
    [subjects, selectedDeptCode, filterClass]
  );

  const subjectsByClassId = useMemo(() => {
    const map = new Map();
    subjects.forEach((s) => {
      if (!map.has(s.class_id)) map.set(s.class_id, []);
      map.get(s.class_id).push(s);
    });
    return map;
  }, [subjects]);

  // ── Senior Secondary Student Allocations & Review ──────────────────────────
  const activeStudents = useMemo(
    () =>
      students.filter((s) => !["inactive", "transferred", "graduated"].includes(s.status)),
    [students]
  );

  const seniorStudentRows = useMemo(() => {
    return activeStudents
      .map((student) => {
        const cls = classMap.get(student.class_id) || null;
        const isSenior = isSeniorSecondaryClass(cls);
        const classSubs = subjectsByClassId.get(student.class_id) || [];
        const resolved = resolveStudentEnrolledSubjects({
          student,
          cls,
          classSubjects: classSubs,
          enrollments: termEnrollments,
          academicYearId: effectiveAllocYear,
          term: allocTerm,
        });
        return {
          student,
          cls,
          isSenior,
          resolved,
        };
      })
      .filter((row) => {
        if (allocClassFilter !== "all" && row.student.class_id !== allocClassFilter) {
          return false;
        }
        // When "all" classes selected on Allocations tab, focus on Senior Secondary classes (or all if school has no SSS yet)
        if (allocClassFilter === "all" && seniorClasses.length > 0 && !row.isSenior) {
          return false;
        }
        if (allocDeptFilter === "unassigned") {
          return !normalizeDepartmentCode(row.student.department);
        }
        if (allocDeptFilter !== "all") {
          return normalizeDepartmentCode(row.student.department) === allocDeptFilter;
        }
        return true;
      })
      .filter((row) => {
        const q = allocSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          row.student.full_name?.toLowerCase().includes(q) ||
          row.student.admission_number?.toLowerCase().includes(q) ||
          row.cls?.name?.toLowerCase().includes(q)
        );
      });
  }, [
    activeStudents,
    classMap,
    subjectsByClassId,
    termEnrollments,
    effectiveAllocYear,
    allocTerm,
    allocClassFilter,
    allocDeptFilter,
    allocSearch,
    seniorClasses.length,
  ]);

  const unassignedSeniorCount = useMemo(
    () =>
      activeStudents.filter((s) => {
        const cls = classMap.get(s.class_id);
        return isSeniorSecondaryClass(cls) && !normalizeDepartmentCode(s.department);
      }).length,
    [activeStudents, classMap]
  );

  const toggleSelectStudent = (sid) => {
    setSelectedStudentIds((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = seniorStudentRows.map((r) => r.student.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedStudentIds.includes(id));
    if (allSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleBulkAssignDepartment = async () => {
    if (selectedStudentIds.length === 0 || !bulkDeptCode) return;
    setBulkBusy(true);
    try {
      const targetCode = normalizeDepartmentCode(bulkDeptCode);
      const targets = activeStudents.filter((s) => selectedStudentIds.includes(s.id));

      for (const st of targets) {
        await base44.entities.Student.update(st.id, { department: targetCode });
        const cls = classMap.get(st.class_id);
        if (cls) {
          await syncStudentTermEnrollments({
            base44,
            schoolId: school.id,
            student: { ...st, department: targetCode },
            cls,
            classSubjects: subjectsByClassId.get(cls.id) || [],
            academicYearId: effectiveAllocYear,
            term: allocTerm,
          });
        }
      }

      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["class-subject-enrollments"] });
      qc.invalidateQueries({ queryKey: ["student-subject-enrollments"] });
      setSelectedStudentIds([]);
      toast.success(
        `Assigned ${targets.length} student(s) to ${departmentLabel(targetCode, departments)} and allocated term subjects`
      );
    } catch (err) {
      toast.error(err?.message || "Bulk assignment failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSyncVisibleEnrollments = async () => {
    if (seniorStudentRows.length === 0) return;
    setSyncingClass(true);
    try {
      for (const row of seniorStudentRows) {
        if (!row.cls) continue;
        await syncStudentTermEnrollments({
          base44,
          schoolId: school.id,
          student: row.student,
          cls: row.cls,
          classSubjects: subjectsByClassId.get(row.cls.id) || [],
          academicYearId: effectiveAllocYear,
          term: allocTerm,
        });
      }
      qc.invalidateQueries({ queryKey: ["class-subject-enrollments"] });
      qc.invalidateQueries({ queryKey: ["student-subject-enrollments"] });
      toast.success(
        `Synchronized subject enrollments for ${seniorStudentRows.length} student(s)`
      );
    } catch (err) {
      toast.error(err?.message || "Could not synchronize enrollments.");
    } finally {
      setSyncingClass(false);
    }
  };

  const openAddSubjectModal = (mode) => {
    const isDeptMode = mode === "department";
    setSubjectForm({
      name: "",
      category: isDeptMode ? "department" : "compulsory",
      department_codes: isDeptMode && selectedDeptCode ? [selectedDeptCode] : [],
      class_ids:
        filterClass !== "all"
          ? [filterClass]
          : isDeptMode && seniorClasses.length > 0
            ? seniorClasses.map((c) => c.id)
            : [],
      teacher_id: "",
    });
    setSubjectModalOpen(true);
  };

  if (schoolLoading) return <PageSkeleton variant="band" rows={5} label="Loading subjects" />;

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);

  const renderSubjectGroups = (list, emptyText, addMode) => {
    if (subjectsLoading) {
      return (
        <div className="py-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
          Loading subjects…
        </div>
      );
    }
    if (list.length === 0) {
      return (
        <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 flex flex-col items-center justify-center text-center gap-3">
          <span className="text-[14px] text-[#434654] dark:text-[#C3C6D7]">{emptyText}</span>
          <button
            type="button"
            onClick={() => openAddSubjectModal(addMode)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4]"
          >
            <Icon name="add" style={{ fontSize: "18px" }} />
            <span>
              {addMode === "department" ? "Add department subject" : "Add compulsory subject"}
            </span>
          </button>
        </div>
      );
    }

    const grouped = list.reduce((acc, s) => {
      const cid = s.class_id || "none";
      if (!acc[cid]) acc[cid] = [];
      acc[cid].push(s);
      return acc;
    }, {});

    return (
      <div className="flex flex-col gap-4">
        {Object.entries(grouped).map(([classId, subs]) => (
          <div key={classId} className="border border-[#C3C6D7] dark:border-[#434654]">
            <div className="bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 border-b border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#191B23] dark:text-[#E1E2ED]">
                {getClassName(classId)}
              </span>
              <span className="text-[11px] font-mono text-[#434654] dark:text-[#C3C6D7]">
                {subs.length} subject{subs.length === 1 ? "" : "s"}
              </span>
            </div>

            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {subs.map((subj) => {
                const cat = classifySubject(subj);
                const deptTags = (subj.department_codes || [])
                  .map((c) => departmentLabel(c, departments))
                  .filter(Boolean);

                return (
                  <li
                    key={subj.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-[#1D1F27]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          style={FONT_HEADLINE}
                          className="text-[15px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                        >
                          {subj.name}
                        </span>
                        {cat === "compulsory" ? (
                          <span className="px-2 py-0.5 bg-[#DCFCE7] text-[#14532D] text-[10px] font-semibold uppercase">
                            Compulsory
                          </span>
                        ) : (
                          deptTags.map((dt) => (
                            <span
                              key={dt}
                              className="px-2 py-0.5 bg-[#DBE1FF] text-[#1B2E5F] text-[10px] font-semibold uppercase"
                            >
                              {dt}
                            </span>
                          ))
                        )}
                      </div>
                      <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                        Teacher: {getTeacherName(subj.teacher_id)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Edit subject"
                        onClick={() => {
                          setEditSubject(subj);
                          setEditForm({
                            name: subj.name,
                            teacher_id: subj.teacher_id || "",
                            category: classifySubject(subj) === "department" ? "department" : "compulsory",
                            department_codes: Array.isArray(subj.department_codes)
                              ? subj.department_codes.map(normalizeDepartmentCode)
                              : [],
                          });
                        }}
                        className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] inline-flex items-center justify-center text-[#434654] hover:text-[#0A52D4] hover:bg-[#F3F3FE]"
                      >
                        <Icon name="edit" style={{ fontSize: "16px" }} />
                      </button>
                      <button
                        type="button"
                        title="Delete subject"
                        onClick={() => deleteSubjectMutation.mutate(subj.id)}
                        className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] inline-flex items-center justify-center text-[#434654] hover:text-[#BA1A1A] hover:bg-[#FFDAD6]/40"
                      >
                        <Icon name="delete" style={{ fontSize: "16px" }} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    );
  };

  return (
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
                Academic Management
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
                  className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
                >
                  <Icon name="search" style={{ fontSize: "20px" }} />
                </button>
              )}
            />
            <button
              type="button"
              onClick={() => outletCtx.toggleSidebar?.()}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
            >
              <Icon name="menu" style={{ fontSize: "20px" }} />
            </button>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] leading-[16px] tabular-nums text-white truncate">
              {departments.length} department{departments.length === 1 ? "" : "s"} ·{" "}
              {subjects.length} class subject allocation{subjects.length === 1 ? "" : "s"}
            </span>
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] font-bold text-white text-balance"
            >
              Departments &amp; subjects
            </h1>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Notifications"
              className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4]"
            >
              <Icon name="notifications" style={{ fontSize: "20px" }} />
            </button>
            {totalUnread > 0 && (
              <span className="absolute top-1.5 right-1.5 inline-block w-2 h-2 bg-[#D97706] rounded-none pointer-events-none" />
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
        {/* Flagged Senior Secondary Students Alert */}
        {unassignedSeniorCount > 0 && (
          <section className="bg-[#FEF3C7] border-b lg:border border-[#D97706] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-7 h-7 bg-[#D97706] text-white flex items-center justify-center rounded-none shrink-0">
                <Icon name="warning" style={{ fontSize: "18px" }} />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#78350F]">
                  {unassignedSeniorCount} senior secondary student
                  {unassignedSeniorCount === 1 ? " is" : "s are"} missing a department assignment
                </p>
                <p className="text-[12px] text-[#78350F]/90">
                  Flagged for admin review — no department is assumed until you assign one.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab("allocations");
                setAllocDeptFilter("unassigned");
              }}
              className="px-3 py-1.5 bg-[#78350F] text-white text-[12px] font-semibold rounded-none hover:opacity-90 shrink-0"
            >
              Review &amp; assign
            </button>
          </section>
        )}

        {/* Top 3-Tab Sharp Hairline Navigation */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-3">
          <div
            role="tablist"
            aria-label="Departments and subjects sections"
            className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
          >
            {[
              { key: "departments", label: "Departments" },
              { key: "compulsory", label: "Compulsory" },
              {
                key: "allocations",
                label:
                  unassignedSeniorCount > 0
                    ? `Enrollments (${unassignedSeniorCount}!)`
                    : "Enrollments",
              },
            ].map((t) => {
              const selected = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(t.key)}
                  className={`py-2.5 px-2 text-center rounded-none transition-colors duration-100 ${
                    selected
                      ? "bg-[#0A52D4] text-white"
                      : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                  }`}
                >
                  <span className="text-[11px] sm:text-[12px] leading-[14px] tracking-[0.4px] font-semibold uppercase">
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* TAB 1: DEPARTMENTS & DEPARTMENT-SPECIFIC SUBJECTS */}
        {activeTab === "departments" && (
          <>
            {/* Academic Departments List */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    SENIOR SECONDARY TRACKS
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Academic departments
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingDept(null);
                    setDeptForm({ name: "", description: "" });
                    setDeptDialogOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4]"
                >
                  <Icon name="add" style={{ fontSize: "18px" }} />
                  <span>New department</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {departments.map((dept) => {
                  const isSelected = selectedDeptCode === dept.code;
                  const deptSubCount = subjects.filter(
                    (s) =>
                      classifySubject(s) === "department" &&
                      (s.department_codes || []).map(normalizeDepartmentCode).includes(dept.code)
                  ).length;
                  const deptStudentCount = activeStudents.filter(
                    (s) => normalizeDepartmentCode(s.department) === dept.code
                  ).length;

                  return (
                    <div
                      key={dept.code}
                      onClick={() => setSelectedDeptCode(dept.code)}
                      className={`p-3 border cursor-pointer transition-colors flex flex-col justify-between gap-2 ${
                        isSelected
                          ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23]"
                          : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] hover:bg-[#F3F3FE]/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="w-6 h-1 bg-[#0A52D4] mb-2" />
                          <p
                            style={FONT_HEADLINE}
                            className="text-[17px] font-bold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {dept.label}
                          </p>
                          {dept.description && (
                            <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] truncate mt-0.5">
                              {dept.description}
                            </p>
                          )}
                        </div>
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="Edit department"
                            onClick={() => {
                              setEditingDept(dept);
                              setDeptForm({
                                name: dept.label,
                                description: dept.description || "",
                              });
                              setDeptDialogOpen(true);
                            }}
                            className="w-7 h-7 border border-[#C3C6D7] bg-white dark:bg-[#1D1F27] inline-flex items-center justify-center text-[#434654] hover:text-[#0A52D4]"
                          >
                            <Icon name="edit" style={{ fontSize: "15px" }} />
                          </button>
                          <button
                            type="button"
                            title="Delete department"
                            onClick={() => setDeletingDept(dept)}
                            className="w-7 h-7 border border-[#C3C6D7] bg-white dark:bg-[#1D1F27] inline-flex items-center justify-center text-[#434654] hover:text-[#BA1A1A]"
                          >
                            <Icon name="delete" style={{ fontSize: "15px" }} />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7] pt-1 border-t border-[#C3C6D7]/60">
                        <span style={FONT_MONO}>{deptSubCount} subjects</span>
                        <span style={FONT_MONO}>{deptStudentCount} students</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Department-Specific Subjects for Selected Department */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    DEPARTMENT CURRICULUM (SEPARATE FROM COMPULSORY)
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {departmentLabel(selectedDeptCode, departments)} subjects
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by class"
                    value={filterClass}
                    onChange={(e) => setFilterClass(e.target.value)}
                    className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-semibold rounded-none"
                  >
                    <option value="all">All Classes</option>
                    {sortedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {isSeniorSecondaryClass(c) ? "(SSS)" : ""}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => openAddSubjectModal("department")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4]"
                  >
                    <Icon name="add" style={{ fontSize: "18px" }} />
                    <span>Assign subject to {departmentLabel(selectedDeptCode, departments)}</span>
                  </button>
                </div>
              </div>

              {renderSubjectGroups(
                departmentSubjects,
                `No department-specific subjects assigned to ${departmentLabel(selectedDeptCode, departments)} yet.`,
                "department"
              )}
            </section>
          </>
        )}

        {/* TAB 2: COMPULSORY SUBJECTS SHARED BY ALL STUDENTS IN A CLASS */}
        {activeTab === "compulsory" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  CORE CLASS CURRICULUM
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Compulsory class subjects
                </h2>
                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  Shared by all students in a class (including Primary, JSS, and general SSS core subjects like English &amp; Mathematics).
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by class"
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-semibold rounded-none"
                >
                  <option value="all">All Classes</option>
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => openAddSubjectModal("compulsory")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4]"
                >
                  <Icon name="add" style={{ fontSize: "18px" }} />
                  <span>Add compulsory subject</span>
                </button>
              </div>
            </div>

            {renderSubjectGroups(
              compulsorySubjects,
              "No compulsory subjects designated for this class filter yet.",
              "compulsory"
            )}
          </section>
        )}

        {/* TAB 3: STUDENT DEPARTMENT ASSIGNMENT & SUBJECT ENROLLMENT */}
        {activeTab === "allocations" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  SESSION &amp; TERM SUBJECT ENROLLMENT
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Student department &amp; subject allocation
                </h2>
              </div>

              <button
                type="button"
                disabled={syncingClass || seniorStudentRows.length === 0}
                onClick={handleSyncVisibleEnrollments}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#E7E7F2] disabled:opacity-50"
              >
                <Icon name="sync" style={{ fontSize: "17px" }} />
                <span>
                  {syncingClass ? "Syncing term records…" : "Sync term enrollments"}
                </span>
              </button>
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                aria-label="Academic session"
                value={allocYearId}
                onChange={(e) => setAllocYearId(e.target.value)}
                className="border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-medium rounded-none"
              >
                {academicYears.length === 0 ? (
                  <option value="">Current Session</option>
                ) : (
                  academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      Session: {y.name}
                    </option>
                  ))
                )}
              </select>

              <select
                aria-label="Term"
                value={allocTerm}
                onChange={(e) => setAllocTerm(e.target.value)}
                className="border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-medium rounded-none"
              >
                {TERMS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter class"
                value={allocClassFilter}
                onChange={(e) => setAllocClassFilter(e.target.value)}
                className="border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-medium rounded-none"
              >
                <option value="all">
                  {seniorClasses.length > 0 ? "All Senior Secondary Classes" : "All Classes"}
                </option>
                {sortedClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {isSeniorSecondaryClass(c) ? "(SSS)" : "(General)"}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter department"
                value={allocDeptFilter}
                onChange={(e) => setAllocDeptFilter(e.target.value)}
                className="border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-medium rounded-none"
              >
                <option value="all">All Departments</option>
                <option value="unassigned">Flagged: Unassigned Department</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23]">
              <Icon name="search" style={{ fontSize: "20px" }} className="pl-3 text-[#434654]" />
              <input
                type="search"
                value={allocSearch}
                onChange={(e) => setAllocSearch(e.target.value)}
                placeholder="Search student name or admission number…"
                className="w-full bg-transparent border-0 px-2 py-2 text-[14px] focus:outline-none"
              />
            </div>

            {/* Bulk Department Assignment Bar */}
            <div className="border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[13px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={
                    seniorStudentRows.length > 0 &&
                    seniorStudentRows.every((r) => selectedStudentIds.includes(r.student.id))
                  }
                  onChange={toggleSelectAllVisible}
                  className="w-4 h-4 rounded-none"
                />
                <span>
                  {selectedStudentIds.length > 0
                    ? `${selectedStudentIds.length} student(s) selected`
                    : "Select students for bulk department assignment"}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Target department for bulk assignment"
                  value={bulkDeptCode}
                  onChange={(e) => setBulkDeptCode(e.target.value)}
                  className="border border-[#C3C6D7] bg-white dark:bg-[#1D1F27] px-2.5 py-1.5 text-[12px] font-semibold rounded-none"
                >
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      Assign to: {d.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={selectedStudentIds.length === 0 || bulkBusy}
                  onClick={handleBulkAssignDepartment}
                  className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-50"
                >
                  {bulkBusy ? "Assigning…" : "Bulk assign & allocate"}
                </button>
              </div>
            </div>

            {/* Student Allocation Roster */}
            {seniorStudentRows.length === 0 ? (
              <div className="border-t border-b border-[#C3C6D7] py-8 text-center text-[13px] text-[#434654]">
                No students match the selected class/department filter.
              </div>
            ) : (
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                {seniorStudentRows.map(({ student, cls, isSenior, resolved }) => {
                  const checked = selectedStudentIds.includes(student.id);
                  const deptCode = normalizeDepartmentCode(student.department);

                  return (
                    <li
                      key={student.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {isSenior && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectStudent(student.id)}
                            className="w-4 h-4 rounded-none shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              style={FONT_HEADLINE}
                              className="text-[15px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                            >
                              {student.full_name}
                            </span>
                            <span className="text-[12px] text-[#434654]">
                              {cls?.name || "Unassigned"}
                            </span>
                            {isSenior ? (
                              deptCode ? (
                                <span className="px-2 py-0.5 bg-[#DBE1FF] text-[#1B2E5F] text-[10px] font-semibold uppercase">
                                  {departmentLabel(deptCode, departments)}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#78350F] text-[10px] font-semibold uppercase">
                                  Needs Department Review
                                </span>
                              )
                            ) : (
                              <span className="px-2 py-0.5 bg-[#EDEDF8] text-[#434654] text-[10px] font-semibold uppercase">
                                Non-Departmental
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] truncate mt-0.5">
                            {resolved.subjects.length} enrolled:{" "}
                            {resolved.subjects.map((s) => s.subject_name).join(", ") || "None"}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setEnrollmentModalStudent(student)}
                        className="px-3 py-1.5 border border-[#C3C6D7] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE] shrink-0"
                      >
                        Manage subjects
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>

      {/* Create / Edit Department Modal */}
      <Dialog open={deptDialogOpen} onOpenChange={setDeptDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-none border-[#C3C6D7]">
          <DialogHeader>
            <DialogTitle>
              {editingDept ? `Edit ${editingDept.label}` : "Create Academic Department"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Department Name *
              </label>
              <input
                type="text"
                value={deptForm.name}
                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                placeholder="e.g. Science, Arts, Commercial, Technical"
                className="mt-1 w-full border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] rounded-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Description (Optional)
              </label>
              <input
                type="text"
                value={deptForm.description}
                onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                placeholder="e.g. Senior secondary STEM track"
                className="mt-1 w-full border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] rounded-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeptDialogOpen(false)}
              className="rounded-none"
            >
              Cancel
            </Button>
            <Button
              onClick={() => saveDeptMutation.mutate()}
              disabled={!deptForm.name.trim() || saveDeptMutation.isPending}
              className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
            >
              {saveDeptMutation.isPending ? "Saving…" : "Save department"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={!!deletingDept}
        onOpenChange={(v) => !v && setDeletingDept(null)}
        onConfirm={() => deletingDept && deleteDeptMutation.mutate(deletingDept)}
        loading={deleteDeptMutation.isPending}
        title={`Delete ${deletingDept?.label || "department"}?`}
        description="This removes the department if no active students are currently assigned to it. Historical grades and report cards are preserved."
        confirmLabel="Delete department"
      />

      {/* Add Subject Modal (Compulsory vs Department-Specific) */}
      <Dialog open={subjectModalOpen} onOpenChange={setSubjectModalOpen}>
        <DialogContent className="sm:max-w-md rounded-none border-[#C3C6D7]">
          <DialogHeader>
            <DialogTitle>
              {subjectForm.category === "compulsory"
                ? "Add Compulsory Class Subject"
                : "Assign Department-Specific Subject"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 border border-[#C3C6D7] divide-x divide-[#C3C6D7]">
              {[
                { key: "compulsory", label: "Compulsory (All)" },
                { key: "department", label: "Department Only" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() =>
                    setSubjectForm((f) => ({
                      ...f,
                      category: opt.key,
                      department_codes:
                        opt.key === "department"
                          ? f.department_codes.length > 0
                            ? f.department_codes
                            : [selectedDeptCode]
                          : [],
                    }))
                  }
                  className={`py-2 text-[12px] font-semibold uppercase ${
                    subjectForm.category === opt.key
                      ? "bg-[#0A52D4] text-white"
                      : "bg-white text-[#434654]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Subject Name *
              </label>
              <input
                type="text"
                value={subjectForm.name}
                onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                placeholder={
                  subjectForm.category === "compulsory"
                    ? "e.g. English Language, General Mathematics"
                    : "e.g. Physics, Literature-in-English, Financial Accounting"
                }
                className="mt-1 w-full border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] rounded-none"
              />
            </div>

            {subjectForm.category === "department" && (
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                  Departments Offering This Subject *
                </label>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {departments.map((d) => {
                    const active = subjectForm.department_codes.includes(d.code);
                    return (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() =>
                          setSubjectForm((f) => ({
                            ...f,
                            department_codes: active
                              ? f.department_codes.filter((c) => c !== d.code)
                              : [...f.department_codes, d.code],
                          }))
                        }
                        className={`px-3 py-1.5 border text-[12px] font-semibold rounded-none ${
                          active
                            ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                            : "bg-white text-[#191B23] border-[#C3C6D7]"
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Classes *
              </label>
              <div className="mt-1.5">
                <MultiClassPicker
                  classes={classes}
                  selected={subjectForm.class_ids}
                  onChange={(ids) => setSubjectForm({ ...subjectForm, class_ids: ids })}
                  placeholder="Select target class(es)"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Subject Teacher (Optional)
              </label>
              <select
                value={subjectForm.teacher_id}
                onChange={(e) => setSubjectForm({ ...subjectForm, teacher_id: e.target.value })}
                className="mt-1 w-full border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] rounded-none"
              >
                <option value="">Unassigned</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSubjectModalOpen(false)}
              className="rounded-none"
            >
              Cancel
            </Button>
            <Button
              onClick={() => createSubjectMutation.mutate(subjectForm)}
              disabled={
                !subjectForm.name.trim() ||
                subjectForm.class_ids.length === 0 ||
                createSubjectMutation.isPending
              }
              className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
            >
              {createSubjectMutation.isPending ? "Saving…" : "Save subject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Subject Modal */}
      <Dialog open={!!editSubject} onOpenChange={(v) => !v && setEditSubject(null)}>
        <DialogContent className="sm:max-w-md rounded-none border-[#C3C6D7]">
          <DialogHeader>
            <DialogTitle>Edit Subject Allocation</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Subject Name
              </label>
              <input
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="mt-1 w-full border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] rounded-none"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Allocation Type
              </label>
              <div className="grid grid-cols-2 border border-[#C3C6D7] divide-x divide-[#C3C6D7] mt-1">
                {[
                  { key: "compulsory", label: "Compulsory (All)" },
                  { key: "department", label: "Department Only" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setEditForm((f) => ({
                        ...f,
                        category: opt.key,
                        department_codes:
                          opt.key === "department"
                            ? f.department_codes.length > 0
                              ? f.department_codes
                              : [selectedDeptCode]
                            : [],
                      }))
                    }
                    className={`py-2 text-[12px] font-semibold uppercase ${
                      editForm.category === opt.key
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white text-[#434654]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {editForm.category === "department" && (
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                  Departments
                </label>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {departments.map((d) => {
                    const active = editForm.department_codes.includes(d.code);
                    return (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() =>
                          setEditForm((f) => ({
                            ...f,
                            department_codes: active
                              ? f.department_codes.filter((c) => c !== d.code)
                              : [...f.department_codes, d.code],
                          }))
                        }
                        className={`px-3 py-1.5 border text-[12px] font-semibold rounded-none ${
                          active
                            ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                            : "bg-white text-[#191B23] border-[#C3C6D7]"
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#434654]">
                Subject Teacher
              </label>
              <select
                value={editForm.teacher_id}
                onChange={(e) => setEditForm({ ...editForm, teacher_id: e.target.value })}
                className="mt-1 w-full border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] rounded-none"
              >
                <option value="">Unassigned</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditSubject(null)}
              className="rounded-none"
            >
              Cancel
            </Button>
            <Button
              onClick={() =>
                editSubject &&
                updateSubjectMutation.mutate({ id: editSubject.id, data: editForm })
              }
              disabled={!editForm.name.trim() || updateSubjectMutation.isPending}
              className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
            >
              {updateSubjectMutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Individual Student Subject Enrollment Modal */}
      <StudentSubjectEnrollmentModal
        open={!!enrollmentModalStudent}
        onClose={() => setEnrollmentModalStudent(null)}
        student={enrollmentModalStudent}
        schoolId={school?.id}
        classes={classes}
        defaultAcademicYearId={allocYearId}
        defaultTerm={allocTerm}
      />

      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} allowDesktop />
    </div>
  );
}