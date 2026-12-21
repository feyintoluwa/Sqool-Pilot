import { useState, useMemo, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { uploadSchoolFileToR2, resolveR2Urls } from "@/lib/r2Client";
import { isSafeFileUrl } from "@/lib/safeFileUrl";
import Icon from "@/components/ui/icon";
import { Pencil, Camera, Upload, Loader2, ShieldCheck, Trash2 } from "@/lib/icons";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { filterExpectedSchoolDayRecords } from "@/lib/schoolCalendar";
import { useAuth } from "@/lib/AuthContext";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import usePhotoUrls from "@/hooks/usePhotoUrls";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import { archiveAndDelete } from "@/lib/recycleBin";
import { isSeniorSecondaryClass } from "@/lib/subjectEnrollment";
import PageSkeleton from "@/components/shared/PageSkeleton";
import PullToRefresh from "@/components/shared/PullToRefresh";
import TeacherForm from "@/components/teachers/TeacherForm";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import ArchiveRecordDialog from "@/components/admin/ArchiveRecordDialog";
import BackLink from "@/components/shared/BackLink";
import PendingProfileApprovals from "@/components/admin/PendingProfileApprovals";
import PromoteTeacherDialog from "@/components/admin-mgmt/PromoteTeacherDialog";
import { PERMISSIONS } from "@/components/admin-mgmt/PermissionToggle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const toArray = (res) => (Array.isArray(res) ? res : res?.items || []);

function getInitials(name, fallback = "ST") {
  const words = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function formatDateSafe(d) {
  if (!d) return "—";
  try {
    return format(parseISO(d), "dd MMM yyyy");
  } catch {
    return String(d);
  }
}

function formatNaira(amount) {
  const num = Number(amount);
  if (!amount && amount !== 0) return "—";
  if (Number.isNaN(num) || num <= 0) return "—";
  return `₦${num.toLocaleString()}`;
}

function KeyValueRow({ label, value, mono = false, accent = false, href }) {
  const display =
    value !== undefined && value !== null && String(value).trim() !== "" ? value : "—";
  const isPlaceholder = display === "—";

  return (
    <li className="py-2.5 flex items-center justify-between gap-4">
      <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
        {label}
      </span>
      {href && !isPlaceholder ? (
        <a
          href={href}
          style={mono ? FONT_MONO : undefined}
          className={`text-right truncate ${
            mono
              ? "text-[13px] leading-[18px] font-semibold tabular-nums"
              : "text-[14px] leading-[20px]"
          } ${
            accent
              ? "text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
              : "text-[#191B23] dark:text-[#E1E2ED] hover:text-[#0A52D4]"
          }`}
        >
          {display}
        </a>
      ) : (
        <span
          style={mono ? FONT_MONO : undefined}
          className={`text-right break-words ${
            mono
              ? "text-[13px] leading-[18px] font-semibold tabular-nums"
              : "text-[14px] leading-[20px] font-medium"
          } ${
            isPlaceholder
              ? "text-[#737686] dark:text-[#8D90A0] font-normal"
              : accent
                ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                : "text-[#191B23] dark:text-[#E1E2ED]"
          }`}
        >
          {display}
        </span>
      )}
    </li>
  );
}

const sharpInputClass =
  "w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] px-2.5 py-1.5 text-[13px] leading-[18px] rounded-none focus:outline-none focus:border-[#0A52D4]";

export default function TeacherProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const { isOwner } = useAdminPermissions(school);
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const [openSection, setOpenSection] = useState(null);
  const [editing, setEditing] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoting, setPromoting] = useState(false);

  // Inline section editors
  const [qualEditing, setQualEditing] = useState(false);
  const [qualForm, setQualForm] = useState({
    qualification: "",
    certifications: "",
    years_experience: "",
  });

  const [leaveEditing, setLeaveEditing] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    leave_allowance_days: "21",
    leave_used_days: "0",
    leave_notes: "",
  });

  const [payrollEditing, setPayrollEditing] = useState(false);
  const [payrollForm, setPayrollForm] = useState({
    monthly_salary: "",
    bank_name: "",
    bank_account_number: "",
    bank_account_name: "",
  });

  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("Contract");
  const [docUploading, setDocUploading] = useState(false);

  const { data: teacher, isLoading } = useQuery({
    queryKey: ["teacher-profile", id],
    queryFn: () =>
      base44.entities.Teacher.filter({ id }).then((r) => {
        const list = toArray(r);
        return list[0] || null;
      }),
    enabled: !!id,
  });

  const effectiveSchoolId = teacher?.school_id || school?.id;

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", effectiveSchoolId],
    queryFn: () =>
      effectiveSchoolId
        ? base44.entities.Class.filter({ school_id: effectiveSchoolId }).then(toArray)
        : [],
    enabled: !!effectiveSchoolId,
  });

  const { data: schoolSubjects = [] } = useQuery({
    queryKey: ["subjects", effectiveSchoolId],
    queryFn: () =>
      effectiveSchoolId
        ? base44.entities.Subject.filter({ school_id: effectiveSchoolId }).then(toArray)
        : [],
    enabled: !!effectiveSchoolId,
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["teacher-attendance-profile", id],
    queryFn: () =>
      base44.entities.TeacherAttendance.filter(
        { teacher_id: id },
        { sort: "-date", limit: 60 }
      ).then(toArray),
    enabled: !!id,
  });

  const { data: schoolAdmins = [] } = useQuery({
    queryKey: ["school-admins", effectiveSchoolId],
    queryFn: () =>
      effectiveSchoolId
        ? base44.entities.SchoolAdmin.filter({ school_id: effectiveSchoolId }).then(toArray)
        : [],
    enabled: !!effectiveSchoolId,
  });

  const { data: faceDescriptor } = useQuery({
    queryKey: ["teacher-face-descriptor", id],
    queryFn: () => base44.entities.TeacherFaceDescriptor.filter({ teacher_id: id }),
    select: (rows) => toArray(rows)[0] || null,
    enabled: !!id,
  });

  const resolvePhoto = usePhotoUrls([teacher?.reference_photo_url]);

  useEffect(() => {
    if (!teacher) return;
    setQualForm({
      qualification: teacher.qualification || "",
      certifications: teacher.certifications || "",
      years_experience:
        teacher.years_experience !== undefined && teacher.years_experience !== null
          ? String(teacher.years_experience)
          : "",
    });
    setLeaveForm({
      leave_allowance_days:
        teacher.leave_allowance_days !== undefined && teacher.leave_allowance_days !== null
          ? String(teacher.leave_allowance_days)
          : "21",
      leave_used_days:
        teacher.leave_used_days !== undefined && teacher.leave_used_days !== null
          ? String(teacher.leave_used_days)
          : "0",
      leave_notes: teacher.leave_notes || "",
    });
    setPayrollForm({
      monthly_salary:
        teacher.monthly_salary !== undefined && teacher.monthly_salary !== null
          ? String(teacher.monthly_salary)
          : "",
      bank_name: teacher.bank_name || "",
      bank_account_number: teacher.bank_account_number || "",
      bank_account_name: teacher.bank_account_name || "",
    });
  }, [teacher]);

  const updateMutation = useMutation({
    mutationFn: ({ id: targetId, data }) => base44.entities.Teacher.update(targetId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teachers"] });
      qc.invalidateQueries({ queryKey: ["teacher-profile", id] });
      toast.success("Staff profile updated");
      setEditing(false);
      setQualEditing(false);
      setLeaveEditing(false);
      setPayrollEditing(false);
    },
    onError: (err) => toast.error(err?.message || "Couldn't update staff record. Try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!teacher) throw new Error("Staff member not found");
      await archiveAndDelete("Teacher", teacher, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teachers"] });
      toast.success("Staff member moved to Recycle Bin");
      navigate("/admin/teachers");
    },
    onError: () => toast.error("Couldn't remove staff member. Try again."),
  });

  const handlePromote = async (promoteForm) => {
    if (!teacher?.user_id) {
      toast.error("This staff member hasn't registered yet and can't be promoted.");
      setPromoteOpen(false);
      return;
    }
    setPromoting(true);
    try {
      const permFields = Object.fromEntries(
        PERMISSIONS.map(({ key }) => [key, !!promoteForm[key]])
      );
      await base44.functions.invoke("manageSchoolAdmin", {
        action: "create",
        school_id: effectiveSchoolId,
        full_name: teacher.full_name,
        email: teacher.email,
        user_id: teacher.user_id,
        title: promoteForm.title,
        level: promoteForm.level,
        permissions: permFields,
      });
      qc.invalidateQueries({ queryKey: ["school-admins"] });
      setPromoteOpen(false);
      toast.success(
        `${teacher.full_name} promoted to ${promoteForm.title}. They'll see admin access on next login.`
      );
    } catch (err) {
      toast.error(
        err?.response?.data?.error || err?.message || "Could not promote this staff member."
      );
    } finally {
      setPromoting(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !teacher) return;
    setPhotoUploading(true);
    try {
      const photoKey = await uploadTeacherPhoto(teacher.id, file);
      await base44.entities.Teacher.update(teacher.id, {
        reference_photo_url: photoKey,
        photo_status: "approved",
      });
      qc.invalidateQueries({ queryKey: ["teachers"] });
      qc.invalidateQueries({ queryKey: ["teacher-profile", id] });
      setPhotoOpen(false);
      toast.success("Reference photo updated");
    } catch {
      toast.error("Couldn't upload photo. Try again.");
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleDocumentUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !teacher) return;
    e.target.value = "";
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Document must be under 5MB.");
      return;
    }
    setDocUploading(true);
    try {
      const { file_url } = await uploadSchoolFileToR2({
        file,
        schoolId: teacher.school_id || school?.id,
        category: "staff-docs",
      });
      const existingDocs = Array.isArray(teacher.staff_documents) ? teacher.staff_documents : [];
      const newDoc = {
        id: `doc_${Date.now()}`,
        title: docTitle.trim() || file.name,
        category: docCategory,
        file_url,
        uploaded_at: new Date().toISOString().slice(0, 10),
      };
      await base44.entities.Teacher.update(teacher.id, {
        staff_documents: [...existingDocs, newDoc],
      });
      setDocTitle("");
      qc.invalidateQueries({ queryKey: ["teacher-profile", id] });
      toast.success("Document added to staff profile");
    } catch (err) {
      toast.error(err?.message || "Could not upload document. Please try again.");
    } finally {
      setDocUploading(false);
    }
  };

  const handleRemoveDocument = async (docId) => {
    if (!teacher) return;
    const existingDocs = Array.isArray(teacher.staff_documents) ? teacher.staff_documents : [];
    const nextDocs = existingDocs.filter((d) => d.id !== docId);
    try {
      await base44.entities.Teacher.update(teacher.id, { staff_documents: nextDocs });
      qc.invalidateQueries({ queryKey: ["teacher-profile", id] });
      toast.success("Document removed");
    } catch {
      toast.error("Could not remove document.");
    }
  };

  // Derived assignments, subjects, and attendance metrics
  const assignedClasses = useMemo(
    () => classes.filter((c) => c.teacher_id === id || (c.teacher_ids || []).includes(id)),
    [classes, id]
  );

  const assignedClassIds = useMemo(
    () => new Set(assignedClasses.map((c) => c.id)),
    [assignedClasses]
  );

  // Combine directly assigned Subject rows, assigned class subjects, and teacher.subject
  const teacherSubjectItems = useMemo(() => {
    const direct = schoolSubjects.filter((s) => s.teacher_id === id);
    const classBased =
      direct.length > 0
        ? []
        : schoolSubjects.filter((s) => assignedClassIds.has(s.class_id));
    const combined = [...direct, ...classBased];
    const seen = new Set();
    const list = [];

    for (const s of combined) {
      const cls = classes.find((c) => c.id === s.class_id);
      const key = `${(s.name || "").trim().toLowerCase()}::${s.class_id || ""}`;
      if (!s.name || seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: s.id,
        name: s.name,
        className: cls?.name || "—",
      });
    }

    if (list.length === 0 && teacher?.subject) {
      teacher.subject
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)
        .forEach((subjName, idx) => {
          list.push({
            id: `primary-${idx}`,
            name: subjName,
            className: assignedClasses.map((c) => c.name).join(", ") || "Assigned role",
          });
        });
    }

    return list;
  }, [schoolSubjects, id, assignedClassIds, classes, teacher?.subject, assignedClasses]);

  const distinctSubjectCount = useMemo(() => {
    const names = new Set(teacherSubjectItems.map((s) => s.name.toLowerCase()));
    return names.size;
  }, [teacherSubjectItems]);

  const { calendarData } = useSchoolCalendar();

  const attendanceStats = useMemo(() => {
    // Exclude closed school days / holidays and deduplicate by date
    const validRecords = filterExpectedSchoolDayRecords(attendance, calendarData);
    const byDate = new Map();
    validRecords.forEach((a) => {
      if (a.date && !byDate.has(a.date)) byDate.set(a.date, a);
    });
    const uniqueDays = Array.from(byDate.values());
    const total = uniqueDays.length;
    const onTime = uniqueDays.filter((a) => a.status === "on_time").length;
    const late = uniqueDays.filter((a) => a.status !== "on_time").length;
    const punctualityPct = total > 0 ? Math.round((onTime / total) * 100) : null;
    return { total, onTime, late, punctualityPct };
  }, [attendance, calendarData]);

  const adminGrant = useMemo(
    () => (teacher?.user_id ? schoolAdmins.find((a) => a.user_id === teacher.user_id) : null),
    [schoolAdmins, teacher?.user_id]
  );

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["teacher-profile", id] }),
      qc.invalidateQueries({ queryKey: ["classes", effectiveSchoolId] }),
      qc.invalidateQueries({ queryKey: ["subjects", effectiveSchoolId] }),
      qc.invalidateQueries({ queryKey: ["teacher-attendance-profile", id] }),
      qc.invalidateQueries({ queryKey: ["school-admins", effectiveSchoolId] }),
    ]);

  if (isLoading) return <PageSkeleton variant="band" rows={4} label="Loading staff profile" />;

  if (!teacher) {
    return (
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] min-h-[60vh] flex flex-col"
        style={FONT_BODY}
      >
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex items-center gap-2"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <BackLink
            to="/admin/teachers"
            aria-label="Back to Staff Directory"
            className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="arrow_back" style={{ fontSize: "20px" }} />
          </BackLink>
          <span
            style={FONT_HEADLINE}
            className="text-[16px] leading-[22px] font-semibold text-white"
          >
            Staff Profile
          </span>
        </header>
        <div className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] p-6 text-center text-[14px] text-[#434654] dark:text-[#C3C6D7]">
          Staff record not found.
        </div>
      </div>
    );
  }

  const isInactive = teacher.status === "inactive";
  const isAdmin = Boolean(adminGrant);
  const isVerifiedStaff = Boolean(teacher.user_id || teacher.photo_status === "approved");
  const employmentType = (teacher.employment_type || "").trim() || "Full-time";

  const staffCode =
    (teacher.staff_id || "").trim() ||
    `STAFF-${String(teacher.id || "0000")
      .slice(-4)
      .toUpperCase()}`;

  const roleTitle = teacher.subject
    ? /teacher|lead|head|officer|bursar|principal|coordinator/i.test(teacher.subject)
      ? teacher.subject
      : `${teacher.subject} Teacher`
    : adminGrant?.title || "Class Teacher";

  const derivedCampus = (() => {
    if (teacher.level === "primary") return "Primary";
    if (teacher.level === "secondary") {
      return assignedClasses.some(isSeniorSecondaryClass)
        ? "Senior Secondary"
        : "Secondary";
    }
    if (assignedClasses.some(isSeniorSecondaryClass)) return "Senior Secondary";
    if (assignedClasses.length > 0) {
      const lvl = assignedClasses[0]?.level;
      if (lvl) return `${lvl.charAt(0).toUpperCase() + lvl.slice(1)}`;
    }
    return "Main Campus";
  })();

  const departmentLine =
    (teacher.department || "").trim() ||
    (teacher.subject ? `${teacher.subject} Department` : null) ||
    (assignedClasses.length > 0 ? assignedClasses.map((c) => c.name).join(", ") : "General Faculty");

  const attendanceDisplay =
    attendanceStats.punctualityPct !== null ? `${attendanceStats.punctualityPct}%` : "—";
  const attendanceHealthy =
    attendanceStats.punctualityPct === null || attendanceStats.punctualityPct >= 75;

  const toggleSection = (key) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const leaveAllowance = Number(leaveForm.leave_allowance_days) || 21;
  const leaveUsed = Number(leaveForm.leave_used_days) || 0;
  const leaveRemaining = Math.max(0, leaveAllowance - leaveUsed);
  const staffDocs = Array.isArray(teacher.staff_documents) ? teacher.staff_documents : [];
  const refPhotoUrl = resolvePhoto(teacher.reference_photo_url);

  const profileSections = [
    {
      key: "personal",
      icon: "person",
      title: "Personal information",
      subtitle: "Contact and personal details",
      render: () => (
        <div className="pt-3 pb-1 flex flex-col gap-3">
          <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3">
            <KeyValueRow label="Full name" value={teacher.full_name} />
            <KeyValueRow label="Staff ID" value={staffCode} mono />
            <KeyValueRow
              label="Email address"
              value={teacher.email}
              accent={Boolean(teacher.email)}
              href={teacher.email ? `mailto:${teacher.email}` : undefined}
            />
            <KeyValueRow
              label="Phone number"
              value={teacher.phone}
              mono={Boolean(teacher.phone)}
              accent={Boolean(teacher.phone)}
              href={teacher.phone ? `tel:${teacher.phone}` : undefined}
            />
            <KeyValueRow label="Residential address" value={teacher.address} />
            <KeyValueRow label="Emergency contact" value={teacher.emergency_contact} />
            <KeyValueRow
              label="Portal account"
              value={teacher.user_id ? "Linked & active" : "Awaiting staff registration"}
            />
            {teacher.description && <KeyValueRow label="Admin notes" value={teacher.description} />}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
            >
              <Icon name="edit" style={{ fontSize: "16px" }} />
              <span>Edit personal details</span>
            </button>
            {teacher.phone && (
              <a
                href={`tel:${teacher.phone}`}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE]"
              >
                <Icon name="call" style={{ fontSize: "16px" }} />
                <span>Call staff</span>
              </a>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "employment",
      icon: "work",
      title: "Employment details",
      subtitle: "Role, department and assignments",
      render: () => (
        <div className="pt-3 pb-1 flex flex-col gap-3">
          <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3">
            <KeyValueRow label="Role / designation" value={roleTitle} />
            <KeyValueRow label="Department" value={departmentLine} />
            <KeyValueRow label="Campus section" value={derivedCampus} />
            <KeyValueRow label="Employment type" value={employmentType} />
            <KeyValueRow label="Date joined" value={formatDateSafe(teacher.date_joined)} />
            <KeyValueRow
              label="Administrative role"
              value={isAdmin ? adminGrant?.title || "Sub-Admin" : "Teaching / Faculty staff"}
            />
          </ul>

          {/* Assigned Classes */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                ASSIGNED CLASSES ({assignedClasses.length})
              </span>
              <Link
                to="/admin/classes"
                className="text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
              >
                Manage classes
              </Link>
            </div>
            {assignedClasses.length === 0 ? (
              <span className="text-[12px] text-[#737686]">No classes currently assigned.</span>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {assignedClasses.map((cls) => (
                  <span
                    key={cls.id}
                    className="px-2.5 py-1 bg-[#DBE1FF] text-[#1B2E5F] text-[12px] font-semibold rounded-none"
                  >
                    {cls.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Subjects */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                SUBJECTS ({distinctSubjectCount})
              </span>
              <Link
                to="/admin/subjects"
                className="text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
              >
                Departments &amp; Subjects
              </Link>
            </div>
            {teacherSubjectItems.length === 0 ? (
              <span className="text-[12px] text-[#737686]">No subjects assigned yet.</span>
            ) : (
              <ul className="divide-y divide-[#C3C6D7]/60 dark:divide-[#434654]/60">
                {teacherSubjectItems.map((item) => (
                  <li key={item.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#191B23] dark:text-[#E1E2ED]">
                      {item.name}
                    </span>
                    <span className="px-2 py-0.5 bg-[#F3F3FE] dark:bg-[#282A32] border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                      {item.className}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE]"
            >
              <Icon name="edit" style={{ fontSize: "16px" }} />
              <span>Edit role &amp; department</span>
            </button>
            {isOwner && teacher.user_id && !isAdmin && (
              <button
                type="button"
                onClick={() => setPromoteOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Promote to Sub-Admin</span>
              </button>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "qualifications",
      icon: "school",
      title: "Qualifications",
      subtitle: "Education and certifications",
      render: () => (
        <div className="pt-3 pb-1 flex flex-col gap-3">
          {!qualEditing ? (
            <>
              <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3">
                <KeyValueRow label="Highest qualification" value={teacher.qualification} />
                <KeyValueRow label="Certifications (e.g. TRCN)" value={teacher.certifications} />
                <KeyValueRow
                  label="Years of experience"
                  value={
                    teacher.years_experience !== undefined && teacher.years_experience !== null
                      ? `${teacher.years_experience} yr${Number(teacher.years_experience) === 1 ? "" : "s"}`
                      : "—"
                  }
                  mono
                />
                <KeyValueRow label="Subject specialization" value={teacher.subject} />
              </ul>
              <div>
                <button
                  type="button"
                  onClick={() => setQualEditing(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE]"
                >
                  <Icon name="edit" style={{ fontSize: "16px" }} />
                  <span>Update qualifications</span>
                </button>
              </div>
            </>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Highest Qualification
                  </label>
                  <input
                    type="text"
                    value={qualForm.qualification}
                    onChange={(e) => setQualForm({ ...qualForm, qualification: e.target.value })}
                    placeholder="e.g. B.Sc. (Ed) Physics, M.Ed"
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Certifications
                  </label>
                  <input
                    type="text"
                    value={qualForm.certifications}
                    onChange={(e) => setQualForm({ ...qualForm, certifications: e.target.value })}
                    placeholder="e.g. TRCN Certified, PGDE"
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Years of Experience
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={qualForm.years_experience}
                    onChange={(e) => setQualForm({ ...qualForm, years_experience: e.target.value })}
                    placeholder="e.g. 6"
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({
                      id: teacher.id,
                      data: {
                        qualification: qualForm.qualification.trim(),
                        certifications: qualForm.certifications.trim(),
                        years_experience:
                          qualForm.years_experience !== ""
                            ? Number(qualForm.years_experience) || 0
                            : undefined,
                      },
                    })
                  }
                  className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-50"
                >
                  {updateMutation.isPending ? "Saving..." : "Save qualifications"}
                </button>
                <button
                  type="button"
                  onClick={() => setQualEditing(false)}
                  className="px-3 py-1.5 border border-[#C3C6D7] bg-white text-[#434654] text-[12px] font-semibold rounded-none"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "attendance",
      icon: "event_available",
      title: "Attendance",
      subtitle: "Clock-in history and punctuality",
      render: () => (
        <div className="pt-3 pb-1 flex flex-col gap-3">
          <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
            <div className="p-2.5 flex flex-col">
              <span style={FONT_HEADLINE} className="text-[18px] font-bold tabular-nums">
                {attendanceStats.total}
              </span>
              <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">Clock-ins</span>
            </div>
            <div className="p-2.5 flex flex-col">
              <span
                style={FONT_HEADLINE}
                className="text-[18px] font-bold tabular-nums text-[#15803D]"
              >
                {attendanceStats.onTime}
              </span>
              <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">On time</span>
            </div>
            <div className="p-2.5 flex flex-col">
              <span
                style={FONT_HEADLINE}
                className="text-[18px] font-bold tabular-nums text-[#D97706]"
              >
                {attendanceStats.late}
              </span>
              <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">Late</span>
            </div>
          </div>

          {attendance.length === 0 ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-4 text-center text-[13px] text-[#737686]">
              No clock-in records logged for this staff member yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] max-h-[260px] overflow-y-auto">
              {attendance.slice(0, 15).map((rec) => {
                const onTime = rec.status === "on_time";
                return (
                  <li
                    key={rec.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                        {formatDateSafe(rec.date)}
                      </span>
                      <span
                        style={FONT_MONO}
                        className="text-[11px] text-[#434654] dark:text-[#C3C6D7] tabular-nums"
                      >
                        In: {rec.clock_in_time ? rec.clock_in_time.slice(0, 5) : "—"}
                        {rec.clock_out_time ? ` · Out: ${rec.clock_out_time.slice(0, 5)}` : ""}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-none shrink-0 ${
                        onTime ? "bg-[#DCFCE7] text-[#14532D]" : "bg-[#FEF3C7] text-[#78350F]"
                      }`}
                    >
                      {onTime ? "On time" : "Late"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div>
            <Link
              to="/admin/teacher-attendance"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
            >
              <span>Open full teacher attendance archive</span>
              <Icon name="arrow_forward" style={{ fontSize: "15px" }} />
            </Link>
          </div>
        </div>
      ),
    },
    {
      key: "leave",
      icon: "date_range",
      title: "Leave management",
      subtitle: "Applications and leave balance",
      render: () => (
        <div className="pt-3 pb-1 flex flex-col gap-3">
          {!leaveEditing ? (
            <>
              <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3">
                <KeyValueRow
                  label="Current duty status"
                  value={isInactive ? "On leave / Inactive" : "Active on duty"}
                />
                <KeyValueRow
                  label="Annual leave allowance"
                  value={`${leaveAllowance} days`}
                  mono
                />
                <KeyValueRow label="Leave days used" value={`${leaveUsed} days`} mono />
                <KeyValueRow label="Remaining balance" value={`${leaveRemaining} days`} mono />
                <KeyValueRow label="Leave notes" value={teacher.leave_notes} />
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({
                      id: teacher.id,
                      data: { status: isInactive ? "active" : "inactive" },
                    })
                  }
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold rounded-none transition-colors ${
                    isInactive
                      ? "bg-[#15803D] text-white hover:opacity-90"
                      : "bg-[#FEF3C7] text-[#78350F] border border-[#D97706] hover:bg-[#FEF3C7]/80"
                  }`}
                >
                  <Icon
                    name={isInactive ? "check_circle" : "pause_circle"}
                    style={{ fontSize: "16px" }}
                  />
                  <span>{isInactive ? "Return to active duty" : "Place staff on leave"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLeaveEditing(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE]"
                >
                  <Icon name="edit" style={{ fontSize: "16px" }} />
                  <span>Adjust leave balance</span>
                </button>
              </div>
            </>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Allowance (Days)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={leaveForm.leave_allowance_days}
                    onChange={(e) =>
                      setLeaveForm({ ...leaveForm, leave_allowance_days: e.target.value })
                    }
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Used (Days)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={leaveForm.leave_used_days}
                    onChange={(e) =>
                      setLeaveForm({ ...leaveForm, leave_used_days: e.target.value })
                    }
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  Leave Notes / Dates
                </label>
                <input
                  type="text"
                  value={leaveForm.leave_notes}
                  onChange={(e) => setLeaveForm({ ...leaveForm, leave_notes: e.target.value })}
                  placeholder="e.g. Approved medical leave 10–14 Nov"
                  className={`mt-1 ${sharpInputClass}`}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({
                      id: teacher.id,
                      data: {
                        leave_allowance_days: Number(leaveForm.leave_allowance_days) || 0,
                        leave_used_days: Number(leaveForm.leave_used_days) || 0,
                        leave_notes: leaveForm.leave_notes.trim(),
                      },
                    })
                  }
                  className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-50"
                >
                  {updateMutation.isPending ? "Saving..." : "Save leave details"}
                </button>
                <button
                  type="button"
                  onClick={() => setLeaveEditing(false)}
                  className="px-3 py-1.5 border border-[#C3C6D7] bg-white text-[#434654] text-[12px] font-semibold rounded-none"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "payroll",
      icon: "payments",
      title: "Payroll",
      subtitle: "Salary and payment history",
      render: () => (
        <div className="pt-3 pb-1 flex flex-col gap-3">
          {!payrollEditing ? (
            <>
              <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3">
                <KeyValueRow
                  label="Monthly gross salary"
                  value={formatNaira(teacher.monthly_salary)}
                  mono
                />
                <KeyValueRow label="Bank name" value={teacher.bank_name} />
                <KeyValueRow
                  label="Account number"
                  value={teacher.bank_account_number}
                  mono
                />
                <KeyValueRow label="Account holder" value={teacher.bank_account_name} />
              </ul>
              <div>
                <button
                  type="button"
                  onClick={() => setPayrollEditing(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE]"
                >
                  <Icon name="edit" style={{ fontSize: "16px" }} />
                  <span>Update salary &amp; bank details</span>
                </button>
              </div>
            </>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Monthly Gross Salary (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={payrollForm.monthly_salary}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, monthly_salary: e.target.value })
                    }
                    placeholder="e.g. 150000"
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={payrollForm.bank_name}
                    onChange={(e) => setPayrollForm({ ...payrollForm, bank_name: e.target.value })}
                    placeholder="e.g. GTBank, First Bank"
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Account Number
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={payrollForm.bank_account_number}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, bank_account_number: e.target.value })
                    }
                    placeholder="10-digit NUBAN"
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Account Name
                  </label>
                  <input
                    type="text"
                    value={payrollForm.bank_account_name}
                    onChange={(e) =>
                      setPayrollForm({ ...payrollForm, bank_account_name: e.target.value })
                    }
                    placeholder={teacher.full_name}
                    className={`mt-1 ${sharpInputClass}`}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({
                      id: teacher.id,
                      data: {
                        monthly_salary:
                          payrollForm.monthly_salary !== ""
                            ? Number(payrollForm.monthly_salary) || 0
                            : undefined,
                        bank_name: payrollForm.bank_name.trim(),
                        bank_account_number: payrollForm.bank_account_number.trim(),
                        bank_account_name: payrollForm.bank_account_name.trim(),
                      },
                    })
                  }
                  className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-50"
                >
                  {updateMutation.isPending ? "Saving..." : "Save payroll details"}
                </button>
                <button
                  type="button"
                  onClick={() => setPayrollEditing(false)}
                  className="px-3 py-1.5 border border-[#C3C6D7] bg-white text-[#434654] text-[12px] font-semibold rounded-none"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "documents",
      icon: "description",
      title: "Documents",
      subtitle: "Contracts, IDs and compliance",
      render: () => (
        <div className="pt-3 pb-1 flex flex-col gap-3">
          {/* Face Verification Reference Photo Compliance Card */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {refPhotoUrl ? (
                <img
                  src={refPhotoUrl}
                  alt="Reference"
                  className="w-12 h-12 object-cover border border-[#C3C6D7] rounded-none shrink-0"
                />
              ) : (
                <div className="w-12 h-12 bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                  <Icon name="face" style={{ fontSize: "22px" }} />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  Clock-in Face Verification ID
                </p>
                <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                  Status:{" "}
                  <strong>
                    {teacher.photo_status === "approved"
                      ? "Approved"
                      : teacher.photo_status === "pending_approval"
                        ? "Pending Approval"
                        : teacher.photo_status === "rejected"
                          ? "Rejected"
                          : "Not Set"}
                  </strong>
                  {faceDescriptor?.captured_at
                    ? ` · Descriptor ${formatDateSafe(faceDescriptor.captured_at)}`
                    : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPhotoOpen(true)}
              className="px-2.5 py-1.5 border border-[#C3C6D7] bg-white text-[#0A52D4] text-[12px] font-semibold rounded-none hover:bg-[#E7E7F2] shrink-0"
            >
              Update photo
            </button>
          </div>

          {/* Uploaded Compliance & Contract Files */}
          {staffDocs.length > 0 && (
            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23]">
              {staffDocs.map((doc) => (
                <li
                  key={doc.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                      {doc.title}
                    </p>
                    <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                      {doc.category || "Document"} · {formatDateSafe(doc.uploaded_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const map = await resolveR2Urls([doc.file_url]);
                          const url = map[doc.file_url] || doc.file_url;
                          if (!isSafeFileUrl(url)) throw new Error("Unsafe URL");
                          window.open(url, "_blank", "noopener,noreferrer");
                        } catch {
                          toast.error("Could not open document.");
                        }
                      }}
                      className="px-2 py-1 bg-[#DBE1FF] text-[#1B2E5F] text-[11px] font-semibold rounded-none hover:bg-[#C7D3FF]"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveDocument(doc.id)}
                      aria-label="Delete document"
                      className="p-1 text-[#BA1A1A] hover:opacity-80"
                    >
                      <Icon name="delete" style={{ fontSize: "16px" }} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Upload New Staff Document */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3 flex flex-col gap-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
              ADD CONTRACT, ID OR CERTIFICATE
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title (e.g. Employment Letter)"
                className={sharpInputClass}
              />
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className={sharpInputClass}
              >
                <option value="Contract">Employment Contract</option>
                <option value="Identity">National / Staff ID</option>
                <option value="Certificate">Academic / TRCN Certificate</option>
                <option value="Compliance">Compliance / NYSC</option>
              </select>
            </div>
            <div>
              <label
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] cursor-pointer ${
                  docUploading ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                <Icon name="upload_file" style={{ fontSize: "16px" }} />
                <span>{docUploading ? "Uploading…" : "Upload file (PDF / Image)"}</span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={handleDocumentUpload}
                />
              </label>
            </div>
          </div>
        </div>
      ),
    },
  ];

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Contextual Royal Blue Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-4"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BackLink
                to={teacher.is_archived ? "/admin/archive" : "/admin/teachers"}
                aria-label={teacher.is_archived ? "Back to School Archive" : "Back to Staff Directory"}
                className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
              >
                <Icon name="arrow_back" style={{ fontSize: "20px" }} />
              </BackLink>
              <span
                style={FONT_HEADLINE}
                className="text-[16px] leading-[22px] font-semibold text-white"
              >
                Staff Profile
              </span>
            </div>

            <span
              className={`px-2 py-1 rounded-none shrink-0 ${
                teacher.is_archived
                  ? "bg-[#E7E7F2] text-[#191B23]"
                  : isInactive
                    ? "bg-[#FEF3C7] text-[#78350F]"
                    : "bg-[#DCFCE7] text-[#14532D]"
              }`}
            >
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                {teacher.is_archived ? "Archived" : isInactive ? "On leave" : "Active"}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-16 h-16 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
              <span
                style={FONT_HEADLINE}
                className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold"
              >
                {getInitials(teacher.full_name)}
              </span>
            </div>

            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white break-words"
              >
                {teacher.full_name}
              </h1>
              <span className="text-[12px] leading-[16px] tabular-nums text-white truncate">
                {staffCode} · {roleTitle}
              </span>
              <span className="text-[12px] leading-[16px] text-white truncate">
                {derivedCampus} · {departmentLine}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2 py-1 rounded-none ${
                isVerifiedStaff
                  ? "bg-[#DCFCE7] text-[#14532D]"
                  : "bg-[#FEF3C7] text-[#78350F]"
              }`}
            >
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                {isVerifiedStaff ? "Verified staff" : "Pending verification"}
              </span>
            </span>

            <span className="px-2 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                {employmentType}
              </span>
            </span>

            {isAdmin && (
              <span className="px-2 py-1 bg-[#DBE1FF] text-[#1B2E5F] rounded-none">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                  {adminGrant?.title || "Admin"}
                </span>
              </span>
            )}
          </div>
        </header>

        <div className="flex-1 flex flex-col gap-3 lg:mt-4 lg:gap-4">
          {teacher.is_archived && (
            <section className="bg-[#F3F3FE] dark:bg-[#191B23] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 bg-[#FEF3C7] text-[#78350F] border border-[#D97706]/30 flex items-center justify-center rounded-none shrink-0">
                  <Icon name="inventory_2" style={{ fontSize: "18px" }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    Archived staff record
                  </p>
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                    {teacher.departure_date ? `Departed ${formatDateSafe(teacher.departure_date)} · ` : ""}
                    Archived{teacher.archived_at ? ` on ${formatDateSafe(teacher.archived_at)}` : ""}
                    {teacher.archived_by ? ` by ${teacher.archived_by}` : ""}
                    {teacher.archived_reason ? ` · Reason: ${teacher.archived_reason}` : ""}
                  </p>
                </div>
              </div>
              <Link
                to="/admin/archive"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] rounded-none shrink-0"
              >
                <Icon name="unarchive" style={{ fontSize: "16px" }} />
                <span>Manage in School Archive</span>
              </Link>
            </section>
          )}

          {/* Pending Profile Edit Approval for this staff member */}
          <PendingProfileApprovals schoolId={effectiveSchoolId} teacherId={teacher.id} />

          {/* 3-Column Sharp Hairline Metric Strip */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4">
            <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#1D1F27]">
              <div className="p-3 flex flex-col gap-1">
                <div
                  className={`w-6 h-1 ${
                    attendanceStats.punctualityPct === null
                      ? "bg-[#DFE1F3] dark:bg-[#434654]"
                      : attendanceHealthy
                        ? "bg-[#15803D]"
                        : "bg-[#D97706]"
                  }`}
                />
                <span
                  style={FONT_HEADLINE}
                  className={`text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums ${
                    attendanceStats.punctualityPct === null
                      ? "text-[#191B23] dark:text-[#E1E2ED]"
                      : attendanceHealthy
                        ? "text-[#15803D]"
                        : "text-[#D97706]"
                  }`}
                >
                  {attendanceDisplay}
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Attendance
                </span>
              </div>

              <div className="p-3 flex flex-col gap-1">
                <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                >
                  {distinctSubjectCount}
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Subjects
                </span>
              </div>

              <div className="p-3 flex flex-col gap-1">
                <div className="w-6 h-1 bg-[#DFE1F3] dark:bg-[#434654]" />
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                >
                  {assignedClasses.length}
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Classes
                </span>
              </div>
            </div>
          </section>

          {/* Profile Sections List */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  STAFF RECORD
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Profile sections
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label="Edit staff profile"
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                >
                  <Icon name="edit" style={{ fontSize: "16px" }} />
                  <span>Edit</span>
                </button>
                {!teacher.is_archived && (
                  <button
                    type="button"
                    onClick={() => setArchiveOpen(true)}
                    aria-label="Archive staff member"
                    title="Move staff member to School Archive"
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    <Icon name="inventory_2" style={{ fontSize: "16px" }} />
                    <span className="hidden sm:inline">Archive</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  aria-label="Remove staff member"
                  title="Move staff member to Recycle Bin"
                  className="inline-flex items-center justify-center w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#BA1A1A] dark:text-[#FFB4AB] rounded-none hover:bg-[#FFDAD6]/40 transition-colors duration-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
              {profileSections.map((sec) => {
                const expanded = openSection === sec.key;
                return (
                  <li key={sec.key}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => toggleSection(sec.key)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] text-[#0A52D4] dark:text-[#B4C5FF] flex items-center justify-center rounded-none shrink-0">
                          <Icon name={sec.icon} style={{ fontSize: "20px" }} />
                        </div>
                        <div className="flex flex-col gap-1 min-w-0 flex-1">
                          <span
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                          >
                            {sec.title}
                          </span>
                          <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                            {sec.subtitle}
                          </span>
                        </div>
                      </div>
                      <Icon
                        name={expanded ? "expand_more" : "chevron_right"}
                        style={{ fontSize: "18px" }}
                        className="text-[#0A52D4] dark:text-[#B4C5FF] shrink-0"
                      />
                    </button>

                    {expanded && <div className="pb-3">{sec.render()}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Edit Staff Dialog */}
        <Dialog open={editing} onOpenChange={setEditing}>
          <DialogContent className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-none">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="h-5 w-5" />
                Edit Staff Profile
              </DialogTitle>
            </DialogHeader>
            <TeacherForm
              initial={teacher}
              submitLabel="Save changes"
              isPending={updateMutation.isPending}
              onCancel={() => setEditing(false)}
              onSubmit={(data) => updateMutation.mutate({ id: teacher.id, data })}
            />
          </DialogContent>
        </Dialog>

        {/* Reference Photo Upload Dialog */}
        <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
          <DialogContent className="w-full max-w-[95vw] sm:max-w-sm rounded-none">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Camera className="h-5 w-5" />
                Update Reference Photo
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <p className="text-sm text-muted-foreground">
                Upload a clear face photo for <strong>{teacher.full_name}</strong>. This is used to
                verify identity at clock-in.
              </p>
              {refPhotoUrl && (
                <div className="flex items-center gap-3">
                  <img
                    src={refPhotoUrl}
                    alt="Current reference"
                    className="h-16 w-16 rounded-none object-cover border border-border"
                  />
                  <span className="text-xs text-muted-foreground">Current photo</span>
                </div>
              )}
              <label
                className={`flex flex-col items-center justify-center gap-2 rounded-none border-2 border-dashed border-border p-6 cursor-pointer hover:bg-muted/30 transition-colors ${
                  photoUploading ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                {photoUploading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                ) : (
                  <Upload className="h-6 w-6 text-muted-foreground" />
                )}
                <span className="text-sm text-muted-foreground">
                  {photoUploading ? "Uploading…" : "Click to choose photo"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoUpload}
                />
              </label>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setPhotoOpen(false)}
                className="rounded-none"
              >
                Cancel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDeleteDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          onConfirm={() => {
            deleteMutation.mutate();
            setConfirmDeleteOpen(false);
          }}
          loading={deleteMutation.isPending}
          title={`Remove ${teacher.full_name || "this staff member"}?`}
          description="When a staff member leaves, use Archive instead to end access while preserving their teaching history. Only move to Recycle Bin / permanently delete when required by your retention policy."
          confirmLabel="Remove staff"
        />

        <ArchiveRecordDialog
          open={archiveOpen}
          onOpenChange={setArchiveOpen}
          schoolId={school?.id}
          recordType="teacher"
          recordIds={teacher?.id ? [teacher.id] : []}
          recordLabel={teacher?.full_name || "Staff member"}
          onArchived={() => {
            qc.invalidateQueries({ queryKey: ["teachers", school?.id] });
            qc.invalidateQueries({ queryKey: ["teacher", id] });
            navigate("/admin/teachers");
          }}
        />

        <PromoteTeacherDialog
          open={promoteOpen}
          onOpenChange={setPromoteOpen}
          teacher={teacher}
          onSave={handlePromote}
          saving={promoting}
        />
      </div>
    </PullToRefresh>
  );
}