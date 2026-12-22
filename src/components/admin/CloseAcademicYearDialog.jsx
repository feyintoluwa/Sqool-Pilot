import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

export default function CloseAcademicYearDialog({
  open,
  onClose,
  schoolId,
  academicYear,
  onCompleted,
}) {
  const navigate = useNavigate();
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [preview, setPreview] = useState(null);
  const [selectedGradClassIds, setSelectedGradClassIds] = useState([]);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!open || !schoolId || !academicYear?.id) {
      return;
    }
    let cancelled = false;
    setLoadingPreview(true);
    setPreviewError("");
    setPreview(null);
    setResult(null);
    setReason("");

    base44.functions
      .invoke("schoolArchive", {
        action: "preview_academic_year_close",
        school_id: schoolId,
        academic_year_id: academicYear.id,
      })
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || res;
        if (data?.error) {
          setPreviewError(data.error);
        } else {
          setPreview(data);
          // In multi-level schools (Primary + Secondary), auto-uncheck Primary exit classes (e.g. Primary 6)
          // by default so pupils promoting internally to JSS 1 aren't accidentally archived.
          const defaultSelected = (data?.graduating_classes || [])
            .filter((c) => !c.is_primary_in_multilevel)
            .map((c) => c.id);
          setSelectedGradClassIds(defaultSelected);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPreviewError(
          err?.response?.data?.error || err?.message || "Could not load graduation preview."
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, schoolId, academicYear?.id]);

  const handleClose = () => {
    if (submitting) return;
    onClose?.();
  };

  const handleConfirm = async () => {
    if (!schoolId || !academicYear?.id || submitting) return;
    setSubmitting(true);
    try {
      const res = await base44.functions.invoke("schoolArchive", {
        action: "archive",
        school_id: schoolId,
        record_type: "academic_year",
        record_ids: [academicYear.id],
        close_current: academicYear.is_current === true,
        graduating_class_ids: selectedGradClassIds,
        reason: reason.trim(),
      });
      const data = res?.data || res;
      if (data?.error) {
        toast.error(data.error);
        return;
      }
      setResult(data);
      const gradCount = data?.graduation?.graduated_count || 0;
      const errCount = data?.graduation?.errors?.length || 0;
      if (errCount > 0) {
        toast.warning(
          `Academic year archived. ${gradCount} graduated, ${errCount} error(s) — review summary.`
        );
      } else if (gradCount > 0) {
        toast.success(
          `${academicYear.name} archived — ${gradCount} graduating ${
            gradCount === 1 ? "student" : "students"
          } graduated and archived`
        );
      } else {
        toast.success(`${academicYear.name} archived to School Archive`);
      }
      onCompleted?.(data);
    } catch (err) {
      toast.error(
        err?.response?.data?.error || err?.message || "Could not archive academic year."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const allToGraduate = preview?.to_graduate || [];
  const selectedGradSet = new Set(selectedGradClassIds);
  const toGraduate = allToGraduate.filter((s) => selectedGradSet.has(s.class_id));
  const keptForPromotionCount = allToGraduate.length - toGraduate.length;
  const skippedPreview = preview?.skipped_students || [];
  const gradClasses = preview?.graduating_classes || [];
  const hasGradClass = preview?.has_graduating_class === true;
  const hasPrimaryInMultilevel = gradClasses.some((c) => c.is_primary_in_multilevel);

  const toggleGradClass = (id) => {
    setSelectedGradClassIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const gradResult = result?.graduation || null;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="sm:max-w-lg rounded-none border-[#C3C6D7] dark:border-[#434654] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle style={FONT_HEADLINE} className="flex items-center gap-2 text-[18px]">
            <Icon
              name={result ? "check_circle" : "school"}
              className={result ? "text-[#14532D] dark:text-[#86EFAC]" : "text-[#0A52D4]"}
              style={{ fontSize: "20px" }}
            />
            <span>
              {result
                ? `Academic year closed · ${academicYear?.name || ""}`
                : `Close & archive ${academicYear?.name || "academic year"}`}
            </span>
          </DialogTitle>
        </DialogHeader>

        {loadingPreview ? (
          <div className="py-10 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
            Checking graduating classes and eligible students…
          </div>
        ) : previewError ? (
          <div className="border border-[#BA1A1A] bg-[#FFDAD6]/60 p-3.5 text-[13px] text-[#93000A]">
            {previewError}
          </div>
        ) : result ? (
          /* Step 2: Completion Report */
          <div className="space-y-3 py-1">
            <div className="border border-[#14532D]/40 bg-[#DCFCE7]/50 dark:bg-[#14532D]/20 p-3 text-[13px] text-[#14532D] dark:text-[#86EFAC]">
              <strong>{academicYear?.name}</strong> has been closed and moved to{" "}
              <strong>School Archive</strong>. All historical grades, attendance, fees, and parent
              links remain intact.
            </div>

            {gradResult && (
              <>
                <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                  <div className="p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Graduated
                    </p>
                    <p
                      style={FONT_MONO}
                      className="text-[20px] font-bold text-[#0A52D4] dark:text-[#B4C5FF] mt-0.5 tabular-nums"
                    >
                      {gradResult.graduated_count || 0}
                    </p>
                  </div>
                  <div className="p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Skipped
                    </p>
                    <p
                      style={FONT_MONO}
                      className="text-[20px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-0.5 tabular-nums"
                    >
                      {gradResult.skipped_students?.length || 0}
                    </p>
                  </div>
                  <div className="p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Errors
                    </p>
                    <p
                      style={FONT_MONO}
                      className={`text-[20px] font-bold mt-0.5 tabular-nums ${
                        (gradResult.errors?.length || 0) > 0
                          ? "text-[#BA1A1A]"
                          : "text-[#191B23] dark:text-[#E1E2ED]"
                      }`}
                    >
                      {gradResult.errors?.length || 0}
                    </p>
                  </div>
                </div>

                {!gradResult.has_graduating_class && (
                  <p className="text-[12px] text-[#78350F] dark:text-[#FDE68A] border border-[#F59E0B]/50 bg-[#FEF3C7]/60 dark:bg-[#78350F]/20 p-2.5">
                    No graduating class was configured, so no students were auto-graduated.
                  </p>
                )}

                {gradResult.continuing_count > 0 && (
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                    <strong>{gradResult.continuing_count}</strong> continuing{" "}
                    {gradResult.continuing_count === 1 ? "student" : "students"} in non-graduating
                    classes remain active for promotion.
                  </p>
                )}

                {Array.isArray(gradResult.skipped_students) &&
                  gradResult.skipped_students.length > 0 && (
                    <div className="border border-[#C3C6D7] dark:border-[#434654] p-2.5 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                        Skipped students ({gradResult.skipped_students.length})
                      </p>
                      <ul className="max-h-32 overflow-y-auto divide-y divide-[#C3C6D7]/60 dark:divide-[#434654]/60 text-[12px]">
                        {gradResult.skipped_students.map((s) => (
                          <li key={s.id} className="py-1 flex items-center justify-between gap-2">
                            <span className="font-medium truncate">{s.full_name}</span>
                            <span className="text-[11px] text-[#737686] shrink-0">{s.reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(gradResult.errors) && gradResult.errors.length > 0 && (
                  <div className="border border-[#BA1A1A] bg-[#FFDAD6]/40 p-2.5 space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#93000A]">
                      Errors ({gradResult.errors.length})
                    </p>
                    <ul className="max-h-32 overflow-y-auto divide-y divide-[#BA1A1A]/30 text-[12px] text-[#93000A]">
                      {gradResult.errors.map((e) => (
                        <li key={e.id} className="py-1 flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{e.full_name}</span>
                          <span className="text-[11px] shrink-0">{e.error}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            <DialogFooter className="gap-2 sm:gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  navigate("/admin/archive");
                }}
                className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[#0A52D4] dark:text-[#B4C5FF] text-[13px] font-semibold rounded-none hover:bg-[#DBE1FF]/40"
              >
                Open School Archive
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4]"
              >
                Done
              </button>
            </DialogFooter>
          </div>
        ) : preview ? (
          /* Step 1: Review & Confirm */
          <div className="space-y-3.5 py-1">
            {preview.year?.is_current && (
              <div className="border border-[#0A52D4]/40 bg-[#DBE1FF]/40 dark:bg-[#334477]/40 p-2.5 text-[12px] text-[#1B2E5F] dark:text-[#DBE1FF] flex items-start gap-2">
                <Icon name="info" style={{ fontSize: "16px" }} className="shrink-0 mt-0.5" />
                <span>
                  This is currently your active academic year. Closing it will mark it inactive and
                  archive it. You can then activate or create the next academic session.
                </span>
              </div>
            )}

            {!hasGradClass ? (
              <div className="border border-[#F59E0B] bg-[#FEF3C7]/70 dark:bg-[#78350F]/25 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2">
                  <Icon
                    name="warning"
                    className="text-[#B45309] dark:text-[#FCD34D] shrink-0 mt-0.5"
                    style={{ fontSize: "18px" }}
                  />
                  <div className="space-y-1">
                    <p className="text-[13px] font-semibold text-[#78350F] dark:text-[#FDE68A]">
                      No graduating class configured
                    </p>
                    <p className="text-[12px] leading-[17px] text-[#78350F] dark:text-[#FDE68A]/90">
                      No class is currently marked as a final graduating class, so no students will
                      be automatically graduated. Configure your graduating class first (e.g. SS3 or
                      Primary 6) if you want graduating students processed when closing this year.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    navigate("/admin/classes");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#B45309] bg-white dark:bg-[#191B23] text-[#78350F] dark:text-[#FDE68A] text-[12px] font-semibold rounded-none hover:bg-[#FEF3C7]"
                >
                  <Icon name="settings" style={{ fontSize: "15px" }} />
                  <span>Configure graduating class in Classes</span>
                </button>
              </div>
            ) : (
              <>
                {/* Multi-level Graduation vs. Internal Promotion Selector */}
                {gradClasses.length > 0 && (
                  <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Select classes to graduate &amp; archive
                    </p>
                    {hasPrimaryInMultilevel && (
                      <p className="text-[12px] text-[#78350F] dark:text-[#FDE68A] bg-[#FEF3C7]/70 dark:bg-[#78350F]/25 border border-[#F59E0B]/50 p-2">
                        Primary exit classes (e.g. Primary 6) are unchecked by default in Primary + Secondary schools so students continuing into JSS 1 stay active for promotion. Check only classes permanently leaving the school.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {gradClasses.map((c) => {
                        const checked = selectedGradSet.has(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`inline-flex items-center gap-2 px-2.5 py-1.5 border text-[12px] font-semibold cursor-pointer ${
                              checked
                                ? "border-[#0A52D4] bg-[#EEF3FF] dark:bg-[#0A52D4]/20 text-[#0A52D4] dark:text-[#B4C5FF]"
                                : "border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleGradClass(c.id)}
                              className="w-3.5 h-3.5 accent-[#0A52D4]"
                            />
                            <span>{c.name}</span>
                            {c.is_primary_in_multilevel && (
                              <span className="text-[10px] font-normal opacity-80">
                                ({checked ? "will archive" : "keep for JSS 1"})
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Summary Strip */}
                <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                  <div className="p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      To graduate
                    </p>
                    <p
                      style={FONT_MONO}
                      className="text-[20px] font-bold text-[#0A52D4] dark:text-[#B4C5FF] mt-0.5 tabular-nums"
                    >
                      {toGraduate.length}
                    </p>
                  </div>
                  <div className="p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Continuing
                    </p>
                    <p
                      style={FONT_MONO}
                      className="text-[20px] font-bold text-[#14532D] dark:text-[#86EFAC] mt-0.5 tabular-nums"
                    >
                      {(preview.continuing_count || 0) + keptForPromotionCount}
                    </p>
                  </div>
                  <div className="p-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Skipped
                    </p>
                    <p
                      style={FONT_MONO}
                      className="text-[20px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-0.5 tabular-nums"
                    >
                      {skippedPreview.length}
                    </p>
                  </div>
                </div>

                {/* Graduating Classes List */}
                <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7] mr-1">
                    Graduating class{gradClasses.length > 1 ? "es" : ""}:
                  </span>
                  {gradClasses.map((c) => (
                    <span
                      key={c.id}
                      className="px-2 py-0.5 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[11px] font-semibold rounded-none"
                    >
                      {c.name}
                    </span>
                  ))}
                </div>

                {/* Students to Graduate Preview Table */}
                <div className="border border-[#C3C6D7] dark:border-[#434654]">
                  <div className="px-3 py-2 bg-[#F3F3FE] dark:bg-[#191B23] border-b border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Students to be graduated & archived ({toGraduate.length})
                    </span>
                  </div>
                  {toGraduate.length === 0 ? (
                    <div className="p-4 text-center text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                      No active students currently enrolled in the graduating class
                      {gradClasses.length > 1 ? "es" : ""}.
                    </div>
                  ) : (
                    <ul className="max-h-48 overflow-y-auto divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70">
                      {toGraduate.map((s) => (
                        <li
                          key={s.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                              {s.full_name}
                            </p>
                            <p
                              style={FONT_MONO}
                              className="text-[11px] text-[#737686] dark:text-[#8D90A0] truncate"
                            >
                              {[s.admission_number, s.department].filter(Boolean).join(" · ") ||
                                "Active student"}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 bg-[#F3F3FE] dark:bg-[#282A32] border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold shrink-0">
                            {s.class_name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {skippedPreview.length > 0 && (
                  <div className="border border-[#C3C6D7] dark:border-[#434654] p-2.5 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                      Will be skipped ({skippedPreview.length})
                    </p>
                    <ul className="max-h-24 overflow-y-auto divide-y divide-[#C3C6D7]/50 text-[12px]">
                      {skippedPreview.map((s) => (
                        <li key={s.id} className="py-1 flex items-center justify-between gap-2">
                          <span className="truncate">{s.full_name}</span>
                          <span className="text-[11px] text-[#737686] shrink-0">{s.reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[12px] leading-[17px] text-[#434654] dark:text-[#C3C6D7]">
                  Students in other classes ({preview.continuing_count || 0}) will{" "}
                  <strong>not</strong> be graduated or archived. All grades, attendance, fees, and
                  parent links are preserved in School Archive.
                </p>
              </>
            )}

            {/* Optional Reason */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="close-year-reason"
                className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]"
              >
                Archive note (optional)
              </label>
              <input
                id="close-year-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={`e.g. End of ${academicYear?.name || "academic"} session`}
                className="w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[13px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={handleClose}
                className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[13px] font-semibold rounded-none hover:bg-[#EDEDF8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
              >
                {submitting
                  ? "Processing…"
                  : hasGradClass && toGraduate.length > 0
                  ? `Close year & graduate ${toGraduate.length} ${
                      toGraduate.length === 1 ? "student" : "students"
                    }`
                  : hasGradClass
                  ? "Close & archive year"
                  : "Archive year without graduating"}
              </button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
