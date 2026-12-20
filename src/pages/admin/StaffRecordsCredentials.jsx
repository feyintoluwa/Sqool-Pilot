import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useGoBack } from "@/components/shared/BackLink";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import AppLoader from "@/components/shared/AppLoader";
import PullToRefresh from "@/components/shared/PullToRefresh";
import UpgradeModal from "@/components/subscription/UpgradeModal";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

function Icon({ name, className = "", style = {} }) {
  return (
    <span
      className={`material-symbols-outlined select-none leading-none ${className}`}
      style={{
        fontVariationSettings: "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
        fontSize: "20px",
        ...style,
      }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatShortDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const target = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function getExpiryBadge(expiryDate, fallbackStatus = "On file") {
  const days = daysUntil(expiryDate);
  if (days === null) {
    if (fallbackStatus === "Verified" || fallbackStatus === "Valid") {
      return {
        label: fallbackStatus,
        className: "bg-[#DCFCE7] text-[#14532D]",
        level: "ok",
      };
    }
    return {
      label: fallbackStatus || "On file",
      className: "bg-[#DBE1FF] text-[#1B2E5F]",
      level: "ok",
    };
  }
  if (days < 0) {
    return {
      label: "Expired",
      className: "bg-[#FFDAD6] text-[#93000A]",
      level: "expired",
    };
  }
  if (days <= 60) {
    return {
      label: `${days} days`,
      className: "bg-[#FEF3C7] text-[#78350F]",
      level: "expiring",
    };
  }
  return {
    label: "Valid",
    className: "bg-[#DCFCE7] text-[#14532D]",
    level: "ok",
  };
}

export default function StaffRecordsCredentials() {
  useStatusBarTint("#0A52D4");
  const { staffId } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack("/admin/hr");
  const qc = useQueryClient();
  const { school, schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const canCredentialsVault = canUse("staffCredentialsVault");
  const [showVaultUpgrade, setShowVaultUpgrade] = useState(false);

  const [selectedId, setSelectedId] = useState(staffId || "");
  const [searchStaff, setSearchStaff] = useState("");
  const [editModal, setEditModal] = useState(null); // "assignment" | "contract" | "credential" | "document" | "contact" | null
  const [formState, setFormState] = useState({});

  const { data: teachers = [], isLoading: teachersLoading } = useQuery({
    queryKey: ["hr-records-teachers", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () =>
      base44.entities.Teacher.filter({ school_id: school.id }).then((r) =>
        (Array.isArray(r) ? r : r?.items || []).filter((t) => !t.is_archived)
      ),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["hr-records-classes", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () => base44.entities.Class.filter({ school_id: school.id }),
  });

  const { data: onboardingItems = [] } = useQuery({
    queryKey: ["hr-records-onboarding", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () => base44.entities.OnboardingChecklistItem.filter({ school_id: school.id }),
  });

  const sortedTeachers = useMemo(() => {
    return [...(teachers || [])].sort((a, b) =>
      String(a.full_name || "").localeCompare(String(b.full_name || ""))
    );
  }, [teachers]);

  const filteredTeachers = useMemo(() => {
    const q = searchStaff.trim().toLowerCase();
    if (!q) return sortedTeachers;
    return sortedTeachers.filter((t) =>
      `${t.full_name || ""} ${t.staff_id || ""} ${t.subject || ""} ${t.department || ""} ${t.email || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [sortedTeachers, searchStaff]);

  useEffect(() => {
    if (staffId) {
      setSelectedId(staffId);
    } else if (!selectedId && sortedTeachers.length > 0) {
      setSelectedId(sortedTeachers[0].id);
    }
  }, [staffId, sortedTeachers, selectedId]);

  const teacher = useMemo(
    () => sortedTeachers.find((t) => t.id === selectedId) || sortedTeachers[0] || null,
    [sortedTeachers, selectedId]
  );

  const homeroomClasses = useMemo(() => {
    if (!teacher) return [];
    return (classes || []).filter(
      (c) => c.class_teacher_id === teacher.id || c.teacher_id === teacher.id
    );
  }, [classes, teacher]);

  // Build Credentials list (combines structured teacher.credentials + legacy qualification/certifications)
  const credentialsList = useMemo(() => {
    if (!teacher) return [];
    const items = [];
    if (Array.isArray(teacher.credentials) && teacher.credentials.length > 0) {
      for (const c of teacher.credentials) {
        const badge = c.expiry_date
          ? getExpiryBadge(c.expiry_date, c.status || "Valid")
          : {
              label: c.status || "Verified",
              className:
                c.status === "Expiring"
                  ? "bg-[#FEF3C7] text-[#78350F]"
                  : "bg-[#DCFCE7] text-[#14532D]",
              level: c.status === "Expiring" ? "expiring" : "ok",
            };
        items.push({
          id: c.id || c.title,
          title: c.title,
          subtitle: [
            c.issuer,
            c.expiry_date
              ? `Expires ${formatShortDate(c.expiry_date)}`
              : c.date_label,
          ]
            .filter(Boolean)
            .join(" · "),
          badge,
          editable: true,
        });
      }
    } else {
      if (teacher.qualification) {
        items.push({
          id: "legacy-qual",
          title: teacher.qualification,
          subtitle: "Highest academic qualification",
          badge: {
            label: "Verified",
            className: "bg-[#DCFCE7] text-[#14532D]",
            level: "ok",
          },
        });
      }
      if (teacher.certifications) {
        teacher.certifications
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((cert, idx) => {
            items.push({
              id: `legacy-cert-${idx}`,
              title: cert,
              subtitle: "Professional certification on file",
              badge: {
                label: "Valid",
                className: "bg-[#DCFCE7] text-[#14532D]",
                level: "ok",
              },
            });
          });
      }
    }
    return items;
  }, [teacher]);

  // Build Compliance & Document Expiry list (combines compliance_documents, staff_documents, and onboarding docs)
  const complianceDocs = useMemo(() => {
    if (!teacher) return [];
    const list = [];
    const seenTitles = new Set();

    if (Array.isArray(teacher.compliance_documents)) {
      for (const doc of teacher.compliance_documents) {
        seenTitles.add(String(doc.title || "").toLowerCase());
        const badge = getExpiryBadge(doc.expiry_date, doc.status || "On file");
        const subtitle =
          doc.subtitle ||
          (doc.expiry_date
            ? `Expires ${formatShortDate(doc.expiry_date)}${
                badge.level === "expiring"
                  ? " · Renewal required"
                  : badge.level === "expired"
                  ? " · Overdue"
                  : " · Verified"
              }`
            : "No expiry");
        list.push({
          id: doc.id || doc.title,
          title: doc.title,
          subtitle,
          badge,
          file_url: doc.file_url || "",
          editable: true,
        });
      }
    }

    if (Array.isArray(teacher.staff_documents)) {
      for (const doc of teacher.staff_documents) {
        if (seenTitles.has(String(doc.title || "").toLowerCase())) continue;
        seenTitles.add(String(doc.title || "").toLowerCase());
        const badge = getExpiryBadge(doc.expiry_date, "On file");
        list.push({
          id: doc.id || doc.title,
          title: doc.title || "Staff Document",
          subtitle: doc.expiry_date
            ? `Expires ${formatShortDate(doc.expiry_date)}`
            : doc.uploaded_at
            ? `Uploaded ${formatShortDate(doc.uploaded_at)} · No expiry`
            : "No expiry",
          badge,
          file_url: doc.file_url || "",
        });
      }
    }

    const teacherOnboarding = (onboardingItems || []).filter(
      (i) => i.staff_id === teacher.id && (i.status === "approved" || i.status === "submitted")
    );
    for (const item of teacherOnboarding) {
      if (seenTitles.has(String(item.item_name || "").toLowerCase())) continue;
      seenTitles.add(String(item.item_name || "").toLowerCase());
      list.push({
        id: `onb-${item.id}`,
        title: item.item_name,
        subtitle:
          item.status === "approved"
            ? `Approved ${formatShortDate(item.reviewed_at || item.submitted_at)} · No expiry`
            : "Submitted · Awaiting HR approval",
        badge:
          item.status === "approved"
            ? { label: "Valid", className: "bg-[#DCFCE7] text-[#14532D]", level: "ok" }
            : { label: "Submitted", className: "bg-[#FEF3C7] text-[#78350F]", level: "expiring" },
        file_url: item.file_url || "",
      });
    }

    return list;
  }, [teacher, onboardingItems]);

  // Build Emergency Contacts list
  const emergencyContacts = useMemo(() => {
    if (!teacher) return [];
    if (Array.isArray(teacher.emergency_contacts) && teacher.emergency_contacts.length > 0) {
      return teacher.emergency_contacts;
    }
    if (teacher.emergency_contact) {
      return [
        {
          id: "legacy-ec",
          name: teacher.emergency_contact,
          relationship: "Primary contact",
          phone: "",
          is_primary: true,
        },
      ];
    }
    return [];
  }, [teacher]);

  // Overall compliance badge for the header
  const overallCompliance = useMemo(() => {
    const allLevels = [
      ...credentialsList.map((c) => c.badge?.level),
      ...complianceDocs.map((d) => d.badge?.level),
    ];
    if (allLevels.includes("expired")) {
      return { label: "Action needed", className: "bg-[#FFDAD6] text-[#93000A]" };
    }
    if (allLevels.includes("expiring")) {
      return { label: "Expiring soon", className: "bg-[#FEF3C7] text-[#78350F]" };
    }
    return { label: "Compliant", className: "bg-[#DCFCE7] text-[#14532D]" };
  }, [credentialsList, complianceDocs]);

  const updateTeacherMutation = useMutation({
    mutationFn: ({ id, patch }) => base44.entities.Teacher.update(id, patch),
    onSuccess: () => {
      toast.success("Staff record updated");
      setEditModal(null);
      qc.invalidateQueries({ queryKey: ["hr-records-teachers", school?.id] });
    },
    onError: () => toast.error("Could not save changes."),
  });

  const openModal = (type) => {
    if (!teacher) return;
    if ((type === "credential" || type === "document") && !canCredentialsVault) {
      setShowVaultUpgrade(true);
      return;
    }
    if (type === "assignment") {
      setFormState({
        staff_id: teacher.staff_id || "",
        subject: teacher.subject || "",
        department: teacher.department || "",
        reports_to: teacher.reports_to || "",
        employment_type: teacher.employment_type || "Full-time",
      });
    } else if (type === "contract") {
      setFormState({
        contract_status: teacher.contract_status || "Permanent",
        contract_start_date: teacher.contract_start_date || teacher.date_joined || "",
        contract_end_date: teacher.contract_end_date || "",
        weekly_schedule: teacher.weekly_schedule || "",
        probation_status: teacher.probation_status || "Completed",
        notice_period: teacher.notice_period || "60 days",
      });
    } else if (type === "credential") {
      setFormState({
        title: "",
        issuer: "",
        date_label: "",
        expiry_date: "",
        status: "Verified",
      });
    } else if (type === "document") {
      setFormState({
        title: "",
        subtitle: "",
        expiry_date: "",
        status: "On file",
      });
    } else if (type === "contact") {
      setFormState({
        name: "",
        relationship: "",
        phone: "",
        is_primary: emergencyContacts.length === 0,
      });
    }
    setEditModal(type);
  };

  const handleSaveModal = (e) => {
    e.preventDefault();
    if (!teacher) return;

    if (editModal === "assignment") {
      updateTeacherMutation.mutate({
        id: teacher.id,
        patch: {
          staff_id: formState.staff_id?.trim() || "",
          subject: formState.subject?.trim() || "",
          department: formState.department?.trim() || "",
          reports_to: formState.reports_to?.trim() || "",
          employment_type: formState.employment_type?.trim() || "Full-time",
        },
      });
      return;
    }

    if (editModal === "contract") {
      updateTeacherMutation.mutate({
        id: teacher.id,
        patch: {
          contract_status: formState.contract_status?.trim() || "Permanent",
          contract_start_date: formState.contract_start_date || "",
          contract_end_date: formState.contract_end_date || "",
          weekly_schedule: formState.weekly_schedule?.trim() || "",
          probation_status: formState.probation_status?.trim() || "",
          notice_period: formState.notice_period?.trim() || "",
        },
      });
      return;
    }

    if (editModal === "credential") {
      if (!formState.title?.trim()) {
        toast.error("Credential title is required.");
        return;
      }
      const existing = Array.isArray(teacher.credentials) ? [...teacher.credentials] : [];
      existing.push({
        id: `cred-${Date.now()}`,
        title: formState.title.trim(),
        issuer: formState.issuer?.trim() || "",
        date_label: formState.date_label?.trim() || "",
        expiry_date: formState.expiry_date || "",
        status: formState.status || "Verified",
      });
      updateTeacherMutation.mutate({ id: teacher.id, patch: { credentials: existing } });
      return;
    }

    if (editModal === "document") {
      if (!formState.title?.trim()) {
        toast.error("Document title is required.");
        return;
      }
      const existing = Array.isArray(teacher.compliance_documents)
        ? [...teacher.compliance_documents]
        : [];
      existing.push({
        id: `doc-${Date.now()}`,
        title: formState.title.trim(),
        subtitle: formState.subtitle?.trim() || "",
        expiry_date: formState.expiry_date || "",
        status: formState.status || "On file",
      });
      updateTeacherMutation.mutate({
        id: teacher.id,
        patch: { compliance_documents: existing },
      });
      return;
    }

    if (editModal === "contact") {
      if (!formState.name?.trim() || !formState.phone?.trim()) {
        toast.error("Contact name and phone are required.");
        return;
      }
      const existing = Array.isArray(teacher.emergency_contacts)
        ? [...teacher.emergency_contacts]
        : [];
      existing.push({
        id: `ec-${Date.now()}`,
        name: formState.name.trim(),
        relationship: formState.relationship?.trim() || "Emergency contact",
        phone: formState.phone.trim(),
        is_primary: Boolean(formState.is_primary),
      });
      updateTeacherMutation.mutate({
        id: teacher.id,
        patch: { emergency_contacts: existing },
      });
    }
  };

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["hr-records-teachers", school?.id] }),
      qc.invalidateQueries({ queryKey: ["hr-records-classes", school?.id] }),
      qc.invalidateQueries({ queryKey: ["hr-records-onboarding", school?.id] }),
    ]);

  if (schoolLoading || teachersLoading) return <AppLoader />;

  const displayStaffCode =
    teacher?.staff_id || (teacher?.id ? `STAFF-${teacher.id.slice(-4).toUpperCase()}` : "STAFF");
  const displayRole = teacher?.subject ? `${teacher.subject} Teacher` : "Teaching Staff";
  const displayDept = teacher?.department || (teacher?.subject ? `${teacher.subject} Dept` : "General");
  const displayEmployment = teacher?.employment_type || "Full-time";
  const displayHomeroom =
    homeroomClasses.length > 0
      ? homeroomClasses.map((c) => c.name).join(", ")
      : "Not assigned";
  const displayContractTerm =
    teacher?.contract_start_date || teacher?.contract_end_date
      ? `${formatShortDate(teacher.contract_start_date) || "Start"} – ${
          formatShortDate(teacher.contract_end_date) || "Ongoing"
        }`
      : teacher?.date_joined
      ? `Joined ${formatShortDate(teacher.date_joined)}`
      : "Not set";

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
              <button
                type="button"
                onClick={goBack}
                aria-label="Back to Staff Profile"
                className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors shrink-0"
              >
                <Icon name="arrow_back" />
              </button>
              <span style={FONT_HEADLINE} className="text-[16px] leading-[22px] font-semibold">
                Records &amp; credentials
              </span>
            </div>
            {teacher && (
              <span
                className={`px-2 py-1 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold ${overallCompliance.className}`}
              >
                {overallCompliance.label}
              </span>
            )}
          </div>

          {teacher ? (
            <>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                  <span style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    {getInitials(teacher.full_name)}
                  </span>
                </div>
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <h1
                    style={FONT_HEADLINE}
                    className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-white truncate"
                  >
                    {teacher.full_name}
                  </h1>
                  <span className="text-[12px] leading-[16px] tabular-nums text-white/90 truncate">
                    {displayStaffCode} · {displayRole}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                    {displayDept}
                  </span>
                  <span className="px-2 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                    {displayEmployment}
                  </span>
                </div>

                {/* Staff Switcher */}
                {sortedTeachers.length > 1 && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Select staff member"
                      value={teacher.id}
                      onChange={(e) => {
                        setSelectedId(e.target.value);
                        navigate(`/admin/hr/staff-records/${e.target.value}`, { replace: true });
                      }}
                      className="h-8 border border-white/40 bg-[#003CA4] text-white px-2.5 text-[12px] font-semibold rounded-none focus:outline-none"
                    >
                      {sortedTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-2">
              <h1 style={FONT_HEADLINE} className="text-[22px] font-bold text-white">
                No staff records yet
              </h1>
              <p className="text-[13px] text-white/85 mt-1">
                Hire a candidate in Hiring &amp; Onboarding or add a teacher to view their records &amp; credentials here.
              </p>
            </div>
          )}
        </header>

        {/* Main Content */}
        {teacher && (
          <main className="flex-1 flex flex-col gap-3 pb-10 lg:px-6 lg:pt-4 max-w-4xl w-full mx-auto">
            {/* Quick Staff Filter Bar when many staff exist */}
            {sortedTeachers.length > 5 && (
              <div className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 py-2.5 flex items-center gap-2">
                <input
                  type="search"
                  value={searchStaff}
                  onChange={(e) => setSearchStaff(e.target.value)}
                  placeholder="Quick find staff by name, ID, or department..."
                  className="h-8 flex-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-3 text-[12px] rounded-none"
                />
                {searchStaff.trim() && filteredTeachers.length > 0 && (
                  <select
                    aria-label="Matching staff"
                    value={teacher.id}
                    onChange={(e) => {
                      setSelectedId(e.target.value);
                      navigate(`/admin/hr/staff-records/${e.target.value}`, { replace: true });
                    }}
                    className="h-8 border border-[#0A52D4] bg-white dark:bg-[#191B23] px-2 text-[12px] font-semibold rounded-none"
                  >
                    {filteredTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Section 1: Role & Department */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    ASSIGNMENT
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    Role &amp; department
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    style={FONT_MONO}
                    className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#0A52D4]"
                  >
                    {displayStaffCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => openModal("assignment")}
                    className="text-[12px] font-semibold text-[#0A52D4] hover:underline"
                  >
                    Edit
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-y divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#1D1F27]">
                <div className="p-3 flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    ROLE
                  </span>
                  <span className="text-[14px] leading-[18px] font-semibold">
                    {displayRole}
                  </span>
                </div>
                <div className="p-3 flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    DEPARTMENT
                  </span>
                  <span className="text-[14px] leading-[18px] font-semibold">
                    {teacher.department || "General"}
                  </span>
                </div>
                <div className="p-3 flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    HOMEROOM
                  </span>
                  <span className="text-[14px] leading-[18px] font-semibold">
                    {displayHomeroom}
                  </span>
                </div>
                <div className="p-3 flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    REPORTS TO
                  </span>
                  <span className="text-[14px] leading-[18px] font-semibold">
                    {teacher.reports_to || "Principal"}
                  </span>
                </div>
              </div>
            </section>

            {/* Section 2: Contract Terms */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    EMPLOYMENT
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    Contract terms
                  </h2>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                    {teacher.contract_status || "Permanent"}
                  </span>
                  <button
                    type="button"
                    onClick={() => openModal("contract")}
                    className="text-[12px] font-semibold text-[#0A52D4] hover:underline"
                  >
                    Edit
                  </button>
                </div>
              </div>

              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                <li className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Contract term</span>
                  <span style={FONT_MONO} className="text-[13px] font-semibold tabular-nums">
                    {displayContractTerm}
                  </span>
                </li>
                <li className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Weekly schedule</span>
                  <span className="text-[14px] font-semibold tabular-nums">
                    {teacher.weekly_schedule || "40 hrs (Full-time)"}
                  </span>
                </li>
                <li className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Probation status</span>
                  <span className="text-[14px] font-semibold text-[#15803D]">
                    {teacher.probation_status || "Completed"}
                  </span>
                </li>
                <li className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Notice period</span>
                  <span className="text-[14px] font-semibold tabular-nums">
                    {teacher.notice_period || "60 days"}
                  </span>
                </li>
              </ul>
            </section>

            {/* Section 3: Qualifications & Certifications */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    CREDENTIALS
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    Qualifications &amp; certs
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[12px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                    {credentialsList.length} on file
                  </span>
                  <button
                    type="button"
                    onClick={() => openModal("credential")}
                    className="text-[12px] font-semibold text-[#0A52D4] hover:underline"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {credentialsList.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-4 text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No qualifications or certifications recorded yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {credentialsList.map((cred) => (
                    <li key={cred.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <span style={FONT_HEADLINE} className="text-[16px] leading-[22px] font-semibold">
                          {cred.title}
                        </span>
                        <span className="text-[12px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                          {cred.subtitle || "On file"}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold ${cred.badge.className}`}
                      >
                        {cred.badge.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Section 4: Document Expiry Dates */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    COMPLIANCE
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    Document expiry dates
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => openModal("document")}
                  className="text-[14px] leading-[18px] font-semibold text-[#0A52D4] hover:text-[#003CA4] shrink-0"
                >
                  Manage
                </button>
              </div>

              {complianceDocs.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-4 text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No tracked compliance documents yet. Click <strong>Manage</strong> to add document expiry dates.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {complianceDocs.map((doc) => (
                    <li key={doc.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <span style={FONT_HEADLINE} className="text-[16px] leading-[22px] font-semibold">
                          {doc.title}
                        </span>
                        <span className="text-[12px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                          {doc.subtitle}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums ${doc.badge.className}`}
                      >
                        {doc.badge.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Section 5: Emergency Contacts */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    SAFETY
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    Emergency contacts
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[12px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                    {emergencyContacts.length} {emergencyContacts.length === 1 ? "contact" : "contacts"}
                  </span>
                  <button
                    type="button"
                    onClick={() => openModal("contact")}
                    className="text-[12px] font-semibold text-[#0A52D4] hover:underline"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {emergencyContacts.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-4 text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No emergency contacts added yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {emergencyContacts.map((ec, idx) => (
                    <li key={ec.id || idx} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <span style={FONT_HEADLINE} className="text-[16px] leading-[22px] font-semibold">
                          {ec.name}
                        </span>
                        <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                          {ec.relationship || "Contact"}
                          {ec.is_primary ? " · Primary contact" : idx > 0 ? " · Secondary contact" : ""}
                        </span>
                      </div>
                      {ec.phone && (
                        <a
                          href={`tel:${ec.phone}`}
                          style={FONT_MONO}
                          className={`text-[13px] font-semibold tabular-nums shrink-0 ${
                            ec.is_primary || idx === 0
                              ? "text-[#0A52D4]"
                              : "text-[#191B23] dark:text-[#E1E2ED]"
                          }`}
                        >
                          {ec.phone}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </main>
        )}

        {/* Inline Edit Modal */}
        {editModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditModal(null);
            }}
          >
            <div className="w-full max-w-md border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none shadow-2xl">
              <div className="bg-[#0A52D4] text-white px-5 py-3.5 flex items-center justify-between">
                <h3 style={FONT_HEADLINE} className="text-[16px] font-bold">
                  {editModal === "assignment"
                    ? "Edit Role & Department"
                    : editModal === "contract"
                    ? "Edit Contract Terms"
                    : editModal === "credential"
                    ? "Add Qualification / Certification"
                    : editModal === "document"
                    ? "Add Compliance Document Expiry"
                    : "Add Emergency Contact"}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditModal(null)}
                  className="h-7 w-7 border border-white/40 flex items-center justify-center text-xs"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveModal} className="p-5 space-y-3.5 text-[13px]">
                {editModal === "assignment" && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Staff ID
                      </label>
                      <input
                        type="text"
                        value={formState.staff_id || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, staff_id: e.target.value }))}
                        placeholder="e.g. STAFF-0412"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Subject / Role
                      </label>
                      <input
                        type="text"
                        value={formState.subject || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, subject: e.target.value }))}
                        placeholder="e.g. Science"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Department
                      </label>
                      <input
                        type="text"
                        value={formState.department || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, department: e.target.value }))}
                        placeholder="e.g. Science"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Reports To
                      </label>
                      <input
                        type="text"
                        value={formState.reports_to || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, reports_to: e.target.value }))}
                        placeholder="e.g. Principal"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Employment Type
                      </label>
                      <select
                        value={formState.employment_type || "Full-time"}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, employment_type: e.target.value }))
                        }
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      >
                        <option value="Full-time">Full-time</option>
                        <option value="Part-time">Part-time</option>
                        <option value="Contract">Contract</option>
                        <option value="NYSC">NYSC</option>
                        <option value="Teaching Practice">Teaching Practice</option>
                      </select>
                    </div>
                  </>
                )}

                {editModal === "contract" && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Contract Status
                      </label>
                      <input
                        type="text"
                        value={formState.contract_status || ""}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, contract_status: e.target.value }))
                        }
                        placeholder="e.g. Permanent, Fixed-term"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                          Start Date
                        </label>
                        <input
                          type="date"
                          value={formState.contract_start_date || ""}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, contract_start_date: e.target.value }))
                          }
                          className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-2.5 rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                          End Date
                        </label>
                        <input
                          type="date"
                          value={formState.contract_end_date || ""}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, contract_end_date: e.target.value }))
                          }
                          className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-2.5 rounded-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Weekly Schedule
                      </label>
                      <input
                        type="text"
                        value={formState.weekly_schedule || ""}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, weekly_schedule: e.target.value }))
                        }
                        placeholder="e.g. 40 hrs (24 teaching)"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                          Probation Status
                        </label>
                        <input
                          type="text"
                          value={formState.probation_status || ""}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, probation_status: e.target.value }))
                          }
                          placeholder="e.g. Completed"
                          className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                          Notice Period
                        </label>
                        <input
                          type="text"
                          value={formState.notice_period || ""}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, notice_period: e.target.value }))
                          }
                          placeholder="e.g. 60 days"
                          className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                        />
                      </div>
                    </div>
                  </>
                )}

                {editModal === "credential" && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={formState.title || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                        placeholder="e.g. B.Sc (Ed) Biology or TRCN License #TL-88412"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Issuing Institution / Board
                      </label>
                      <input
                        type="text"
                        value={formState.issuer || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, issuer: e.target.value }))}
                        placeholder="e.g. University of Lagos or TRCN"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                          Awarded / Issued
                        </label>
                        <input
                          type="text"
                          value={formState.date_label || ""}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, date_label: e.target.value }))
                          }
                          placeholder="e.g. Awarded 2018"
                          className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                          Expiry Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={formState.expiry_date || ""}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, expiry_date: e.target.value }))
                          }
                          className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-2.5 rounded-none"
                        />
                      </div>
                    </div>
                  </>
                )}

                {editModal === "document" && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Document Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={formState.title || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                        placeholder="e.g. Signed Employment Contract or Lab Safety Clearance"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Note / Signed Date
                      </label>
                      <input
                        type="text"
                        value={formState.subtitle || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, subtitle: e.target.value }))}
                        placeholder="e.g. Signed 01 Sep 2024 · No expiry"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Expiry Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={formState.expiry_date || ""}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, expiry_date: e.target.value }))
                        }
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-2.5 rounded-none"
                      />
                    </div>
                  </>
                )}

                {editModal === "contact" && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Contact Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formState.name || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                        placeholder="e.g. Priya Patel"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Relationship
                      </label>
                      <input
                        type="text"
                        value={formState.relationship || ""}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, relationship: e.target.value }))
                        }
                        placeholder="e.g. Spouse, Brother, Next of Kin"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-[#434654] mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={formState.phone || ""}
                        onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                        placeholder="e.g. +234 801 234 5678"
                        className="h-10 w-full border border-[#C3C6D7] bg-white dark:bg-[#191B23] px-3 rounded-none"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-[12px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formState.is_primary)}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, is_primary: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#0A52D4]"
                      />
                      <span>Mark as primary emergency contact</span>
                    </label>
                  </>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#C3C6D7]">
                  <button
                    type="button"
                    onClick={() => setEditModal(null)}
                    className="px-4 py-2 border border-[#C3C6D7] text-[12px] font-semibold rounded-none"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateTeacherMutation.isPending}
                    className="px-4 py-2 bg-[#0A52D4] text-white text-[12px] font-semibold uppercase tracking-wider rounded-none disabled:opacity-60"
                  >
                    {updateTeacherMutation.isPending ? "Saving..." : "Save"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      <UpgradeModal
        open={showVaultUpgrade}
        onClose={() => setShowVaultUpgrade(false)}
        featureKey="staffCredentialsVault"
        currentPlan={subscription?.current_plan}
      />
    </PullToRefresh>
  );
}
