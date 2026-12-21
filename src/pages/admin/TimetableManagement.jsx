import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuth } from "@/lib/AuthContext";
import { archiveAndDelete } from "@/lib/recycleBin";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import AppLoader from "@/components/shared/AppLoader";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import SetupWizardTab from "@/components/hr/timetable/SetupWizardTab";
import TimetableEditorTab from "@/components/hr/timetable/TimetableEditorTab";
import SubstitutionsTab from "@/components/hr/timetable/SubstitutionsTab";
import {
  buildDefaultTimetableConfig,
  evaluateTimetableQuality,
  solveTimetableOptions,
} from "@/lib/timetableSolver";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };

function getSchoolInitials(name = "SP") {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function TimetableManagement() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();
  const { school, schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const { subscription, canUse } = useSubscription(school?.id);
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const canAutoTimetable = canUse("autoTimetable");
  const canSubstitutions = canUse("timetableSubstitutions");
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);

  const [activeTab, setActiveTab] = useState("wizard"); // "wizard" | "editor" | "substitutions"
  const [termName, setTermName] = useState("First Term");
  const [draftConfig, setDraftConfig] = useState(null);
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(null);
  const [candidateOptions, setCandidateOptions] = useState(null); // 3 generated options modal

  const { data: classes = [] } = useQuery({
    queryKey: ["tt-classes", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () => base44.entities.Class.filter({ school_id: school.id }),
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["tt-subjects", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () => base44.entities.Subject.filter({ school_id: school.id }),
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["tt-teachers", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () =>
      base44.entities.Teacher.filter({ school_id: school.id }).then((r) =>
        (Array.isArray(r) ? r : r?.items || []).filter((t) => !t.is_archived)
      ),
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["tt-years", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () => base44.entities.AcademicYear.filter({ school_id: school.id }),
  });

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );

  useEffect(() => {
    if (currentYear?.terms?.length) {
      const activeTerm = currentYear.terms.find((t) => t.is_active);
      if (activeTerm?.name) setTermName(activeTerm.name);
    }
  }, [currentYear?.id]);

  const { data: savedConfigs = [], isLoading: configLoading } = useQuery({
    queryKey: ["tt-configs", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () => base44.entities.TimetableConfig.filter({ school_id: school.id }),
  });

  const { data: versions = [], isLoading: versionsLoading } = useQuery({
    queryKey: ["tt-versions", school?.id],
    enabled: Boolean(school?.id),
    queryFn: async () => {
      const list = await base44.entities.TimetableVersion.filter({ school_id: school.id });
      return (list || []).sort((a, b) =>
        String(b.created_at || b.created_date || "").localeCompare(
          String(a.created_at || a.created_date || "")
        )
      );
    },
  });

  const matchingSavedConfig = useMemo(() => {
    return (
      savedConfigs.find((c) => c.term_name === termName) ||
      savedConfigs[0] ||
      null
    );
  }, [savedConfigs, termName]);

  useEffect(() => {
    if (!school?.id) return;
    if (matchingSavedConfig) {
      setDraftConfig(matchingSavedConfig);
    } else if (!draftConfig && !configLoading) {
      setDraftConfig(buildDefaultTimetableConfig(classes, subjects));
    }
  }, [school?.id, matchingSavedConfig?.id, configLoading, classes.length, subjects.length]);

  const termVersions = useMemo(
    () => versions.filter((v) => !v.term_name || v.term_name === termName),
    [versions, termName]
  );

  const activeVersion = useMemo(() => {
    if (selectedVersionId) {
      const found = termVersions.find((v) => v.id === selectedVersionId);
      if (found) return found;
    }
    return (
      termVersions.find((v) => v.status === "published") ||
      termVersions[0] ||
      null
    );
  }, [termVersions, selectedVersionId]);

  const saveConfigMutation = useMutation({
    mutationFn: async (cfg) => {
      const payload = {
        ...cfg,
        school_id: school.id,
        academic_year_id: currentYear?.id || "",
        term_name: termName,
      };
      if (matchingSavedConfig?.id) {
        return base44.entities.TimetableConfig.update(matchingSavedConfig.id, payload);
      }
      return base44.entities.TimetableConfig.create(payload);
    },
    onSuccess: () => {
      toast.success("Timetable setup configuration saved");
      qc.invalidateQueries({ queryKey: ["tt-configs", school?.id] });
    },
    onError: () => toast.error("Could not save timetable configuration."),
  });

  const handleGenerateOptions = async () => {
    if (!canAutoTimetable) {
      setUpgradeFeature("autoTimetable");
      return;
    }
    if (!draftConfig || !school?.id) return;
    setGenerating(true);
    setGenProgress({ percent: 10, message: "Validating constraints..." });
    try {
      // Save setup config automatically first
      await saveConfigMutation.mutateAsync(draftConfig).catch(() => {});

      const result = await solveTimetableOptions({
        config: draftConfig,
        classes,
        teachers,
        optionCount: 3,
        onProgress: (p) => setGenProgress(p),
      });

      if (!result.ok && result.options.length === 0) {
        toast.error(result.blockers?.[0] || "Feasibility check failed.");
        return;
      }

      if (result.blockers?.length > 0) {
        toast.warning(`Partial schedule generated: ${result.blockers[0]}`);
      }
      setCandidateOptions(result.options);
    } catch (err) {
      toast.error(err?.message || "Solver encountered an error.");
    } finally {
      setGenerating(false);
      setGenProgress(null);
    }
  };

  const handleSavePickedOptions = async (optionsToSave) => {
    if (!school?.id || !optionsToSave?.length) return;
    try {
      let firstCreatedId = "";
      for (const opt of optionsToSave) {
        const created = await base44.entities.TimetableVersion.create({
          school_id: school.id,
          academic_year_id: currentYear?.id || "",
          term_name: termName,
          name: `${currentYear?.name ? `${currentYear.name} ` : ""}${termName} — ${opt.label}`,
          status: "draft",
          quality_score: opt.quality_score,
          quality_report: opt.quality_report,
          slot_grid: opt.slot_grid,
          lessons: opt.lessons,
          substitutions: [],
          created_at: new Date().toISOString(),
        });
        if (!firstCreatedId && created?.id) firstCreatedId = created.id;
      }
      setCandidateOptions(null);
      await qc.invalidateQueries({ queryKey: ["tt-versions", school?.id] });
      if (firstCreatedId) setSelectedVersionId(firstCreatedId);
      setActiveTab("editor");
      toast.success(
        optionsToSave.length === 1
          ? "Timetable version saved! You can now tweak, pin, or publish it."
          : `Saved all ${optionsToSave.length} options for side-by-side editing.`
      );
    } catch {
      toast.error("Could not save generated timetable version.");
    }
  };

  const handleUpdateLessons = async (nextLessons) => {
    if (!activeVersion || !draftConfig) return;
    const evalRes = evaluateTimetableQuality(nextLessons, draftConfig, activeVersion.slot_grid);
    try {
      await base44.entities.TimetableVersion.update(activeVersion.id, {
        lessons: nextLessons,
        quality_score: evalRes.quality_score,
        quality_report: evalRes.report,
      });
      qc.invalidateQueries({ queryKey: ["tt-versions", school?.id] });
    } catch {
      toast.error("Could not save lesson changes.");
    }
  };

  const handleResolveWithLocks = async ({ minimalDisruption = false } = {}) => {
    if (!activeVersion || !draftConfig) return;
    setGenerating(true);
    try {
      const currentLessons = Array.isArray(activeVersion.lessons) ? activeVersion.lessons : [];
      const locked = currentLessons.filter((l) => l.locked);

      const res = await solveTimetableOptions({
        config: draftConfig,
        classes,
        teachers,
        lockedLessons: locked,
        baselineLessons: minimalDisruption ? currentLessons : [],
        optionCount: 1,
      });

      const best = res.options?.[0];
      if (!best) {
        toast.error(res.blockers?.[0] || "Could not re-solve with current constraints.");
        return;
      }

      await base44.entities.TimetableVersion.update(activeVersion.id, {
        lessons: best.lessons,
        quality_score: best.quality_score,
        quality_report: best.quality_report,
        slot_grid: best.slot_grid,
      });
      qc.invalidateQueries({ queryKey: ["tt-versions", school?.id] });
      toast.success(
        minimalDisruption
          ? "Mid-term re-solve complete with minimal schedule disruption"
          : `Re-solved around ${locked.length} pinned lesson(s)`
      );
    } catch {
      toast.error("Re-solve failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handlePublishVersion = async (ver) => {
    if (!ver || !school?.id) return;
    try {
      // Unpublish any other published version in the same term first
      const others = termVersions.filter((v) => v.id !== ver.id && v.status === "published");
      await Promise.all(
        others.map((o) =>
          base44.entities.TimetableVersion.update(o.id, { status: "archived" })
        )
      );
      await base44.entities.TimetableVersion.update(ver.id, { status: "published" });
      qc.invalidateQueries({ queryKey: ["tt-versions", school?.id] });
      toast.success(`Published "${ver.name}" — now visible in Teacher & Parent portals`);
    } catch {
      toast.error("Could not publish timetable.");
    }
  };

  const [confirmDeleteVersion, setConfirmDeleteVersion] = useState(null);
  const [deletingVersion, setDeletingVersion] = useState(false);

  const handleDeleteVersion = async (ver) => {
    if (!ver) return;
    setDeletingVersion(true);
    try {
      if (ver.school_id || school?.id) {
        await archiveAndDelete("TimetableVersion", { ...ver, school_id: ver.school_id || school.id }, user);
      } else {
        await base44.entities.TimetableVersion.delete(ver.id);
      }
      if (selectedVersionId === ver.id) setSelectedVersionId("");
      qc.invalidateQueries({ queryKey: ["tt-versions", school?.id] });
      qc.invalidateQueries({ queryKey: ["recycle-bin"] });
      setConfirmDeleteVersion(null);
      toast.success("Timetable version moved to Recycle Bin");
    } catch {
      toast.error("Could not delete version.");
    } finally {
      setDeletingVersion(false);
    }
  };

  const handleUpdateSubstitutions = async (nextSubs) => {
    if (!activeVersion) return;
    try {
      await base44.entities.TimetableVersion.update(activeVersion.id, {
        substitutions: nextSubs,
      });
      qc.invalidateQueries({ queryKey: ["tt-versions", school?.id] });
    } catch {
      toast.error("Could not save substitution.");
    }
  };

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["tt-configs", school?.id] }),
      qc.invalidateQueries({ queryKey: ["tt-versions", school?.id] }),
      qc.invalidateQueries({ queryKey: ["tt-classes", school?.id] }),
      qc.invalidateQueries({ queryKey: ["tt-subjects", school?.id] }),
      qc.invalidateQueries({ queryKey: ["tt-teachers", school?.id] }),
    ]);

  if (schoolLoading || !draftConfig) return <AppLoader />;

  const schoolInitials = getSchoolInitials(school?.name);
  const publishedCount = termVersions.filter((v) => v.status === "published").length;

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Royal Blue Administrative Header */}
        <header
          className="print:hidden bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <span className="text-[14px] font-semibold">{schoolInitials}</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-white/80">
                  SCHOOL HR
                </span>
                <span className="text-[14px] text-white truncate">
                  {school?.name || "School"}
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
                    className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4]"
                  >
                    <Icon name="search" style={{ fontSize: "20px" }} />
                  </button>
                )}
              />
              <button
                type="button"
                onClick={() => outletCtx.toggleSidebar?.()}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4]"
              >
                <Icon name="menu" style={{ fontSize: "20px" }} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[12px] text-white/90">
                {classes.length} classes · {teachers.length} staff · {termVersions.length} saved{" "}
                {termVersions.length === 1 ? "version" : "versions"}
                {publishedCount > 0 ? " · 1 published" : ""}
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] lg:text-[34px] lg:leading-[40px] font-bold text-white"
              >
                Timetable Management
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Select term"
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                className="h-9 border border-white/40 bg-[#003CA4] text-white px-3 text-[12px] font-semibold rounded-none"
              >
                <option value="First Term">First Term</option>
                <option value="Second Term">Second Term</option>
                <option value="Third Term">Third Term</option>
              </select>

              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Notifications"
                className="relative inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4]"
              >
                <Icon name="notifications" style={{ fontSize: "20px" }} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-amber-300" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Top Workflow Tabs */}
        <div className="print:hidden bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 flex items-center gap-1 overflow-x-auto">
          {[
            { key: "wizard", label: "1. Setup Wizard & Solver" },
            { key: "editor", label: `2. Timetable Grid & Lock (${termVersions.length})` },
            { key: "substitutions", label: "3. Teacher Substitutions" },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-4 py-3 text-[13px] font-bold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === t.key
                  ? "border-[#0A52D4] text-[#0A52D4]"
                  : "border-transparent text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 lg:px-6 py-4 space-y-4">
          {activeTab === "wizard" && (
            <SetupWizardTab
              config={draftConfig}
              onChangeConfig={setDraftConfig}
              onSaveConfig={() => saveConfigMutation.mutate(draftConfig)}
              savingConfig={saveConfigMutation.isPending}
              classes={classes}
              subjects={subjects}
              teachers={teachers}
              onGenerateOptions={handleGenerateOptions}
              generating={generating}
              genProgress={genProgress}
            />
          )}

          {activeTab === "editor" && (
            <TimetableEditorTab
              school={school}
              config={draftConfig}
              versions={termVersions}
              activeVersion={activeVersion}
              onSelectVersion={setSelectedVersionId}
              onUpdateLessons={handleUpdateLessons}
              onPublishVersion={handlePublishVersion}
              onDeleteVersion={(ver) => setConfirmDeleteVersion(ver)}
              onResolveWithLocks={handleResolveWithLocks}
              resolving={generating}
              classes={classes}
              teachers={teachers}
            />
          )}

          {activeTab === "substitutions" && (
            canSubstitutions ? (
              <SubstitutionsTab
                activeVersion={activeVersion}
                config={draftConfig}
                teachers={teachers}
                onUpdateSubstitutions={handleUpdateSubstitutions}
              />
            ) : (
              <section className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-8 text-center space-y-3 rounded-none">
                <Icon name="lock" className="text-[#0A52D4] dark:text-[#B4C5FF]" style={{ fontSize: "28px" }} />
                <h2 className="text-lg font-bold">Substitutions &amp; Multi-Version Timetables are a Max Feature</h2>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Manage teacher substitutions and keep multiple timetable draft versions on the Max plan.
                </p>
                <button
                  type="button"
                  onClick={() => setUpgradeFeature("timetableSubstitutions")}
                  className="inline-flex items-center gap-1.5 px-4 h-10 bg-[#0A52D4] text-white text-xs font-bold uppercase tracking-[0.4px] rounded-none hover:bg-[#003CA4]"
                >
                  Upgrade to Max
                </button>
              </section>
            )
          )}
        </div>

        {/* 3-Option Comparison Picker Modal */}
        {candidateOptions && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto border border-[#C3C6D7] bg-white dark:bg-[#1D1F27] rounded-none shadow-2xl">
              <div className="bg-[#0A52D4] text-white px-5 py-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.6px] text-white/80">
                    SOLVER COMPLETE
                  </p>
                  <h2 style={FONT_HEADLINE} className="text-[18px] font-bold">
                    Compare 3 Generated Timetable Options
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCandidateOptions(null)}
                  className="h-8 w-8 border border-white/40 flex items-center justify-center"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {candidateOptions.map((opt) => (
                    <div
                      key={opt.option_key}
                      className="border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-[14px] font-bold">{opt.label}</h3>
                          <span className="text-[18px] font-bold text-[#0A52D4]">
                            {opt.quality_score}%
                          </span>
                        </div>
                        <dl className="space-y-1 text-[12px] border-t border-[#C3C6D7] pt-2">
                          <div className="flex justify-between">
                            <dt className="text-[#434654]">Lessons placed:</dt>
                            <dd className="font-semibold">{opt.quality_report.total_lessons}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-[#434654]">Hard conflicts:</dt>
                            <dd className="font-semibold text-[#15803D]">
                              {opt.quality_report.hard_conflicts}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-[#434654]">Morning heavy core:</dt>
                            <dd className="font-semibold">
                              {opt.quality_report.morning_heavy_pct}%
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-[#434654]">Teacher idle gaps:</dt>
                            <dd className="font-semibold">{opt.quality_report.teacher_gaps}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-[#434654]">Preferences met:</dt>
                            <dd className="font-semibold">
                              {opt.quality_report.preference_satisfaction_pct}%
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSavePickedOptions([opt])}
                        className="w-full py-2 bg-[#0A52D4] text-white text-[12px] font-semibold uppercase tracking-wider hover:bg-[#0842B0] rounded-none"
                      >
                        Pick &amp; Edit This Option
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-[#C3C6D7] pt-4">
                  <button
                    type="button"
                    onClick={() => setCandidateOptions(null)}
                    className="px-4 py-2 border border-[#C3C6D7] text-[12px] font-semibold rounded-none"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSavePickedOptions(candidateOptions)}
                    className="px-4 py-2 border border-[#0A52D4] text-[#0A52D4] text-[12px] font-semibold uppercase hover:bg-[#0A52D4] hover:text-white rounded-none"
                  >
                    Save All 3 Options as Drafts
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <NotificationPanel
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          notifications={notifications}
          onMarkAsRead={markAsRead}
          onMarkAllAsRead={markAllAsRead}
        />
      </div>
      <UpgradeModal
        open={Boolean(upgradeFeature)}
        onClose={() => setUpgradeFeature(null)}
        featureKey={upgradeFeature || "autoTimetable"}
        currentPlan={subscription?.current_plan}
      />
      <ConfirmDeleteDialog
        open={!!confirmDeleteVersion}
        onOpenChange={(o) => { if (!o && !deletingVersion) setConfirmDeleteVersion(null); }}
        onConfirm={() => handleDeleteVersion(confirmDeleteVersion)}
        loading={deletingVersion}
        title="Delete timetable version?"
        description={`"${confirmDeleteVersion?.name || "This timetable"}" will be moved to the Recycle Bin where it can be restored within 30 days.`}
        confirmLabel="Move to Recycle Bin"
      />
    </PullToRefresh>
  );
}
