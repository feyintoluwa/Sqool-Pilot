import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useR2Url } from "@/lib/r2Client";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import PageFeatureLocked from "@/components/subscription/PageFeatureLocked";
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

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const STATUS_META = {
  new: { label: "New", cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]" },
  reviewing: { label: "Reviewing", cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/60 dark:text-amber-300" },
  interview: { label: "Interview", cls: "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300" },
  approved: { label: "Approved", cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/60 dark:text-emerald-300" },
  enrolled: { label: "Enrolled", cls: "bg-[#0A52D4] text-white" },
  rejected: { label: "Rejected", cls: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6]" },
};

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

function R2DocLink({ fileKey, label }) {
  const url = useR2Url(fileKey);
  if (!fileKey) return null;
  if (!url) return <span className="text-xs text-muted-foreground">Loading {label}…</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 py-1.5 text-[12px] font-semibold text-[#0A52D4] dark:text-[#93B4FF] hover:border-[#0A52D4]"
    >
      <Icon name="attach_file" style={{ fontSize: "14px" }} />
      <span>{label}</span>
      <Icon name="open_in_new" style={{ fontSize: "12px" }} />
    </a>
  );
}

function ApplicantAvatar({ photoKey, name }) {
  const url = useR2Url(photoKey);
  const initials = String(name || "ST")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <div className="w-10 h-10 bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] flex items-center justify-center shrink-0 overflow-hidden font-semibold text-[13px]">
      {url ? <img src={url} alt={name} className="w-full h-full object-cover" /> : initials || "ST"}
    </div>
  );
}

export default function AdminAdmissions() {
  useStatusBarTint("#0A52D4");
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse, loading: subLoading, userRole } = useSubscription(school?.id);
  const schoolId = school?.id;
  const qc = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    admissions_open: true,
    admissions_fee: "0",
    admissions_intro: "",
  });

  const [selectedApp, setSelectedApp] = useState(null);
  const [reviewStatus, setReviewStatus] = useState("reviewing");
  const [reviewNotes, setReviewNotes] = useState("");
  const [savingReview, setSavingReview] = useState(false);

  const [enrollTarget, setEnrollTarget] = useState(null);
  const [enrollClassId, setEnrollClassId] = useState("");
  const [enrollAdmNo, setEnrollAdmNo] = useState("");
  const [enrolling, setEnrolling] = useState(false);
  const [limitModal, setLimitModal] = useState(null);

  useEffect(() => {
    if (!school) return;
    setSettingsForm({
      admissions_open: school.admissions_open !== false,
      admissions_fee: String(school.admissions_fee || 0),
      admissions_intro: school.admissions_intro || "",
    });
  }, [school?.id, school?.admissions_open, school?.admissions_fee, school?.admissions_intro]);

  const { data: applications = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["student-admissions", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const res = await base44.functions.invoke("studentAdmissions", {
        action: "list_admin",
        school_id: schoolId,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      return payload?.applications || [];
    },
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    enabled: !!schoolId,
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }).then(toArray),
  });

  const saveSettingsMutation = useMutation({
    mutationFn: async () => {
      await base44.entities.School.update(schoolId, {
        admissions_open: settingsForm.admissions_open,
        admissions_fee: Math.max(0, Number(settingsForm.admissions_fee || 0)),
        admissions_intro: settingsForm.admissions_intro.trim(),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["school"] });
      setShowSettings(false);
      toast.success("Admissions settings saved");
    },
    onError: (e) => toast.error(e?.message || "Could not save settings."),
  });

  const publicSlug =
    school?.slug ||
    school?.username ||
    String(school?.name || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") ||
    schoolId ||
    "";
  const publicUrl = `${typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.com"}/apply/${publicSlug}`;

  const counts = useMemo(() => {
    return {
      total: applications.length,
      newCount: applications.filter((a) => a.status === "new").length,
      inPipeline: applications.filter((a) => ["reviewing", "interview", "approved"].includes(a.status)).length,
      enrolled: applications.filter((a) => a.status === "enrolled").length,
    };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(a.full_name || "").toLowerCase().includes(q) ||
        String(a.application_number || "").toLowerCase().includes(q) ||
        String(a.parent_name || "").toLowerCase().includes(q) ||
        String(a.parent_phone || "").toLowerCase().includes(q) ||
        String(a.applying_class_name || "").toLowerCase().includes(q)
      );
    });
  }, [applications, statusFilter, search]);

  const openReview = (app) => {
    setSelectedApp(app);
    setReviewStatus(app.status === "new" ? "reviewing" : app.status);
    setReviewNotes(app.admin_notes || "");
  };

  const handleSaveReview = async () => {
    if (!selectedApp) return;
    setSavingReview(true);
    try {
      const res = await base44.functions.invoke("studentAdmissions", {
        action: "update_status",
        school_id: schoolId,
        application_id: selectedApp.id,
        status: reviewStatus,
        admin_notes: reviewNotes.trim(),
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success("Application status updated");
      setSelectedApp(null);
      qc.invalidateQueries({ queryKey: ["student-admissions", schoolId] });
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Could not update status.");
    } finally {
      setSavingReview(false);
    }
  };

  const openEnroll = (app) => {
    setEnrollTarget(app);
    setEnrollClassId(app.applying_class_id || classes[0]?.id || "");
    setEnrollAdmNo("");
  };

  const handleEnroll = async () => {
    if (!enrollTarget) return;
    setEnrolling(true);
    try {
      const res = await base44.functions.invoke("studentAdmissions", {
        action: "enroll_student",
        school_id: schoolId,
        application_id: enrollTarget.id,
        class_id: enrollClassId,
        admission_number: enrollAdmNo.trim() || undefined,
      });
      const payload = res?.data ?? res;
      if (payload?.code === "limit_reached") {
        setEnrollTarget(null);
        setLimitModal(payload.error || "Student limit reached for your current plan.");
        return;
      }
      if (payload?.error) throw new Error(payload.error);

      toast.success(
        `${enrollTarget.full_name} enrolled! Admission No: ${payload.admission_number}`
      );
      setEnrollTarget(null);
      qc.invalidateQueries({ queryKey: ["student-admissions", schoolId] });
      qc.invalidateQueries({ queryKey: ["students"] });
    } catch (e) {
      const errData = e?.response?.data;
      if (errData?.code === "limit_reached") {
        setEnrollTarget(null);
        setLimitModal(errData.error || "Student limit reached for your current plan.");
      } else {
        toast.error(errData?.error || e?.message || "Could not enroll student.");
      }
    } finally {
      setEnrolling(false);
    }
  };

  if (schoolLoading || subLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading admissions" />;
  }

  if (!canUse("publicAdmissions")) {
    return (
      <PageFeatureLocked
        featureKey="publicAdmissions"
        subscription={subscription}
        userRole={userRole}
        title="Public Online Admissions & 1-Click Enroll"
        description="Publish your school's branded online admission form (/apply/your-school), collect parent applications & documents, and enroll approved students into classes with 1 click."
      />
    );
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] pb-24 lg:pb-12 antialiased"
    >
      {/* Royal Blue Header Band */}
      <header className="bg-[#0A52D4] text-white border-b border-[#0844B3] pt-3 lg:pt-6 pb-5 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.12em] text-white/80">
              Online Enrollment
            </p>
            <h1 style={FONT_HEADLINE} className="mt-1 text-[24px] sm:text-[28px] font-bold leading-tight">
              Student Admissions
            </h1>
            <p className="mt-1 text-[13px] text-white/85">
              Share your public online application form and enroll approved applicants in one click.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 px-3 border border-white/40 bg-white/10 hover:bg-white/20 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
            >
              <Icon name="refresh" className={isFetching ? "animate-spin" : ""} style={{ fontSize: "16px" }} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="h-9 px-3.5 bg-white text-[#0A52D4] hover:bg-[#EEF3FF] text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
            >
              <Icon name="tune" style={{ fontSize: "16px" }} />
              <span>Form Settings</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {/* Shareable Public Link Strip */}
        <section className="border border-[#0A52D4]/35 bg-white dark:bg-[#1D1F27] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={LABEL_CLS}>PUBLIC ADMISSIONS FORM LINK</span>
                <span
                  style={FONT_MONO}
                  className={`px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                    school?.admissions_open !== false
                      ? "bg-[#DCFCE7] text-[#14532D]"
                      : "bg-[#FFDAD6] text-[#93000A]"
                  }`}
                >
                  {school?.admissions_open !== false ? "Accepting Applications" : "Closed"}
                </span>
              </div>
              <p style={FONT_MONO} className="text-[12.5px] text-[#0A52D4] dark:text-[#93B4FF] mt-1 truncate">
                {publicUrl}
              </p>
            </div>
            <div className="flex items-center flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(publicUrl);
                  toast.success("Admissions link copied");
                }}
                className="h-9 px-3 bg-[#0A52D4] hover:bg-[#0844B3] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
              >
                <Icon name="content_copy" style={{ fontSize: "15px" }} />
                <span>Copy Link</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Apply online for admission to ${school?.name || "our school"}: ${publicUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 border border-[#15803D] bg-[#ECFDF5] text-[#14532D] hover:bg-[#DCFCE7] text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
              >
                <Icon name="share" style={{ fontSize: "15px" }} />
                <span>WhatsApp</span>
              </a>
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold inline-flex items-center gap-1 rounded-none hover:border-[#0A52D4]"
              >
                <span>Open</span>
                <Icon name="open_in_new" style={{ fontSize: "14px" }} />
              </a>
            </div>
          </div>

          {showSettings && (
            <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center justify-between border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5">
                <div>
                  <p className="text-[13px] font-semibold">Accept Online Applications</p>
                  <p className="text-[11.5px] text-[#434654] dark:text-[#C3C6D7]">
                    Turn off when admissions close for the term
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.admissions_open}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, admissions_open: e.target.checked }))
                  }
                  className="w-5 h-5 accent-[#0A52D4]"
                />
              </div>
              <div>
                <label className={LABEL_CLS}>APPLICATION FORM FEE (₦, 0 = FREE)</label>
                <input
                  type="number"
                  min="0"
                  value={settingsForm.admissions_fee}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, admissions_fee: e.target.value }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>WELCOME MESSAGE (OPTIONAL)</label>
                <input
                  type="text"
                  placeholder="e.g. Admissions are now open for Nursery, Primary, and JSS1–SS2."
                  value={settingsForm.admissions_intro}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, admissions_intro: e.target.value }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[12.5px] font-semibold rounded-none"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saveSettingsMutation.isPending}
                  onClick={() => saveSettingsMutation.mutate()}
                  className="px-4 py-2 bg-[#0A52D4] text-white text-[12.5px] font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-60"
                >
                  {saveSettingsMutation.isPending ? "Saving…" : "Save Settings"}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            { label: "Total Applications", value: counts.total, cls: "text-[#191B23] dark:text-white" },
            { label: "New / Unreviewed", value: counts.newCount, cls: "text-[#0A52D4] dark:text-[#93B4FF]" },
            { label: "In Review / Approved", value: counts.inPipeline, cls: "text-amber-700 dark:text-amber-300" },
            { label: "Enrolled", value: counts.enrolled, cls: "text-[#15803D] dark:text-emerald-400" },
          ].map((k) => (
            <div key={k.label} className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3.5">
              <p className={LABEL_CLS}>{k.label}</p>
              <p style={FONT_MONO} className={`mt-1 text-[22px] font-bold ${k.cls}`}>
                {k.value}
              </p>
            </div>
          ))}
        </div>

        {/* Filter & List */}
        <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
          <div className="p-3.5 border-b border-[#C3C6D7] dark:border-[#434654] flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, ADM-XXXX, class, or parent…"
              className={INPUT_CLS}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`${INPUT_CLS} sm:w-48`}
            >
              <option value="all">All statuses</option>
              <option value="new">New</option>
              <option value="reviewing">Reviewing</option>
              <option value="interview">Interview</option>
              <option value="approved">Approved</option>
              <option value="enrolled">Enrolled</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {isLoading ? (
            <div className="p-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
              Loading applications…
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Icon name="how_to_reg" className="h-8 w-8 text-[#0A52D4] mx-auto" />
              <p style={FONT_HEADLINE} className="text-[16px] font-bold">
                No admission applications yet
              </p>
              <p className="text-[12.5px] text-[#434654] dark:text-[#C3C6D7] max-w-sm mx-auto">
                Copy and share your public admissions link above on WhatsApp, Instagram, or your school website.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {filtered.map((app) => {
                const st = STATUS_META[app.status] || STATUS_META.new;
                return (
                  <div key={app.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <ApplicantAvatar photoKey={app.student_photo_url} name={app.full_name} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span style={FONT_MONO} className="text-[11px] font-semibold text-[#0A52D4] dark:text-[#93B4FF]">
                            {app.application_number || "ADM"}
                          </span>
                          <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase ${st.cls}`}>
                            {st.label}
                          </span>
                          {app.applying_class_name && (
                            <span style={FONT_MONO} className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] text-[10.5px]">
                              {app.applying_class_name}
                            </span>
                          )}
                        </div>
                        <p style={FONT_HEADLINE} className="text-[15px] font-bold mt-0.5 truncate">
                          {app.full_name}
                        </p>
                        <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] truncate">
                          Guardian: {app.parent_name} · {app.parent_phone}
                          {app.created_date ? ` · ${format(new Date(app.created_date), "dd MMM yyyy")}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openReview(app)}
                        className="h-9 px-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] hover:border-[#0A52D4] text-[12px] font-semibold rounded-none"
                      >
                        Review
                      </button>
                      {app.status === "enrolled" && app.enrolled_student_id ? (
                        <Link
                          to={`/admin/students/${app.enrolled_student_id}`}
                          className="h-9 px-3 bg-[#ECFDF5] border border-[#15803D] text-[#14532D] text-[12px] font-semibold inline-flex items-center gap-1 rounded-none"
                        >
                          <Icon name="person" style={{ fontSize: "15px" }} />
                          <span>View Student</span>
                        </Link>
                      ) : app.status !== "rejected" ? (
                        <button
                          type="button"
                          onClick={() => openEnroll(app)}
                          className="h-9 px-3 bg-[#0A52D4] hover:bg-[#0844B3] text-white text-[12px] font-semibold inline-flex items-center gap-1 rounded-none"
                        >
                          <Icon name="person_add" style={{ fontSize: "15px" }} />
                          <span>1-Click Enroll</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Review Application Dialog */}
      <Dialog open={!!selectedApp} onOpenChange={(o) => !o && setSelectedApp(null)}>
        <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-[18px]">
              {selectedApp?.full_name} · {selectedApp?.application_number}
            </DialogTitle>
          </DialogHeader>
          {selectedApp && (
            <div className="space-y-4 py-1 text-[13px]">
              <div className="grid grid-cols-2 gap-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                <div>
                  <span className={LABEL_CLS}>APPLYING CLASS</span>
                  <p className="font-semibold">{selectedApp.applying_class_name || "—"}</p>
                </div>
                <div>
                  <span className={LABEL_CLS}>GENDER / DOB</span>
                  <p className="capitalize">
                    {selectedApp.gender || "—"} {selectedApp.date_of_birth ? `· ${selectedApp.date_of_birth}` : ""}
                  </p>
                </div>
                <div>
                  <span className={LABEL_CLS}>GUARDIAN</span>
                  <p className="font-semibold">{selectedApp.parent_name}</p>
                  <p className="text-xs text-[#434654] dark:text-[#C3C6D7]">{selectedApp.parent_phone}</p>
                </div>
                <div>
                  <span className={LABEL_CLS}>EMAIL / PREV SCHOOL</span>
                  <p className="truncate">{selectedApp.parent_email || "—"}</p>
                  <p className="text-xs text-[#434654] dark:text-[#C3C6D7] truncate">{selectedApp.previous_school || "—"}</p>
                </div>
              </div>

              {(selectedApp.student_photo_url || selectedApp.birth_certificate_url || selectedApp.payment_proof_url) && (
                <div className="flex flex-wrap gap-2">
                  <R2DocLink fileKey={selectedApp.student_photo_url} label="Passport Photo" />
                  <R2DocLink fileKey={selectedApp.birth_certificate_url} label="Birth Cert / Result" />
                  <R2DocLink fileKey={selectedApp.payment_proof_url} label="Payment Proof" />
                </div>
              )}

              {selectedApp.status !== "enrolled" && (
                <>
                  <div>
                    <label className={LABEL_CLS}>STAGE / STATUS</label>
                    <select
                      value={reviewStatus}
                      onChange={(e) => setReviewStatus(e.target.value)}
                      className={INPUT_CLS}
                    >
                      <option value="new">New</option>
                      <option value="reviewing">Reviewing</option>
                      <option value="interview">Invite for Interview</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <div>
                    <label className={LABEL_CLS}>ADMISSIONS NOTE (OPTIONAL)</label>
                    <textarea
                      rows={3}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Interview date, screening notes, or feedback…"
                      className={INPUT_CLS}
                    />
                  </div>
                </>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setSelectedApp(null)}
              className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[13px] font-semibold rounded-none"
            >
              Close
            </button>
            {selectedApp && selectedApp.status !== "enrolled" && (
              <button
                type="button"
                disabled={savingReview}
                onClick={handleSaveReview}
                className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-60"
              >
                {savingReview ? "Saving…" : "Save Status"}
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 1-Click Enroll Confirmation Dialog */}
      <Dialog open={!!enrollTarget} onOpenChange={(o) => !o && !enrolling && setEnrollTarget(null)}>
        <DialogContent className="max-w-md rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-[18px]">
              Enroll {enrollTarget?.full_name}
            </DialogTitle>
          </DialogHeader>
          {enrollTarget && (
            <div className="space-y-3 py-1">
              <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                This will create an active student record in your Student Directory and email the welcome admission number to the parent.
              </p>
              <div>
                <label className={LABEL_CLS}>ASSIGN CLASS</label>
                <select
                  value={enrollClassId}
                  onChange={(e) => setEnrollClassId(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="">Unassigned</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>ADMISSION NUMBER (LEAVE BLANK TO AUTO-GENERATE)</label>
                <input
                  type="text"
                  value={enrollAdmNo}
                  onChange={(e) => setEnrollAdmNo(e.target.value)}
                  placeholder="Auto-suggested next number"
                  className={INPUT_CLS}
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setEnrollTarget(null)}
              className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[13px] font-semibold rounded-none"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={enrolling}
              onClick={handleEnroll}
              className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-60"
            >
              {enrolling ? "Enrolling…" : "Confirm & Enroll"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LimitReachedModal
        open={Boolean(limitModal)}
        onClose={() => setLimitModal(null)}
        message={limitModal || ""}
        userRole={userRole}
      />
    </div>
  );
}
