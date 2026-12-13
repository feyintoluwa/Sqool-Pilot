import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import ApplicationDetailDrawer from "./ApplicationDetailDrawer";
import HireConfirmationModal from "./HireConfirmationModal";

const PIPELINE_STAGES = [
  { key: "applied", label: "Applied", accent: "border-t-[#0A52D4]" },
  { key: "shortlisted", label: "Shortlisted", accent: "border-t-indigo-600" },
  { key: "interview", label: "Interview", accent: "border-t-amber-600" },
  { key: "offer", label: "Offer", accent: "border-t-teal-600" },
  { key: "hired", label: "Hired", accent: "border-t-emerald-600" },
  { key: "rejected", label: "Rejected", accent: "border-t-slate-500" },
];

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

export default function ApplicationsPipelineTab({
  school,
  vacancies,
  applications,
  appsLoading,
  selectedVacancyFilter,
  setSelectedVacancyFilter,
  currentUser,
}) {
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [qualificationFilter, setQualificationFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState("all");
  const [draggedAppId, setDraggedAppId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);
  const [selectedAppId, setSelectedAppId] = useState(null);
  const [hireCandidate, setHireCandidate] = useState(null);
  const retentionCheckedRef = useRef(false);

  // Automatically enforce the school's rejected-applicant retention policy once per session
  useEffect(() => {
    if (!school?.id || retentionCheckedRef.current) return;
    retentionCheckedRef.current = true;
    base44.functions
      .invoke("enforceRecruitmentRetention", { schoolId: school.id })
      .then((res) => {
        const count = res?.data?.anonymized_count || 0;
        if (count > 0) {
          qc.invalidateQueries({ queryKey: ["hr-applications", school.id] });
        }
      })
      .catch(() => {});
  }, [school?.id]);

  const vacancyById = useMemo(() => {
    const map = {};
    for (const v of vacancies || []) map[v.id] = v;
    return map;
  }, [vacancies]);

  // Dynamic filter options derived from applications & vacancies
  const { subjectOptions, qualificationOptions } = useMemo(() => {
    const subjSet = new Set();
    const qualSet = new Set();
    for (const app of applications || []) {
      const vac = vacancyById[app.vacancy_id];
      if (vac?.subject) subjSet.add(vac.subject.trim());
      if (Array.isArray(app.subjects_can_teach)) {
        for (const s of app.subjects_can_teach) {
          if (s && String(s).trim()) subjSet.add(String(s).trim());
        }
      }
      if (app.qualification && String(app.qualification).trim()) {
        qualSet.add(String(app.qualification).trim());
      }
    }
    return {
      subjectOptions: Array.from(subjSet).sort((a, b) => a.localeCompare(b)),
      qualificationOptions: Array.from(qualSet).sort((a, b) => a.localeCompare(b)),
    };
  }, [applications, vacancyById]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (applications || []).filter((app) => {
      if (selectedVacancyFilter !== "all" && app.vacancy_id !== selectedVacancyFilter) {
        return false;
      }
      const currentStage = app.stage || "applied";
      if (stageFilter !== "all" && currentStage !== stageFilter) {
        return false;
      }
      if (qualificationFilter !== "all") {
        if (String(app.qualification || "").trim() !== qualificationFilter) return false;
      }
      if (subjectFilter !== "all") {
        const vacSubj = String(vacancyById[app.vacancy_id]?.subject || "").trim().toLowerCase();
        const appSubjs = Array.isArray(app.subjects_can_teach)
          ? app.subjects_can_teach.map((s) => String(s || "").trim().toLowerCase())
          : [];
        const target = subjectFilter.toLowerCase();
        if (vacSubj !== target && !appSubjs.includes(target)) return false;
      }
      if (q) {
        const vacTitle = vacancyById[app.vacancy_id]?.title || "";
        const subjs = Array.isArray(app.subjects_can_teach)
          ? app.subjects_can_teach.join(" ")
          : "";
        const hay = `${app.applicant_name || ""} ${app.email || ""} ${app.phone || ""} ${app.reference_number || ""} ${app.qualification || ""} ${subjs} ${vacTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    applications,
    selectedVacancyFilter,
    stageFilter,
    qualificationFilter,
    subjectFilter,
    search,
    vacancyById,
  ]);

  const appsByStage = useMemo(() => {
    const grouped = {};
    for (const s of PIPELINE_STAGES) grouped[s.key] = [];
    for (const app of filteredApps) {
      const key = grouped[app.stage] ? app.stage : "applied";
      grouped[key].push(app);
    }
    return grouped;
  }, [filteredApps]);

  const stageChangeMutation = useMutation({
    mutationFn: async ({ app, nextStage }) => {
      const prevStage = app.stage || "applied";
      if (prevStage === nextStage) return { skipped: true };

      const nowIso = new Date().toISOString();
      const actor = currentUser?.full_name || currentUser?.email || "Admin";

      await base44.entities.Application.update(app.id, { stage: nextStage });
      await base44.entities.ApplicationStageHistory.create({
        application_id: app.id,
        from_stage: prevStage,
        to_stage: nextStage,
        changed_by: actor,
        note: `Moved from ${prevStage} to ${nextStage}`,
        changed_at: nowIso,
      });
      base44.functions
        .invoke("logApplicationAudit", {
          applicationId: app.id,
          action: "stage_changed",
          details: `Changed stage from ${prevStage} to ${nextStage}`,
        })
        .catch(() => {});

      return { appId: app.id, nextStage };
    },
    onSuccess: (res, vars) => {
      if (res?.skipped) return;
      toast.success(`Moved ${vars.app.applicant_name} to ${vars.nextStage}`);
      qc.invalidateQueries({ queryKey: ["hr-applications", school?.id] });
      qc.invalidateQueries({ queryKey: ["hr-application-history", vars.app.id] });
    },
    onError: () => {
      toast.error("Could not update application stage.");
    },
  });

  const handleStageChange = (app, nextStage) => {
    if (!app || !nextStage || (app.stage || "applied") === nextStage) return;
    if (nextStage === "hired" && !app.hired_teacher_id) {
      setHireCandidate(app);
      return;
    }
    stageChangeMutation.mutate({ app, nextStage });
  };

  const handleDropOnColumn = (targetStage, e) => {
    e.preventDefault();
    setDragOverStage(null);
    const id = e.dataTransfer.getData("text/plain") || draggedAppId;
    setDraggedAppId(null);
    if (!id) return;
    const app = (applications || []).find((a) => a.id === id);
    if (app) handleStageChange(app, targetStage);
  };

  const selectedApp = useMemo(
    () => (applications || []).find((a) => a.id === selectedAppId) || null,
    [applications, selectedAppId]
  );

  const hasFilters =
    Boolean(search.trim()) ||
    selectedVacancyFilter !== "all" ||
    subjectFilter !== "all" ||
    qualificationFilter !== "all" ||
    stageFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setSelectedVacancyFilter("all");
    setSubjectFilter("all");
    setQualificationFilter("all");
    setStageFilter("all");
  };

  const visibleColumns =
    stageFilter === "all"
      ? PIPELINE_STAGES
      : PIPELINE_STAGES.filter((s) => s.key === stageFilter);

  return (
    <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            CANDIDATE PIPELINE
          </span>
          <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
            Applications ({filteredApps.length})
          </h2>
          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
            Drag cards between stages or use the stage menu. Click any applicant to review documents, notes, and send emails.
          </p>
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="text-[12px] font-semibold text-[#0A52D4] hover:underline"
          >
            Clear all filters
          </button>
        )}
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] p-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, ref, email, phone..."
          aria-label="Search applications"
          className="h-9 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[12px] rounded-none"
        />

        <select
          aria-label="Filter by vacancy"
          value={selectedVacancyFilter}
          onChange={(e) => setSelectedVacancyFilter(e.target.value)}
          className="h-9 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2.5 text-[12px] font-medium rounded-none"
        >
          <option value="all">All Vacancies</option>
          {(vacancies || []).map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="h-9 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2.5 text-[12px] font-medium rounded-none"
        >
          <option value="all">All Subjects</option>
          {subjectOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by qualification"
          value={qualificationFilter}
          onChange={(e) => setQualificationFilter(e.target.value)}
          className="h-9 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2.5 text-[12px] font-medium rounded-none"
        >
          <option value="all">All Qualifications</option>
          {qualificationOptions.map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by stage"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="h-9 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2.5 text-[12px] font-medium rounded-none"
        >
          <option value="all">All Stages</option>
          {PIPELINE_STAGES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Pipeline Board */}
      {appsLoading ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Loading applications...
        </div>
      ) : (applications || []).length === 0 ? (
        <div className="border border-[#C3C6D7] dark:border-[#434654] py-10 px-4 text-center">
          <p className="text-[15px] font-semibold">No applications received yet</p>
          <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
            Publish a vacancy and share its public link to start receiving applications.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div
            className="grid gap-3 min-w-[960px]"
            style={{
              gridTemplateColumns: `repeat(${visibleColumns.length}, minmax(220px, 1fr))`,
            }}
          >
            {visibleColumns.map((col) => {
              const colApps = appsByStage[col.key] || [];
              const isOver = dragOverStage === col.key;
              return (
                <div
                  key={col.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverStage !== col.key) setDragOverStage(col.key);
                  }}
                  onDragLeave={() => {
                    if (dragOverStage === col.key) setDragOverStage(null);
                  }}
                  onDrop={(e) => handleDropOnColumn(col.key, e)}
                  className={`flex flex-col border border-[#C3C6D7] dark:border-[#434654] border-t-2 ${col.accent} min-h-[340px] transition-colors ${
                    isOver
                      ? "bg-[#DBE1FF]/40 dark:bg-[#0A52D4]/20 border-[#0A52D4]"
                      : "bg-[#F4F7FC] dark:bg-[#11131B]"
                  }`}
                >
                  {/* Column Header */}
                  <div className="flex items-center justify-between gap-2 border-b border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2.5">
                    <span className="text-[12px] font-bold uppercase tracking-wider">
                      {col.label}
                    </span>
                    <span
                      style={FONT_MONO}
                      className="px-1.5 py-0.5 bg-[#F4F7FC] dark:bg-[#11131B] border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold"
                    >
                      {colApps.length}
                    </span>
                  </div>

                  {/* Cards */}
                  <div className="p-2.5 flex flex-col gap-2.5 flex-1">
                    {colApps.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center border border-dashed border-[#C3C6D7] dark:border-[#434654] p-4 text-center text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                        Drop here
                      </div>
                    ) : (
                      colApps.map((app) => {
                        const vac = vacancyById[app.vacancy_id];
                        const isDragging = draggedAppId === app.id;
                        return (
                          <div
                            key={app.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedAppId(app.id);
                              e.dataTransfer.setData("text/plain", app.id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDraggedAppId(null);
                              setDragOverStage(null);
                            }}
                            className={`border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3 flex flex-col gap-2 cursor-grab active:cursor-grabbing hover:border-[#0A52D4] transition-colors ${
                              isDragging ? "opacity-50" : ""
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedAppId(app.id)}
                              className="text-left w-full space-y-1"
                            >
                              <div className="flex items-start justify-between gap-1.5">
                                <p className="text-[13px] font-bold leading-snug text-[#191B23] dark:text-[#E1E2ED] hover:text-[#0A52D4]">
                                  {app.applicant_name}
                                </p>
                              </div>
                              {selectedVacancyFilter === "all" && vac?.title && (
                                <p className="text-[11px] font-semibold text-[#0A52D4] truncate">
                                  {vac.title}
                                </p>
                              )}
                              <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] truncate">
                                {app.qualification || "—"}
                                {app.years_experience !== undefined && app.years_experience !== null
                                  ? ` · ${app.years_experience}y exp`
                                  : ""}
                              </p>
                              <p
                                style={FONT_MONO}
                                className="text-[10px] text-[#434654] dark:text-[#C3C6D7]"
                              >
                                {app.reference_number}
                              </p>
                            </button>

                            {app.interview_details?.date && (
                              <div className="border border-[#0A52D4]/30 bg-[#0A52D4]/[0.06] px-2 py-1 text-[10px] font-semibold text-[#0A52D4] truncate">
                                Interview: {app.interview_details.date}{" "}
                                {app.interview_details.time || ""}
                              </div>
                            )}

                            {/* Quick Stage Menu */}
                            <div className="pt-1.5 border-t border-[#C3C6D7]/60 dark:border-[#434654] flex items-center justify-between gap-2">
                              <select
                                aria-label={`Change stage for ${app.applicant_name}`}
                                value={app.stage || "applied"}
                                onChange={(e) => handleStageChange(app, e.target.value)}
                                className="h-7 flex-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-1.5 text-[11px] font-semibold rounded-none"
                              >
                                {PIPELINE_STAGES.map((s) => (
                                  <option key={s.key} value={s.key}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setSelectedAppId(app.id)}
                                className="shrink-0 text-[11px] font-semibold text-[#0A52D4] hover:underline"
                              >
                                Details
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Detail Slide-Over Panel */}
      <ApplicationDetailDrawer
        application={selectedApp}
        vacancy={selectedApp ? vacancyById[selectedApp.vacancy_id] : null}
        school={school}
        currentUser={currentUser}
        onClose={() => setSelectedAppId(null)}
        onStageChange={handleStageChange}
        onUpdated={() => {
          qc.invalidateQueries({ queryKey: ["hr-applications", school?.id] });
        }}
      />

      {/* Hire Confirmation Dialog */}
      <HireConfirmationModal
        open={Boolean(hireCandidate)}
        onClose={() => setHireCandidate(null)}
        application={hireCandidate}
        vacancy={hireCandidate ? vacancyById[hireCandidate.vacancy_id] : null}
        school={school}
        onHired={() => {
          qc.invalidateQueries({ queryKey: ["hr-applications", school?.id] });
          qc.invalidateQueries({ queryKey: ["hr-onboarding", school?.id] });
          qc.invalidateQueries({ queryKey: ["hr-onboarding-teachers", school?.id] });
          if (hireCandidate?.id) {
            qc.invalidateQueries({ queryKey: ["hr-application-history", hireCandidate.id] });
          }
        }}
      />
    </section>
  );
}
