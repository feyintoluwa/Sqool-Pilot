import { useState, useMemo, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuth } from "@/lib/AuthContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import VacancyFormModal from "@/components/hr/VacancyFormModal";
import EmbedCareersSection from "@/components/hr/EmbedCareersSection";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import AppLoader from "@/components/shared/AppLoader";
import { toast } from "sonner";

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

function slugify(str) {
  return String(str || "school")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "school";
}

function formatDeadline(dateStr) {
  if (!dateStr) return "No deadline";
  try {
    return format(parseISO(String(dateStr).slice(0, 10)), "dd MMM yyyy");
  } catch {
    return dateStr;
  }
}

const CONTRACT_LABELS = {
  "full-time": "Full-Time",
  "part-time": "Part-Time",
  visiting: "Visiting",
  NYSC: "NYSC",
  "teaching-practice": "Teaching Practice",
};

const STATUS_BADGE = {
  published: { label: "Published", cls: "bg-[#DCFCE7] text-[#14532D]" },
  draft: { label: "Draft", cls: "bg-[#FEF3C7] text-[#78350F]" },
  closed: { label: "Closed", cls: "bg-[#E7E7F2] text-[#434654]" },
};

export default function SchoolHR() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const [activeTab, setActiveTab] = useState("vacancies"); // vacancies | applications | onboarding
  const [statusFilter, setStatusFilter] = useState("all"); // all | published | draft | closed
  const [search, setSearch] = useState("");
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingVacancy, setEditingVacancy] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [selectedVacancyFilter, setSelectedVacancyFilter] = useState("all");
  const [notifOpen, setNotifOpen] = useState(false);
  const autoClosedIdsRef = useRef(new Set());

  const { data: vacancies = [], isLoading: vacanciesLoading } = useQuery({
    queryKey: ["hr-vacancies", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Vacancy.filter({ school_id: school.id }, "-created_date", 200).then(
            toArray
          )
        : [],
    enabled: !!school,
  });

  const { data: applications = [], isLoading: appsLoading } = useQuery({
    queryKey: ["hr-applications", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Application.filter({ school_id: school.id }, "-created_date", 500).then(
            toArray
          )
        : [],
    enabled: !!school,
  });

  const { data: checklistItems = [], isLoading: checklistLoading } = useQuery({
    queryKey: ["hr-onboarding", school?.id],
    queryFn: () =>
      school
        ? base44.entities.OnboardingChecklistItem.filter(
            { school_id: school.id },
            "-created_date",
            500
          ).then(toArray)
        : [],
    enabled: !!school,
  });

  // Auto-close any published vacancy whose deadline has passed
  useEffect(() => {
    if (!school?.id || vacancies.length === 0) return;
    const expired = vacancies.filter(
      (v) =>
        v.status === "published" &&
        v.deadline &&
        String(v.deadline).slice(0, 10) < todayStr &&
        !autoClosedIdsRef.current.has(v.id)
    );
    if (expired.length === 0) return;

    expired.forEach((v) => autoClosedIdsRef.current.add(v.id));
    Promise.all(
      expired.map((v) => base44.entities.Vacancy.update(v.id, { status: "closed" }).catch(() => null))
    ).then(() => {
      qc.invalidateQueries({ queryKey: ["hr-vacancies", school.id] });
    });
  }, [vacancies, todayStr, school?.id, qc]);

  // Derived effective vacancies (immediately treats expired published vacancies as closed)
  const effectiveVacancies = useMemo(() => {
    return vacancies.map((v) => {
      const deadlineStr = v.deadline ? String(v.deadline).slice(0, 10) : "";
      const isExpired = !!deadlineStr && deadlineStr < todayStr;
      const effectiveStatus = v.status === "published" && isExpired ? "closed" : v.status || "draft";
      return {
        ...v,
        effectiveStatus,
        isExpired,
      };
    });
  }, [vacancies, todayStr]);

  // Application counts per vacancy
  const appCountByVacancy = useMemo(() => {
    const map = new Map();
    applications.forEach((a) => {
      if (a.vacancy_id) map.set(a.vacancy_id, (map.get(a.vacancy_id) || 0) + 1);
    });
    return map;
  }, [applications]);

  const stats = useMemo(() => {
    const total = effectiveVacancies.length;
    const published = effectiveVacancies.filter((v) => v.effectiveStatus === "published").length;
    const draft = effectiveVacancies.filter((v) => v.effectiveStatus === "draft").length;
    const closed = effectiveVacancies.filter((v) => v.effectiveStatus === "closed").length;
    return { total, published, draft, closed, totalApplications: applications.length };
  }, [effectiveVacancies, applications.length]);

  const filteredVacancies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effectiveVacancies.filter((v) => {
      if (statusFilter !== "all" && v.effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        (v.title || "").toLowerCase().includes(q) ||
        (v.subject || "").toLowerCase().includes(q) ||
        (v.class_level || "").toLowerCase().includes(q) ||
        (v.location || "").toLowerCase().includes(q)
      );
    });
  }, [effectiveVacancies, statusFilter, search]);

  // Mutations
  const saveVacancyMutation = useMutation({
    mutationFn: async (payload) => {
      if (!school?.id) throw new Error("School not loaded");
      const nowIso = new Date().toISOString();
      if (editingVacancy?.id) {
        return base44.entities.Vacancy.update(editingVacancy.id, payload);
      }
      return base44.entities.Vacancy.create({
        ...payload,
        school_id: school.id,
        created_by: user?.email || "",
        created_at: nowIso,
      });
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["hr-vacancies", school?.id] });
      setFormModalOpen(false);
      setEditingVacancy(null);
      toast.success(
        editingVacancy
          ? "Vacancy updated"
          : vars.status === "published"
            ? "Vacancy published"
            : "Vacancy saved as draft"
      );
    },
    onError: () => toast.error("Could not save vacancy. Please try again."),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => base44.entities.Vacancy.update(id, { status }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["hr-vacancies", school?.id] });
      toast.success(
        vars.status === "published"
          ? "Vacancy published"
          : vars.status === "closed"
            ? "Vacancy closed"
            : "Vacancy moved to draft"
      );
    },
    onError: () => toast.error("Could not update vacancy status."),
  });

  const duplicateMutation = useMutation({
    mutationFn: async (v) => {
      if (!school?.id) throw new Error("School not loaded");
      return base44.entities.Vacancy.create({
        school_id: school.id,
        title: `${v.title} (Copy)`,
        subject: v.subject || "",
        class_level: v.class_level || "",
        contract_type: v.contract_type || "full-time",
        location: v.location || "",
        description: v.description || "",
        requirements: v.requirements || "",
        required_documents: Array.isArray(v.required_documents) ? [...v.required_documents] : [],
        screening_questions: Array.isArray(v.screening_questions) ? [...v.screening_questions] : [],
        deadline: v.deadline || "",
        status: "draft",
        show_on_careers_page: v.show_on_careers_page !== false,
        show_on_job_board: !!v.show_on_job_board,
        created_by: user?.email || "",
        created_at: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr-vacancies", school?.id] });
      toast.success("Vacancy duplicated as draft");
    },
    onError: () => toast.error("Could not duplicate vacancy."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Vacancy.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr-vacancies", school?.id] });
      toast.success("Vacancy deleted");
    },
    onError: () => toast.error("Could not delete vacancy."),
  });

  const schoolSlug = useMemo(
    () => (school?.slug || school?.username || slugify(school?.name)).toLowerCase(),
    [school]
  );

  const handleCopyPublicLink = async (vacancy) => {
    // Ensure school.slug is persisted if missing
    if (school?.id && !school.slug && schoolSlug) {
      base44.entities.School.update(school.id, { slug: schoolSlug }).catch(() => {});
    }
    const url = `${window.location.origin}/careers/${schoolSlug}/${vacancy.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Public vacancy link copied to clipboard");
    } catch {
      toast.info(url);
    }
  };

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["hr-vacancies", school?.id] }),
      qc.invalidateQueries({ queryKey: ["hr-applications", school?.id] }),
      qc.invalidateQueries({ queryKey: ["hr-onboarding", school?.id] }),
    ]);

  if (schoolLoading) return <AppLoader />;

  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const defaultLocation = [school?.city, school?.state].filter(Boolean).join(", ");

  const mainTabs = [
    { key: "vacancies", label: `Vacancies (${stats.total})` },
    { key: "applications", label: `Applications (${applications.length})` },
    { key: "onboarding", label: `Onboarding (${checklistItems.length})` },
  ];

  const statusTabs = [
    { key: "all", label: `All (${stats.total})` },
    { key: "published", label: `Published (${stats.published})` },
    { key: "draft", label: `Draft (${stats.draft})` },
    { key: "closed", label: `Closed (${stats.closed})` },
  ];

  const filteredApplications =
    selectedVacancyFilter === "all"
      ? applications
      : applications.filter((a) => a.vacancy_id === selectedVacancyFilter);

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
                    aria-label="Search school"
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
                {stats.published} open {stats.published === 1 ? "vacancy" : "vacancies"} ·{" "}
                {applications.length} {applications.length === 1 ? "application" : "applications"}
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                School HR
              </h1>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={totalUnread > 0 ? "Notifications, unread alerts" : "Notifications"}
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100"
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
          {/* Workflow Tabs + KPI Summary */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
            {/* Main HR Workflow Tabs: Vacancies | Applications | Onboarding */}
            <div
              role="tablist"
              aria-label="School HR workflow tabs"
              className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
            >
              {mainTabs.map((tab) => {
                const selected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.key)}
                    className={`py-2.5 px-2 text-center rounded-none transition-colors duration-100 ${
                      selected
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE]"
                    }`}
                  >
                    <span className="text-[12px] sm:text-[13px] leading-[16px] font-semibold truncate block">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 4-Metric HR Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-y sm:divide-y-0 sm:divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
              <div className="p-3 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  TOTAL VACANCIES
                </span>
                <span style={FONT_HEADLINE} className="text-[20px] font-bold tabular-nums">
                  {stats.total}
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  PUBLISHED
                </span>
                <span style={FONT_HEADLINE} className="text-[20px] font-bold tabular-nums text-[#15803D]">
                  {stats.published}
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  DRAFTS
                </span>
                <span style={FONT_HEADLINE} className="text-[20px] font-bold tabular-nums text-[#D97706]">
                  {stats.draft}
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  APPLICATIONS
                </span>
                <span
                  style={FONT_HEADLINE}
                  className="text-[20px] font-bold tabular-nums text-[#0A52D4] dark:text-[#B4C5FF]"
                >
                  {stats.totalApplications}
                </span>
              </div>
            </div>
          </section>

          {/* ── TAB 1: VACANCIES ─────────────────────────────────────────────── */}
          {activeTab === "vacancies" && (
            <>
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    RECRUITMENT
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                    Vacancies ({filteredVacancies.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingVacancy(null);
                    setFormModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
                >
                  <Icon name="add_box" style={{ fontSize: "18px" }} />
                  <span>Create vacancy</span>
                </button>
              </div>

              {/* Search + Status Filter */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                  <Icon
                    name="search"
                    style={{ fontSize: "18px" }}
                    className="text-[#434654] pl-3 shrink-0"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search title, subject, level, or location..."
                    className="w-full bg-transparent border-0 px-2.5 py-2 text-[13px] focus:outline-none focus:ring-0"
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Filter vacancies by status"
                  className="grid grid-cols-4 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                >
                  {statusTabs.map((t) => {
                    const selected = statusFilter === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setStatusFilter(t.key)}
                        className={`py-2 px-1 text-center rounded-none transition-colors duration-100 ${
                          selected
                            ? "bg-[#0A52D4] text-white"
                            : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE]"
                        }`}
                      >
                        <span className="text-[11px] font-semibold truncate block">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vacancy List */}
              {vacanciesLoading ? (
                <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="p-4 animate-pulse space-y-2">
                      <div className="h-5 bg-[#E7E7F2] w-1/3" />
                      <div className="h-3 bg-[#EDEDF8] w-2/3" />
                    </div>
                  ))}
                </div>
              ) : filteredVacancies.length === 0 ? (
                <div className="border border-[#C3C6D7] dark:border-[#434654] py-10 px-4 text-center">
                  <p className="text-[15px] font-semibold">
                    {stats.total === 0 ? "No vacancies posted yet" : "No vacancies match this filter"}
                  </p>
                  <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                    {stats.total === 0
                      ? "Create your first vacancy to start collecting teacher and staff applications."
                      : "Try clearing your search or status filter."}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                  {filteredVacancies.map((v) => {
                    const badge = STATUS_BADGE[v.effectiveStatus] || STATUS_BADGE.draft;
                    const appCount = appCountByVacancy.get(v.id) || 0;
                    const contractLabel = CONTRACT_LABELS[v.contract_type] || v.contract_type || "Full-Time";

                    return (
                      <li
                        key={v.id}
                        className="p-4 flex flex-col gap-3 hover:bg-[#F3F3FE]/60 dark:hover:bg-[#282A32]/60 transition-colors"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-col gap-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3
                                style={FONT_HEADLINE}
                                className="text-[16px] leading-[22px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                              >
                                {v.title}
                              </h3>
                              <span className={`px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                                {badge.label}
                                {v.isExpired && v.effectiveStatus === "closed" ? " (Expired)" : ""}
                              </span>
                              <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#DBE1FF] text-[#1B2E5F]">
                                {contractLabel}
                              </span>
                            </div>

                            <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              {v.subject && <span>{v.subject}</span>}
                              {v.class_level && <span>· {v.class_level}</span>}
                              {v.location && <span>· {v.location}</span>}
                              <span className="tabular-nums">
                                · Deadline: {formatDeadline(v.deadline)}
                              </span>
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                              {v.show_on_careers_page !== false && (
                                <span className="px-2 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] font-semibold">
                                  School careers page
                                </span>
                              )}
                              {v.show_on_job_board && (
                                <span className="px-2 py-0.5 border border-[#0A52D4]/40 bg-[#DBE1FF]/40 text-[#0A52D4] dark:text-[#B4C5FF] font-semibold">
                                  Sqool Pilot job board
                                </span>
                              )}
                              {Array.isArray(v.required_documents) && v.required_documents.length > 0 && (
                                <span className="text-[#434654] dark:text-[#C3C6D7]">
                                  {v.required_documents.length} required doc
                                  {v.required_documents.length === 1 ? "" : "s"}
                                </span>
                              )}
                              {Array.isArray(v.screening_questions) && v.screening_questions.length > 0 && (
                                <span className="text-[#434654] dark:text-[#C3C6D7]">
                                  · {v.screening_questions.length} screening question
                                  {v.screening_questions.length === 1 ? "" : "s"}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Application Count Pill */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVacancyFilter(v.id);
                              setActiveTab("applications");
                            }}
                            className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-center hover:border-[#0A52D4] shrink-0 rounded-none"
                          >
                            <span
                              style={FONT_MONO}
                              className="text-[18px] font-bold block leading-none text-[#0A52D4] dark:text-[#B4C5FF]"
                            >
                              {appCount}
                            </span>
                            <span className="text-[10px] uppercase tracking-[0.5px] font-semibold text-[#434654] dark:text-[#C3C6D7] mt-1 block">
                              {appCount === 1 ? "Applicant" : "Applicants"}
                            </span>
                          </button>
                        </div>

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#C3C6D7]/70 dark:border-[#434654]">
                          <button
                            type="button"
                            onClick={() => handleCopyPublicLink(v)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#F3F3FE] rounded-none"
                          >
                            <Icon name="link" style={{ fontSize: "15px" }} />
                            <span>Copy link</span>
                          </button>

                          {v.effectiveStatus !== "published" ? (
                            <button
                              type="button"
                              disabled={statusMutation.isPending}
                              onClick={() => statusMutation.mutate({ id: v.id, status: "published" })}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#15803D] text-white text-[12px] font-semibold hover:bg-[#14532D] rounded-none"
                            >
                              <Icon name="publish" style={{ fontSize: "15px" }} />
                              <span>{v.effectiveStatus === "closed" ? "Reopen" : "Publish"}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={statusMutation.isPending}
                              onClick={() => statusMutation.mutate({ id: v.id, status: "closed" })}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#78350F] hover:bg-[#FEF3C7] rounded-none"
                            >
                              <Icon name="block" style={{ fontSize: "15px" }} />
                              <span>Close</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setEditingVacancy(v);
                              setFormModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] rounded-none"
                          >
                            <Icon name="edit" style={{ fontSize: "15px" }} />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            disabled={duplicateMutation.isPending}
                            onClick={() => duplicateMutation.mutate(v)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] rounded-none"
                          >
                            <Icon name="content_copy" style={{ fontSize: "15px" }} />
                            <span>Duplicate</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmDelete(v)}
                            className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#BA1A1A] hover:bg-[#FFDAD6]/40 rounded-none"
                          >
                            <Icon name="delete" style={{ fontSize: "15px" }} />
                            <span>Delete</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            <EmbedCareersSection school={school} schoolSlug={schoolSlug} />
            </>
          )}

          {/* ── TAB 2: APPLICATIONS ──────────────────────────────────────────── */}
          {activeTab === "applications" && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    CANDIDATE PIPELINE
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                    Applications ({filteredApplications.length})
                  </h2>
                </div>
                {vacancies.length > 0 && (
                  <select
                    aria-label="Filter applications by vacancy"
                    value={selectedVacancyFilter}
                    onChange={(e) => setSelectedVacancyFilter(e.target.value)}
                    className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-1.5 text-[12px] font-semibold rounded-none"
                  >
                    <option value="all">All Vacancies</option>
                    {vacancies.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {appsLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Loading applications...
                </div>
              ) : filteredApplications.length === 0 ? (
                <div className="border border-[#C3C6D7] dark:border-[#434654] py-10 px-4 text-center">
                  <p className="text-[15px] font-semibold">No applications received yet</p>
                  <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                    Publish a vacancy and share its public link to start receiving applications.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                  {filteredApplications.map((app) => {
                    const vac = vacancies.find((v) => v.id === app.vacancy_id);
                    return (
                      <li key={app.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold truncate">{app.applicant_name}</p>
                          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] truncate">
                            {vac?.title || "Vacancy"} · {app.qualification || "—"} ·{" "}
                            {app.reference_number}
                          </p>
                        </div>
                        <span className="px-2 py-1 bg-[#DBE1FF] text-[#1B2E5F] text-[11px] font-semibold uppercase">
                          {app.stage || "applied"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* ── TAB 3: ONBOARDING ────────────────────────────────────────────── */}
          {activeTab === "onboarding" && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  NEW HIRES
                </span>
                <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
                  Onboarding checklist ({checklistItems.length})
                </h2>
              </div>

              {checklistLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Loading onboarding items...
                </div>
              ) : checklistItems.length === 0 ? (
                <div className="border border-[#C3C6D7] dark:border-[#434654] py-10 px-4 text-center">
                  <p className="text-[15px] font-semibold">No onboarding checklists yet</p>
                  <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                    When candidates are hired from the recruitment pipeline, their onboarding checklist items will appear here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                  {checklistItems.map((item) => (
                    <li key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold truncate">{item.item_name}</p>
                        <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                          {item.due_date ? `Due ${formatDeadline(item.due_date)}` : "No due date"}
                        </p>
                      </div>
                      <span className="px-2 py-1 bg-[#FEF3C7] text-[#78350F] text-[11px] font-semibold uppercase">
                        {item.status || "pending"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <VacancyFormModal
          open={formModalOpen}
          onOpenChange={(o) => {
            setFormModalOpen(o);
            if (!o) setEditingVacancy(null);
          }}
          vacancy={editingVacancy}
          defaultLocation={defaultLocation}
          saving={saveVacancyMutation.isPending}
          onSubmit={(payload) => saveVacancyMutation.mutate(payload)}
        />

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
          title={`Delete "${confirmDelete?.title || "this vacancy"}"?`}
          description="This permanently removes the vacancy posting. Existing applications will remain stored in the database."
          confirmLabel="Delete vacancy"
        />

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}
