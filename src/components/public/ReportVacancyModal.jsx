import { useEffect, useState } from "react";
import {
  REPORT_REASON_OPTIONS,
  submitVacancyReport,
} from "@/lib/publicCareersApi";

export default function ReportVacancyModal({ vacancy, open, onClose }) {
  const [reason, setReason] = useState("scam_or_fraud");
  const [details, setDetails] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("scam_or_fraud");
      setDetails("");
      setReporterEmail("");
      setError("");
      setSubmitted(false);
    }
  }, [open, vacancy?.id]);

  if (!open || !vacancy) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (reason === "other" && details.trim().length < 5) {
      setError("Please add a brief explanation of the issue.");
      return;
    }
    setSubmitting(true);
    try {
      await submitVacancyReport({
        vacancyId: vacancy.id,
        reason,
        details: details.trim(),
        reporterEmail: reporterEmail.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        "Could not submit your report. Please try again.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-vacancy-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] rounded-none">
        <div className="flex items-start justify-between gap-3 border-b border-[#C3C6D7] dark:border-[#434654] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#BA1A1A]">
              Flag Suspicious Listing
            </p>
            <h2
              id="report-vacancy-title"
              className="mt-0.5 font-['Red_Hat_Text',sans-serif] text-base font-bold text-[#191B23] dark:text-[#E1E2ED] truncate"
            >
              Report Vacancy
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close report modal"
            className="h-8 w-8 shrink-0 flex items-center justify-center rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4] hover:text-[#0A52D4] transition-colors duration-100 ease-out"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div className="p-5 space-y-4">
            <div className="border border-emerald-300 bg-emerald-50/70 p-4">
              <p className="text-sm font-semibold text-emerald-950">
                Report submitted for review
              </p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                Thank you for helping keep Sqool Pilot safe. Our moderation team will review{" "}
                <span className="font-semibold">{vacancy.title}</span> shortly.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full border border-[#0A52D4] bg-[#0A52D4] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="border border-border bg-surface px-3 py-2.5 text-xs">
              <p className="font-semibold text-ink truncate">{vacancy.title}</p>
              {vacancy.school_name && (
                <p className="text-muted-foreground truncate">
                  Posted by {vacancy.school_name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="report-reason"
                className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
              >
                Reason for reporting
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="h-10 w-full border border-border-strong bg-background px-3 text-sm text-ink focus:outline-none focus:border-primary"
              >
                {REPORT_REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
              >
                Details {reason === "other" ? "(required)" : "(optional)"}
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Tell us what looks suspicious about this listing..."
                className="w-full border border-border-strong bg-background p-3 text-sm text-ink placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="report-email"
                className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
              >
                Your email (optional)
              </label>
              <input
                id="report-email"
                type="email"
                maxLength={200}
                value={reporterEmail}
                onChange={(e) => setReporterEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 w-full border border-border-strong bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>

            {error && (
              <p className="border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="border border-border-strong px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="border border-red-700 bg-red-700 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-red-800 disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
