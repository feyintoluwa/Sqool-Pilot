import { useState, useEffect, useRef, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { uploadSchoolFileToR2, useR2Url } from "@/lib/r2Client";
import Icon from "@/components/ui/icon";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { useNotifications } from "@/hooks/useNotifications";
import PageSkeleton from "@/components/shared/PageSkeleton";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { DEFAULT_GRADING_KEY } from "@/lib/reportCardPdf";
import {
  removeSignatureBackground,
  removeLogoBackground,
} from "@/lib/removeImageBackground";

const CHECKERBOARD_STYLE = {
  backgroundImage:
    "linear-gradient(45deg, #E5E7EB 25%, transparent 25%), linear-gradient(-45deg, #E5E7EB 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E5E7EB 75%), linear-gradient(-45deg, transparent 75%, #E5E7EB 75%)",
  backgroundSize: "12px 12px",
  backgroundPosition: "0 0, 0 6px, 6px -6px, -6px 0px",
  backgroundColor: "#FFFFFF",
};

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function getSchoolInitials(name) {
  const words = (name || "School")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function ReportCardSettings() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const canCustomizeReportCard = canUse("reportCardCustomization");
  const [showCustomizeUpgrade, setShowCustomizeUpgrade] = useState(false);
  const { totalUnread } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  const [notifOpen, setNotifOpen] = useState(false);

  // Logo upload state
  const logoInputRef = useRef(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [rawLogoFile, setRawLogoFile] = useState(null);
  const [pendingLogoFile, setPendingLogoFile] = useState(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState("");
  const [removeLogoBg, setRemoveLogoBg] = useState(true);
  const [logoBgSensitivity, setLogoBgSensitivity] = useState(40);
  const [processingLogo, setProcessingLogo] = useState(false);
  const [savingLogo, setSavingLogo] = useState(false);
  const [logoError, setLogoError] = useState("");

  // Signature upload state (Principal / Secondary)
  const signatureInputRef = useRef(null);
  const [signatureUrl, setSignatureUrl] = useState("");
  const [rawSignatureFile, setRawSignatureFile] = useState(null);
  const [pendingSignatureFile, setPendingSignatureFile] = useState(null);
  const [pendingSignaturePreview, setPendingSignaturePreview] = useState("");
  const [removeSigBg, setRemoveSigBg] = useState(true);
  const [sigBgSensitivity, setSigBgSensitivity] = useState(50);
  const [processingSig, setProcessingSig] = useState(false);
  const [savingSignature, setSavingSignature] = useState(false);
  const [signatureError, setSignatureError] = useState("");

  // Primary Head Teacher signature upload state (multi-level schools)
  const primarySigInputRef = useRef(null);
  const [primarySigUrl, setPrimarySigUrl] = useState("");
  const [rawPrimarySigFile, setRawPrimarySigFile] = useState(null);
  const [pendingPrimarySigFile, setPendingPrimarySigFile] = useState(null);
  const [pendingPrimarySigPreview, setPendingPrimarySigPreview] = useState("");
  const [removePrimarySigBg, setRemovePrimarySigBg] = useState(true);
  const [primarySigBgSensitivity, setPrimarySigBgSensitivity] = useState(50);
  const [processingPrimarySig, setProcessingPrimarySig] = useState(false);
  const [savingPrimarySig, setSavingPrimarySig] = useState(false);
  const [primarySigError, setPrimarySigError] = useState("");

  // School report card details state
  const [form, setForm] = useState({
    report_school_name: "",
    address: "",
    report_phone: "",
    report_email: "",
    report_session_override: "",
    times_school_opened: "",
    next_term_resumption_date: "",
    primary_next_term_resumption_date: "",
    secondary_next_term_resumption_date: "",
    primary_signatory_title: "",
    secondary_signatory_title: "",
    report_issue_date: "",
    auto_rate_attendance_skills: true,
    require_fee_clearance_for_reports: false,
    fee_clearance_min_pct: 100,
    fee_clearance_message: "",
  });
  const [savingDetails, setSavingDetails] = useState(false);

  // Grading config state
  const [weights, setWeights] = useState({ ca1_weight: 20, ca2_weight: 20, exam_weight: 60 });
  const [rankingPolicy, setRankingPolicy] = useState("department_average");
  const [gradeScale, setGradeScale] = useState(DEFAULT_GRADING_KEY);
  const [savingGrading, setSavingGrading] = useState(false);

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

  const { data: gradingConfigs = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () =>
      school
        ? base44.entities.GradingConfig.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  useEffect(() => {
    if (school) {
      setLogoUrl(school.logo_url || "");
      setSignatureUrl(school.principal_signature_url || "");
      setPrimarySigUrl(school.primary_signature_url || "");
      setForm({
        report_school_name: school.report_school_name || school.name || "",
        address: school.address || "",
        report_phone: school.report_phone || school.admin_phone || "",
        report_email: school.report_email || school.admin_email || "",
        report_session_override: school.report_session_override || "",
        times_school_opened:
          typeof school.times_school_opened === "number" && school.times_school_opened > 0
            ? String(school.times_school_opened)
            : "",
        next_term_resumption_date: school.next_term_resumption_date || "",
        primary_next_term_resumption_date: school.primary_next_term_resumption_date || "",
        secondary_next_term_resumption_date: school.secondary_next_term_resumption_date || "",
        primary_signatory_title: school.primary_signatory_title || "",
        secondary_signatory_title: school.secondary_signatory_title || "",
        report_issue_date: school.report_issue_date || "",
        auto_rate_attendance_skills: school.auto_rate_attendance_skills !== false,
        require_fee_clearance_for_reports: Boolean(school.require_fee_clearance_for_reports),
        fee_clearance_min_pct: Number(school.fee_clearance_min_pct ?? 100),
        fee_clearance_message: school.fee_clearance_message || "",
      });
    }
  }, [school]);

  useEffect(() => {
    const cfg = gradingConfigs[0];
    if (cfg) {
      setWeights({
        ca1_weight: cfg.ca1_weight ?? 20,
        ca2_weight: cfg.ca2_weight ?? 20,
        exam_weight: cfg.exam_weight ?? 60,
      });
      setRankingPolicy(cfg.ranking_policy || "department_average");
      if (Array.isArray(cfg.grade_scale) && cfg.grade_scale.length > 0) {
        setGradeScale(cfg.grade_scale);
      }
    }
  }, [gradingConfigs]);

  const currentAcademicYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );

  // ── Logo handlers ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!rawLogoFile) {
      setPendingLogoFile(null);
      setPendingLogoPreview("");
      return;
    }
    let cancelled = false;
    let previewUrl = "";

    const run = async () => {
      setProcessingLogo(true);
      setLogoError("");
      try {
        const finalFile = removeLogoBg
          ? await removeLogoBackground(rawLogoFile, { sensitivity: logoBgSensitivity })
          : rawLogoFile;
        if (cancelled) return;
        if (finalFile.size > 1.5 * 1024 * 1024) {
          setLogoError("Processed logo is still over 1.5MB. Please choose a smaller image.");
          setPendingLogoFile(null);
          setPendingLogoPreview("");
          return;
        }
        previewUrl = URL.createObjectURL(finalFile);
        setPendingLogoFile(finalFile);
        setPendingLogoPreview(previewUrl);
      } catch {
        if (!cancelled) {
          setLogoError("Could not process logo image. Try another PNG or JPEG.");
        }
      } finally {
        if (!cancelled) setProcessingLogo(false);
      }
    };
    run();

    return () => {
      cancelled = true;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [rawLogoFile, removeLogoBg, logoBgSensitivity]);

  const handleLogoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setLogoError("");

    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setLogoError("Invalid file type. Only PNG or JPEG images are accepted.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError(
        `File is too large (${(file.size / 1024 / 1024).toFixed(2)}MB). Logo must be under 5MB.`
      );
      return;
    }
    setRemoveLogoBg(file.type === "image/jpeg");
    setLogoBgSensitivity(40);
    setRawLogoFile(file);
  };

  const handleSaveLogo = async () => {
    if (!pendingLogoFile || !school?.id) return;
    setSavingLogo(true);
    try {
      const { file_url } = await uploadSchoolFileToR2({
        file: pendingLogoFile,
        schoolId: school.id,
        category: "branding",
      });
      await base44.entities.School.update(school.id, { logo_url: file_url });
      setLogoUrl(file_url);
      setRawLogoFile(null);
      setPendingLogoFile(null);
      setPendingLogoPreview("");
      qc.invalidateQueries({ queryKey: ["school"] });
      toast.success("School logo saved");
    } catch (err) {
      toast.error(err?.message || "Could not upload logo. Please try again.");
    } finally {
      setSavingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!school?.id) return;
    try {
      await base44.entities.School.update(school.id, { logo_url: "" });
      setLogoUrl("");
      qc.invalidateQueries({ queryKey: ["school"] });
      toast.success("School logo removed");
    } catch {
      toast.error("Could not remove logo.");
    }
  };

  // ── Signature handlers ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!rawSignatureFile) {
      setPendingSignatureFile(null);
      setPendingSignaturePreview("");
      return;
    }
    let cancelled = false;
    let previewUrl = "";

    const run = async () => {
      setProcessingSig(true);
      setSignatureError("");
      try {
        const finalFile = removeSigBg
          ? await removeSignatureBackground(rawSignatureFile, { sensitivity: sigBgSensitivity })
          : rawSignatureFile;
        if (cancelled) return;
        if (finalFile.size > 1.5 * 1024 * 1024) {
          setSignatureError(
            "Processed signature is still over 1.5MB. Please choose a smaller image."
          );
          setPendingSignatureFile(null);
          setPendingSignaturePreview("");
          return;
        }
        previewUrl = URL.createObjectURL(finalFile);
        setPendingSignatureFile(finalFile);
        setPendingSignaturePreview(previewUrl);
      } catch {
        if (!cancelled) {
          setSignatureError("Could not process signature image. Try another PNG or JPEG.");
        }
      } finally {
        if (!cancelled) setProcessingSig(false);
      }
    };
    run();

    return () => {
      cancelled = true;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [rawSignatureFile, removeSigBg, sigBgSensitivity]);

  const handleSignatureSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setSignatureError("");

    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setSignatureError("Invalid file type. Only PNG or JPEG images are accepted.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSignatureError(
        `File is too large (${(file.size / 1024 / 1024).toFixed(2)}MB). Signature must be under 5MB.`
      );
      return;
    }
    setRemoveSigBg(true);
    setSigBgSensitivity(50);
    setRawSignatureFile(file);
  };

  const handleSaveSignature = async () => {
    if (!pendingSignatureFile || !school?.id) return;
    setSavingSignature(true);
    try {
      const { file_url } = await uploadSchoolFileToR2({
        file: pendingSignatureFile,
        schoolId: school.id,
        category: "branding",
      });
      await base44.entities.School.update(school.id, { principal_signature_url: file_url });
      setSignatureUrl(file_url);
      setRawSignatureFile(null);
      setPendingSignatureFile(null);
      setPendingSignaturePreview("");
      qc.invalidateQueries({ queryKey: ["school"] });
      toast.success("Principal's signature saved");
    } catch (err) {
      toast.error(err?.message || "Could not upload signature. Please try again.");
    } finally {
      setSavingSignature(false);
    }
  };

  const handleRemoveSignature = async () => {
    if (!school?.id) return;
    try {
      await base44.entities.School.update(school.id, { principal_signature_url: "" });
      setSignatureUrl("");
      qc.invalidateQueries({ queryKey: ["school"] });
      qc.invalidateQueries({ queryKey: ["school-context"] });
      toast.success("Principal's signature removed");
    } catch {
      toast.error("Could not remove signature.");
    }
  };

  // ── Primary Head Teacher signature handlers (multi-level schools) ─────────
  useEffect(() => {
    if (!rawPrimarySigFile) {
      setPendingPrimarySigFile(null);
      setPendingPrimarySigPreview("");
      return;
    }
    let cancelled = false;
    let previewUrl = "";

    const run = async () => {
      setProcessingPrimarySig(true);
      setPrimarySigError("");
      try {
        const finalFile = removePrimarySigBg
          ? await removeSignatureBackground(rawPrimarySigFile, {
              sensitivity: primarySigBgSensitivity,
            })
          : rawPrimarySigFile;
        if (cancelled) return;
        if (finalFile.size > 1.5 * 1024 * 1024) {
          setPrimarySigError(
            "Processed signature is still over 1.5MB. Please choose a smaller image."
          );
          setPendingPrimarySigFile(null);
          setPendingPrimarySigPreview("");
          return;
        }
        previewUrl = URL.createObjectURL(finalFile);
        setPendingPrimarySigFile(finalFile);
        setPendingPrimarySigPreview(previewUrl);
      } catch {
        if (!cancelled) {
          setPrimarySigError("Could not process signature image. Try another PNG or JPEG.");
        }
      } finally {
        if (!cancelled) setProcessingPrimarySig(false);
      }
    };
    run();

    return () => {
      cancelled = true;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [rawPrimarySigFile, removePrimarySigBg, primarySigBgSensitivity]);

  const handlePrimarySigSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setPrimarySigError("");
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setPrimarySigError("Invalid file type. Only PNG or JPEG images are accepted.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPrimarySigError(
        `File is too large (${(file.size / 1024 / 1024).toFixed(2)}MB). Signature must be under 5MB.`
      );
      return;
    }
    setRemovePrimarySigBg(true);
    setPrimarySigBgSensitivity(50);
    setRawPrimarySigFile(file);
  };

  const handleSavePrimarySig = async () => {
    if (!pendingPrimarySigFile || !school?.id) return;
    setSavingPrimarySig(true);
    try {
      const { file_url } = await uploadSchoolFileToR2({
        file: pendingPrimarySigFile,
        schoolId: school.id,
        category: "branding",
      });
      await base44.entities.School.update(school.id, { primary_signature_url: file_url });
      setPrimarySigUrl(file_url);
      setRawPrimarySigFile(null);
      setPendingPrimarySigFile(null);
      setPendingPrimarySigPreview("");
      qc.invalidateQueries({ queryKey: ["school"] });
      qc.invalidateQueries({ queryKey: ["school-context"] });
      toast.success("Head Teacher's signature saved");
    } catch (err) {
      toast.error(err?.message || "Could not upload signature. Please try again.");
    } finally {
      setSavingPrimarySig(false);
    }
  };

  const handleRemovePrimarySig = async () => {
    if (!school?.id) return;
    try {
      await base44.entities.School.update(school.id, { primary_signature_url: "" });
      setPrimarySigUrl("");
      qc.invalidateQueries({ queryKey: ["school"] });
      qc.invalidateQueries({ queryKey: ["school-context"] });
      toast.success("Head Teacher's signature removed");
    } catch {
      toast.error("Could not remove signature.");
    }
  };

  // ── Save letterhead & term report details ──────────────────────────────────
  const handleSaveDetails = async () => {
    if (!canCustomizeReportCard) {
      setShowCustomizeUpgrade(true);
      return;
    }
    if (!school?.id) return;
    setSavingDetails(true);
    try {
      const openedNum = form.times_school_opened.trim()
        ? Math.max(0, parseInt(form.times_school_opened.trim(), 10) || 0)
        : 0;

      await base44.entities.School.update(school.id, {
        report_school_name: form.report_school_name.trim(),
        // Only rewrite the address when it was actually readable for this admin,
        // so a restricted read can never blank the school's saved address.
        ...(school.address !== undefined ? { address: form.address.trim() } : {}),
        report_phone: form.report_phone.trim(),
        report_email: form.report_email.trim(),
        report_session_override: form.report_session_override.trim(),
        times_school_opened: openedNum,
        next_term_resumption_date: form.next_term_resumption_date.trim(),
        primary_next_term_resumption_date: form.primary_next_term_resumption_date.trim(),
        secondary_next_term_resumption_date: form.secondary_next_term_resumption_date.trim(),
        primary_signatory_title: form.primary_signatory_title.trim(),
        secondary_signatory_title: form.secondary_signatory_title.trim(),
        report_issue_date: form.report_issue_date.trim(),
        auto_rate_attendance_skills: Boolean(form.auto_rate_attendance_skills),
        require_fee_clearance_for_reports: Boolean(form.require_fee_clearance_for_reports),
        fee_clearance_min_pct: Math.min(100, Math.max(1, Number(form.fee_clearance_min_pct || 100))),
        fee_clearance_message: String(form.fee_clearance_message || "").trim(),
      });
      qc.invalidateQueries({ queryKey: ["school"] });
      qc.invalidateQueries({ queryKey: ["school-context"] });
      toast.success("Report card details saved");
    } catch (err) {
      toast.error(err?.message || "Could not save report card details.");
    } finally {
      setSavingDetails(false);
    }
  };

  // ── Save assessment weights & grading key ──────────────────────────────────
  const handleSaveGradingKey = async () => {
    if (!canCustomizeReportCard) {
      setShowCustomizeUpgrade(true);
      return;
    }
    if (!school?.id) return;
    const totalWeight =
      (Number(weights.ca1_weight) || 0) +
      (Number(weights.ca2_weight) || 0) +
      (Number(weights.exam_weight) || 0);
    if (totalWeight !== 100) {
      toast.error(`Test 1, Test 2, and Exam weights must add up to 100 (currently ${totalWeight}).`);
      return;
    }

    const cleanedScale = gradeScale
      .map((row) => ({
        grade: String(row.grade || "").trim(),
        min: Number(row.min) || 0,
        max: Number(row.max) || 0,
        remark: String(row.remark || "").trim(),
      }))
      .filter((r) => r.grade);

    if (cleanedScale.length === 0) {
      toast.error("Add at least one grading band.");
      return;
    }

    setSavingGrading(true);
    try {
      const payload = {
        ca1_weight: Number(weights.ca1_weight) || 20,
        ca2_weight: Number(weights.ca2_weight) || 20,
        exam_weight: Number(weights.exam_weight) || 60,
        ranking_policy: rankingPolicy || "department_average",
        grade_scale: cleanedScale,
      };
      if (gradingConfigs[0]?.id) {
        await base44.entities.GradingConfig.update(gradingConfigs[0].id, payload);
      } else {
        await base44.entities.GradingConfig.create({ ...payload, school_id: school.id });
      }
      qc.invalidateQueries({ queryKey: ["grading-config"] });
      toast.success("Grading key & test weights saved");
    } catch (err) {
      toast.error(err?.message || "Could not save grading key.");
    } finally {
      setSavingGrading(false);
    }
  };

  const updateScaleRow = (idx, field, val) => {
    setGradeScale((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const removeScaleRow = (idx) => {
    setGradeScale((prev) => prev.filter((_, i) => i !== idx));
  };

  const addScaleRow = () => {
    setGradeScale((prev) => [...prev, { grade: "", min: 0, max: 0, remark: "" }]);
  };

  // Hooks must run on every render, before any early return.
  const resolvedLogoUrl = useR2Url(logoUrl);
  const resolvedSigUrl = useR2Url(signatureUrl);
  const resolvedPrimarySigUrl = useR2Url(primarySigUrl);

  if (schoolLoading)
    return <PageSkeleton variant="band" rows={4} label="Loading report card settings" />;

  const isMultiLevel = school?.school_type === "nursery_primary_secondary";
  const schoolName = school?.name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const previewName = form.report_school_name.trim() || schoolName;
  const previewLogo = pendingLogoPreview || resolvedLogoUrl;
  const previewSig = pendingSignaturePreview || resolvedSigUrl;
  const previewPrimarySig = pendingPrimarySigPreview || resolvedPrimarySigUrl;
  const previewContact = [
    form.report_phone.trim() ? `Tel: ${form.report_phone.trim()}` : null,
    form.report_email.trim() ? `Email: ${form.report_email.trim()}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  const previewSession =
    form.report_session_override.trim() || currentAcademicYear?.name || "20____ / 20____";

  const sharpInputClass =
    "w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] dark:placeholder:text-[#8D90A0] px-3 py-2 text-[14px] leading-[20px] rounded-none focus:outline-none focus:border-[#0A52D4]";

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
              Template letterhead, signature &amp; grading key
            </span>
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
            >
              Report card settings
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
        {/* Mandatory Warning Strip */}
        <section className="bg-[#FEF3C7] border-b lg:border border-[#D97706] px-4 lg:px-6 py-3.5 flex items-start gap-3">
          <div className="w-7 h-7 bg-[#D97706] text-white flex items-center justify-center rounded-none shrink-0 mt-0.5">
            <Icon name="warning" style={{ fontSize: "18px" }} />
          </div>
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#78350F]">
              IMPORTANT NOTICE
            </span>
            <p className="text-[14px] leading-[20px] font-semibold text-[#78350F]">
              Information provided would appear exactly this way in the students report card.
            </p>
          </div>
        </section>

        {/* Live Report Card Letterhead Preview */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
          <div className="flex items-end justify-between gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                LIVE TEMPLATE PREVIEW
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Report card header
              </h2>
            </div>
            <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
              A4 Print Layout
            </span>
          </div>

          <div className="border border-[#C3C6D7] bg-white text-[#191B23] p-3 sm:p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-16 h-16 border border-[#949FB7] bg-white flex items-center justify-center shrink-0">
                {previewLogo ? (
                  <img
                    src={previewLogo}
                    alt="Logo preview"
                    className="w-14 h-14 object-contain"
                  />
                ) : (
                  <span className="text-[10px] font-semibold text-[#737686]">LOGO</span>
                )}
              </div>
              <div className="flex-1 text-center sm:pr-10 min-w-0">
                <p className="text-[16px] sm:text-[20px] font-extrabold uppercase text-[#1E52E8] leading-tight break-words">
                  {previewName}
                </p>
                <p className="text-[12px] text-[#1F2937] mt-0.5 break-words">
                  {form.address.trim() || "[School Address]"}
                </p>
                <p className="text-[11px] text-[#4B5563] mt-0.5 break-words">
                  {previewContact || "Tel: [Phone Number(s)]  |  Email: [School Email]"}
                </p>
              </div>
            </div>

            <div className="bg-[#1E52E8] text-white text-center text-[11px] font-bold uppercase tracking-wider py-1.5 px-2">
              STUDENT TERMLY REPORT CARD
            </div>
            <div className="bg-[#E1E8FD] border border-t-0 border-[#949FB7] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#191B23]">
              <span>
                <strong>Term:</strong> [✓] First &nbsp; [ ] Second &nbsp; [ ] Third
              </span>
              <span>
                <strong>Session:</strong> {previewSession}
              </span>
            </div>
          </div>
        </section>

        {/* Row: School Logo + Principal's Signature (moved from Settings) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-4">
          {/* School Logo */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                BRANDING ASSET 01
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                School logo
              </h2>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Displayed in the top-left LOGO box on every student report card (PNG or JPEG, max 5MB). Outer solid backgrounds can be removed automatically.
              </span>
            </div>

            <div className="flex items-center gap-4 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
              <div
                className="w-20 h-20 border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center shrink-0"
                style={previewLogo ? CHECKERBOARD_STYLE : { backgroundColor: "#FFFFFF" }}
              >
                {processingLogo ? (
                  <span className="text-[10px] font-semibold text-[#0A52D4] text-center px-1">
                    Cleaning…
                  </span>
                ) : previewLogo ? (
                  <img src={previewLogo} alt="School logo" className="w-18 h-18 max-h-[72px] max-w-[72px] object-contain" />
                ) : (
                  <span className="text-[11px] font-semibold text-[#737686]">NO LOGO</span>
                )}
              </div>

              <div className="flex flex-col gap-2 min-w-0 flex-1">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={handleLogoSelect}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[13px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    <Icon name="upload_file" style={{ fontSize: "17px" }} />
                    <span>{pendingLogoFile ? "Change file" : logoUrl ? "Replace logo" : "Select logo"}</span>
                  </button>

                  {logoUrl && !pendingLogoFile && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#BA1A1A] dark:text-[#FFB4AB] text-[13px] font-semibold rounded-none hover:bg-[#FFDAD6]/40 transition-colors duration-100"
                    >
                      <Icon name="delete" style={{ fontSize: "17px" }} />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                {rawLogoFile && (
                  <div className="flex flex-col gap-2 pt-1.5 border-t border-[#C3C6D7] dark:border-[#434654]">
                    <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={removeLogoBg}
                        onChange={(e) => setRemoveLogoBg(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#0A52D4]"
                      />
                      <span>Remove outer background</span>
                    </label>

                    {removeLogoBg && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                          Strength
                        </span>
                        <input
                          type="range"
                          min="10"
                          max="90"
                          step="5"
                          value={logoBgSensitivity}
                          onChange={(e) => setLogoBgSensitivity(Number(e.target.value))}
                          aria-label="Logo background removal strength"
                          className="flex-1 h-1.5 accent-[#0A52D4] cursor-pointer"
                        />
                        <span
                          style={FONT_MONO}
                          className="text-[11px] text-[#434654] dark:text-[#C3C6D7] w-7 text-right tabular-nums"
                        >
                          {logoBgSensitivity}%
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={handleSaveLogo}
                        disabled={savingLogo || processingLogo || !pendingLogoFile}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                      >
                        <Icon name="save" style={{ fontSize: "16px" }} />
                        <span>{savingLogo ? "Uploading…" : "Save logo"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRawLogoFile(null);
                          setPendingLogoFile(null);
                          setPendingLogoPreview("");
                          setLogoError("");
                        }}
                        className="px-2.5 py-1.5 border border-[#C3C6D7] bg-white text-[#434654] text-[12px] font-semibold rounded-none"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {logoError && (
                  <p className="text-[12px] font-semibold text-[#BA1A1A] dark:text-[#FFB4AB]">
                    {logoError}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Principal's Signature */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                BRANDING ASSET 02
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Principal&#39;s signature
              </h2>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Printed inside the PRINCIPAL&#39;S SIGNATURE box at the bottom of the report card (PNG or JPEG, max 5MB). Paper backgrounds are removed automatically.
              </span>
            </div>

            <div className="flex items-center gap-4 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
              <div
                className="w-32 h-20 border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center shrink-0 px-2"
                style={previewSig ? CHECKERBOARD_STYLE : { backgroundColor: "#FFFFFF" }}
              >
                {processingSig ? (
                  <span className="text-[10px] font-semibold text-[#0A52D4] text-center">
                    Removing background…
                  </span>
                ) : previewSig ? (
                  <img
                    src={previewSig}
                    alt="Principal signature"
                    className="max-h-[68px] max-w-[116px] object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-semibold text-[#737686] text-center">
                    NO SIGNATURE
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2 min-w-0 flex-1">
                <input
                  ref={signatureInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={handleSignatureSelect}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => signatureInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[13px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    <Icon name="upload_file" style={{ fontSize: "17px" }} />
                    <span>
                      {pendingSignatureFile
                        ? "Change file"
                        : signatureUrl
                          ? "Replace signature"
                          : "Select signature"}
                    </span>
                  </button>

                  {signatureUrl && !pendingSignatureFile && (
                    <button
                      type="button"
                      onClick={handleRemoveSignature}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#BA1A1A] dark:text-[#FFB4AB] text-[13px] font-semibold rounded-none hover:bg-[#FFDAD6]/40 transition-colors duration-100"
                    >
                      <Icon name="delete" style={{ fontSize: "17px" }} />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                {rawSignatureFile && (
                  <div className="flex flex-col gap-2 pt-1.5 border-t border-[#C3C6D7] dark:border-[#434654]">
                    <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={removeSigBg}
                        onChange={(e) => setRemoveSigBg(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#0A52D4]"
                      />
                      <span>Auto-remove paper background</span>
                    </label>

                    {removeSigBg && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                          Sensitivity
                        </span>
                        <input
                          type="range"
                          min="10"
                          max="90"
                          step="5"
                          value={sigBgSensitivity}
                          onChange={(e) => setSigBgSensitivity(Number(e.target.value))}
                          aria-label="Signature background removal sensitivity"
                          className="flex-1 h-1.5 accent-[#0A52D4] cursor-pointer"
                        />
                        <span
                          style={FONT_MONO}
                          className="text-[11px] text-[#434654] dark:text-[#C3C6D7] w-7 text-right tabular-nums"
                        >
                          {sigBgSensitivity}%
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={handleSaveSignature}
                        disabled={savingSignature || processingSig || !pendingSignatureFile}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                      >
                        <Icon name="save" style={{ fontSize: "16px" }} />
                        <span>{savingSignature ? "Uploading…" : "Save signature"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRawSignatureFile(null);
                          setPendingSignatureFile(null);
                          setPendingSignaturePreview("");
                          setSignatureError("");
                        }}
                        className="px-2.5 py-1.5 border border-[#C3C6D7] bg-white text-[#434654] text-[12px] font-semibold rounded-none"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {signatureError && (
                  <p className="text-[12px] font-semibold text-[#BA1A1A] dark:text-[#FFB4AB]">
                    {signatureError}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Primary Head Teacher's Signature (Multi-level schools only) */}
        {isMultiLevel && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                PRIMARY CAMPUS SIGNATORY (MULTI-LEVEL)
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Head Teacher&#39;s signature (Primary report cards)
              </h2>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Printed on Primary / Nursery report cards while the Principal&#39;s signature above is printed on Secondary report cards. If left blank, Primary report cards fall back to the Principal&#39;s signature.
              </span>
            </div>

            <div className="flex items-center gap-4 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
              <div
                className="w-32 h-20 border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center shrink-0 px-2"
                style={previewPrimarySig ? CHECKERBOARD_STYLE : { backgroundColor: "#FFFFFF" }}
              >
                {processingPrimarySig ? (
                  <span className="text-[10px] font-semibold text-[#0A52D4] text-center">
                    Removing background…
                  </span>
                ) : previewPrimarySig ? (
                  <img
                    src={previewPrimarySig}
                    alt="Head Teacher signature"
                    className="max-h-[68px] max-w-[116px] object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-semibold text-[#737686] text-center">
                    USES PRINCIPAL&#39;S
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2 min-w-0 flex-1">
                <input
                  ref={primarySigInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={handlePrimarySigSelect}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => primarySigInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#0A52D4] dark:text-[#B4C5FF] text-[13px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    <Icon name="upload_file" style={{ fontSize: "17px" }} />
                    <span>
                      {pendingPrimarySigFile
                        ? "Change file"
                        : primarySigUrl
                          ? "Replace signature"
                          : "Upload Head Teacher signature"}
                    </span>
                  </button>

                  {primarySigUrl && !pendingPrimarySigFile && (
                    <button
                      type="button"
                      onClick={handleRemovePrimarySig}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#BA1A1A] dark:text-[#FFB4AB] text-[13px] font-semibold rounded-none hover:bg-[#FFDAD6]/40 transition-colors duration-100"
                    >
                      <Icon name="delete" style={{ fontSize: "17px" }} />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                {rawPrimarySigFile && (
                  <div className="flex flex-col gap-2 pt-1.5 border-t border-[#C3C6D7] dark:border-[#434654]">
                    <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={removePrimarySigBg}
                        onChange={(e) => setRemovePrimarySigBg(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#0A52D4]"
                      />
                      <span>Auto-remove paper background</span>
                    </label>

                    {removePrimarySigBg && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                          Sensitivity
                        </span>
                        <input
                          type="range"
                          min="10"
                          max="90"
                          step="5"
                          value={primarySigBgSensitivity}
                          onChange={(e) => setPrimarySigBgSensitivity(Number(e.target.value))}
                          aria-label="Primary signature background removal sensitivity"
                          className="flex-1 h-1.5 accent-[#0A52D4] cursor-pointer"
                        />
                        <span
                          style={FONT_MONO}
                          className="text-[11px] text-[#434654] dark:text-[#C3C6D7] w-7 text-right tabular-nums"
                        >
                          {primarySigBgSensitivity}%
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={handleSavePrimarySig}
                        disabled={savingPrimarySig || processingPrimarySig || !pendingPrimarySigFile}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                      >
                        <Icon name="save" style={{ fontSize: "16px" }} />
                        <span>{savingPrimarySig ? "Uploading…" : "Save signature"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRawPrimarySigFile(null);
                          setPendingPrimarySigFile(null);
                          setPendingPrimarySigPreview("");
                          setPrimarySigError("");
                        }}
                        className="px-2.5 py-1.5 border border-[#C3C6D7] bg-white text-[#434654] text-[12px] font-semibold rounded-none"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {primarySigError && (
                  <p className="text-[12px] font-semibold text-[#BA1A1A] dark:text-[#FFB4AB]">
                    {primarySigError}
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* School Letterhead, Contact & Term Details */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              LETTERHEAD &amp; TERM FIELDS
            </span>
            <h2
              style={FONT_HEADLINE}
              className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
            >
              School information &amp; dates
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                School Name (Header Title)
              </label>
              <input
                type="text"
                value={form.report_school_name}
                onChange={(e) => setForm({ ...form, report_school_name: e.target.value })}
                placeholder={schoolName}
                maxLength={200}
                className={sharpInputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                School Address
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="e.g. 12 Unity Road, Ikeja, Lagos"
                maxLength={300}
                className={sharpInputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                Telephone Number(s)
              </label>
              <input
                type="text"
                value={form.report_phone}
                onChange={(e) => setForm({ ...form, report_phone: e.target.value })}
                placeholder="e.g. +234 801 234 5678, +234 809 876 5432"
                maxLength={160}
                className={sharpInputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                School Email
              </label>
              <input
                type="email"
                value={form.report_email}
                onChange={(e) => setForm({ ...form, report_email: e.target.value })}
                placeholder="e.g. info@yourschool.edu.ng"
                maxLength={160}
                className={sharpInputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                Academic Session (Optional Override)
              </label>
              <input
                type="text"
                value={form.report_session_override}
                onChange={(e) => setForm({ ...form, report_session_override: e.target.value })}
                placeholder={currentAcademicYear?.name || "e.g. 2025 / 2026"}
                maxLength={60}
                className={sharpInputClass}
              />
              <span className="text-[11px] text-[#737686] dark:text-[#8D90A0]">
                Leave blank to automatically use your active Academic Year ({currentAcademicYear?.name || "not set"}).
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                Times School Opened (Current Term)
              </label>
              <input
                type="number"
                min="0"
                value={form.times_school_opened}
                onChange={(e) => setForm({ ...form, times_school_opened: e.target.value })}
                placeholder="Auto-calculated from attendance register if blank"
                className={sharpInputClass}
              />
              <span className="text-[11px] text-[#737686] dark:text-[#8D90A0]">
                Prints in the &ldquo;Times School Opened&rdquo; box on the report card.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                Next Term Resumption Date {isMultiLevel ? "(Default)" : ""}
              </label>
              <input
                type="text"
                value={form.next_term_resumption_date}
                onChange={(e) => setForm({ ...form, next_term_resumption_date: e.target.value })}
                placeholder="e.g. Monday, 12th January, 2027"
                maxLength={120}
                className={sharpInputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                Report Card Date (Beside Signatory)
              </label>
              <input
                type="text"
                value={form.report_issue_date}
                onChange={(e) => setForm({ ...form, report_issue_date: e.target.value })}
                placeholder="Uses report generation date if left blank"
                maxLength={80}
                className={sharpInputClass}
              />
            </div>

            {isMultiLevel && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                    Primary Resumption Date (Optional Override)
                  </label>
                  <input
                    type="text"
                    value={form.primary_next_term_resumption_date}
                    onChange={(e) =>
                      setForm({ ...form, primary_next_term_resumption_date: e.target.value })
                    }
                    placeholder="Leave blank to use default resumption date"
                    maxLength={120}
                    className={sharpInputClass}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                    Secondary Resumption Date (Optional Override)
                  </label>
                  <input
                    type="text"
                    value={form.secondary_next_term_resumption_date}
                    onChange={(e) =>
                      setForm({ ...form, secondary_next_term_resumption_date: e.target.value })
                    }
                    placeholder="Leave blank to use default resumption date"
                    maxLength={120}
                    className={sharpInputClass}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                    Primary Signatory Title
                  </label>
                  <input
                    type="text"
                    value={form.primary_signatory_title}
                    onChange={(e) =>
                      setForm({ ...form, primary_signatory_title: e.target.value })
                    }
                    placeholder="Head Teacher"
                    maxLength={80}
                    className={sharpInputClass}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                    Secondary Signatory Title
                  </label>
                  <input
                    type="text"
                    value={form.secondary_signatory_title}
                    onChange={(e) =>
                      setForm({ ...form, secondary_signatory_title: e.target.value })
                    }
                    placeholder="Principal"
                    maxLength={80}
                    className={sharpInputClass}
                  />
                </div>
              </>
            )}
          </div>

          <label className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-3 flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.auto_rate_attendance_skills}
              onChange={(e) =>
                setForm({ ...form, auto_rate_attendance_skills: e.target.checked })
              }
              className="w-4 h-4 rounded-none border-[#737686] text-[#0A52D4] focus:ring-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                Auto-fill Attendance &amp; Punctuality ratings in Behaviour and Skills
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Derives A–E ratings for Punctuality and Attendance from the student&#39;s term attendance records.
              </span>
            </div>
          </label>

          {/* Smart Fee Clearance Gate for Report Cards */}
          <div className="border border-[#0A52D4]/35 bg-[#EEF3FF]/60 dark:bg-[#0A52D4]/10 p-3.5 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.require_fee_clearance_for_reports)}
                onChange={(e) => {
                  if (e.target.checked && !canUse("smartFeeClearanceGate")) {
                    setUpgradeFeature("smartFeeClearanceGate");
                    return;
                  }
                  setForm({ ...form, require_fee_clearance_for_reports: e.target.checked });
                }}
                className="w-4 h-4 mt-0.5 rounded-none border-[#737686] text-[#0A52D4] focus:ring-0"
              />
              <div className="flex flex-col min-w-0">
                <span className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  Require fee clearance before parents can view/download report cards
                </span>
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Admins and teachers can always view report cards. Parents with unpaid balances see their balance &amp; bank details instead. You can still override individual students in Fee Records.
                </span>
              </div>
            </label>

            {form.require_fee_clearance_for_reports && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Minimum Fees Paid Required
                  </label>
                  <select
                    value={String(form.fee_clearance_min_pct ?? 100)}
                    onChange={(e) =>
                      setForm({ ...form, fee_clearance_min_pct: Number(e.target.value) })
                    }
                    className={sharpInputClass}
                  >
                    <option value="100">100% (Paid in Full)</option>
                    <option value="80">80% Paid</option>
                    <option value="70">70% Paid</option>
                    <option value="50">50% Paid</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    Custom Parent Notice (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.fee_clearance_message || ""}
                    onChange={(e) =>
                      setForm({ ...form, fee_clearance_message: e.target.value })
                    }
                    placeholder="e.g. Please clear term fees to view report card."
                    maxLength={220}
                    className={sharpInputClass}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveDetails}
              disabled={savingDetails}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 transition-colors duration-100"
            >
              <Icon name="save" style={{ fontSize: "18px" }} />
              <span>{savingDetails ? "Saving details…" : "Save report card details"}</span>
            </button>
          </div>
        </section>

        {/* Assessment Weights & Grading Key */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                ACADEMIC PERFORMANCE &amp; GRADING KEY
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Test weights &amp; grading scale
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setGradeScale(DEFAULT_GRADING_KEY)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#E7E7F2] dark:hover:bg-[#282A32]"
            >
              <Icon name="restart_alt" style={{ fontSize: "16px" }} />
              <span>Apply standard A1–F9 key</span>
            </button>
          </div>

          {/* 3-Column Sharp Hairline Test Weights */}
          <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
            <div className="p-3 flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                TEST 1 MAX
              </label>
              <input
                type="number"
                min="0"
                max="100"
                style={FONT_MONO}
                value={weights.ca1_weight}
                onChange={(e) => setWeights({ ...weights, ca1_weight: Number(e.target.value) })}
                className={sharpInputClass}
              />
            </div>

            <div className="p-3 flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                TEST 2 MAX
              </label>
              <input
                type="number"
                min="0"
                max="100"
                style={FONT_MONO}
                value={weights.ca2_weight}
                onChange={(e) => setWeights({ ...weights, ca2_weight: Number(e.target.value) })}
                className={sharpInputClass}
              />
            </div>

            <div className="p-3 flex flex-col gap-1.5">
              <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                EXAM MAX
              </label>
              <input
                type="number"
                min="0"
                max="100"
                style={FONT_MONO}
                value={weights.exam_weight}
                onChange={(e) => setWeights({ ...weights, exam_weight: Number(e.target.value) })}
                className={sharpInputClass}
              />
            </div>
          </div>

          {/* Comparable Class Position Ranking Policy */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1.5">
            <label className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              Class Position Ranking Policy (Enrolled Subjects Only)
            </label>
            <select
              value={rankingPolicy}
              onChange={(e) => setRankingPolicy(e.target.value)}
              className={sharpInputClass}
            >
              <option value="department_average">
                Comparable Department Cohort — Rank SSS students within their department by enrolled average (Recommended)
              </option>
              <option value="cohort_exact_subjects">
                Exact Subject Combination — Rank only students offering the identical set of enrolled subjects
              </option>
              <option value="class_average">
                Whole Class by Enrolled Average — Rank across entire class using each student&#39;s enrolled-subject average
              </option>
              <option value="disabled">
                Disable Class Position — Show &ldquo;—&rdquo; for Position in Class on report cards
              </option>
            </select>
            <span className="text-[11px] text-[#737686] dark:text-[#8D90A0]">
              Students are never penalized for unoffered subjects. Primary &amp; Junior Secondary classes automatically rank across the whole class unless disabled.
            </span>
          </div>

          {/* Grading Key Table */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#E1E8FD] dark:bg-[#282A32] border-b border-[#C3C6D7] dark:border-[#434654]">
                  <th className="py-2 px-2.5 text-[11px] font-semibold uppercase tracking-[0.6px] text-[#0A52D4] dark:text-[#B4C5FF]">
                    Min Score
                  </th>
                  <th className="py-2 px-2.5 text-[11px] font-semibold uppercase tracking-[0.6px] text-[#0A52D4] dark:text-[#B4C5FF]">
                    Max Score
                  </th>
                  <th className="py-2 px-2.5 text-[11px] font-semibold uppercase tracking-[0.6px] text-[#0A52D4] dark:text-[#B4C5FF]">
                    Grade
                  </th>
                  <th className="py-2 px-2.5 text-[11px] font-semibold uppercase tracking-[0.6px] text-[#0A52D4] dark:text-[#B4C5FF]">
                    Remark
                  </th>
                  <th className="py-2 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                {gradeScale.map((band, idx) => (
                  <tr key={idx}>
                    <td className="p-1.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        style={FONT_MONO}
                        value={band.min}
                        onChange={(e) => updateScaleRow(idx, "min", Number(e.target.value))}
                        className="w-20 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2 py-1 text-[13px] rounded-none"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        style={FONT_MONO}
                        value={band.max}
                        onChange={(e) => updateScaleRow(idx, "max", Number(e.target.value))}
                        className="w-20 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2 py-1 text-[13px] rounded-none"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={band.grade}
                        onChange={(e) => updateScaleRow(idx, "grade", e.target.value)}
                        placeholder="A1"
                        className="w-20 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2 py-1 text-[13px] font-bold rounded-none"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        value={band.remark}
                        onChange={(e) => updateScaleRow(idx, "remark", e.target.value)}
                        placeholder="Excellent"
                        className="w-full min-w-[120px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2 py-1 text-[13px] rounded-none"
                      />
                    </td>
                    <td className="p-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeScaleRow(idx)}
                        aria-label="Remove grade band"
                        className="p-1 text-[#737686] hover:text-[#BA1A1A]"
                      >
                        <Icon name="close" style={{ fontSize: "16px" }} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={addScaleRow}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
            >
              <Icon name="add" style={{ fontSize: "17px" }} />
              <span>Add grade band</span>
            </button>

            <button
              type="button"
              onClick={handleSaveGradingKey}
              disabled={savingGrading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 transition-colors duration-100"
            >
              <Icon name="save" style={{ fontSize: "18px" }} />
              <span>{savingGrading ? "Saving key…" : "Save grading key"}</span>
            </button>
          </div>
        </section>
      </div>

      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} allowDesktop />

      <UpgradeModal
        open={showCustomizeUpgrade}
        onClose={() => setShowCustomizeUpgrade(false)}
        featureKey="reportCardCustomization"
        currentPlan={subscription?.current_plan}
      />
    </div>
  );
}