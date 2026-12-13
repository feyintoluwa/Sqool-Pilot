import { useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";

const DEFAULT_CHECKLIST_ITEMS = [
  "Signed contract",
  "Valid ID",
  "Guarantor form",
  "Passport photograph",
  "Academic certificates",
  "TRCN registration",
  "NYSC certificate (if applicable)",
  "Referee details",
];

export default function HireConfirmationModal({
  open,
  onClose,
  application,
  vacancy,
  school,
  onHired,
}) {
  const [submitting, setSubmitting] = useState(false);

  if (!open || !application) return null;

  const checklistItems =
    Array.isArray(school?.onboarding_checklist_template) &&
    school.onboarding_checklist_template.length > 0
      ? school.onboarding_checklist_template
      : DEFAULT_CHECKLIST_ITEMS;

  const subjects = Array.isArray(application.subjects_can_teach)
    ? application.subjects_can_teach.join(", ")
    : vacancy?.subject || "—";

  const handleConfirmHire = async () => {
    setSubmitting(true);
    try {
      const res = await base44.functions.invoke("hireApplicant", {
        applicationId: application.id,
        app_origin: typeof window !== "undefined" ? window.location.origin : "",
      });
      const data = res?.data ?? res;
      toast.success(
        `${application.applicant_name} hired! Staff profile created, ${
          data?.email_sent ? "portal invite emailed" : `invite code ${data?.invite_code} created`
        }, and ${data?.checklist_items_created ?? checklistItems.length} onboarding items added.`
      );
      if (onHired) onHired(data);
      onClose();
    } catch (err) {
      toast.error(
        err?.response?.data?.error ||
          err?.message ||
          "Could not complete hiring. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hire-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-lg border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] rounded-none shadow-2xl">
        {/* Header */}
        <div className="bg-[#0A52D4] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.6px] text-white/80">
              CONFIRM HIRE &amp; ONBOARDING
            </p>
            <h2 id="hire-confirm-title" className="text-[18px] font-bold mt-0.5">
              Hire {application.applicant_name}?
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="h-8 w-8 flex items-center justify-center border border-white/30 text-white hover:bg-white/10 rounded-none"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4 text-[13px]">
          <p className="text-[#434654] dark:text-[#C3C6D7] leading-relaxed">
            Marking this applicant as <strong>Hired</strong> will automatically perform the following actions with no retyping:
          </p>

          <ol className="space-y-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] p-4 list-decimal list-inside">
            <li>
              <strong>Create Staff / Teacher record</strong> in your existing teachers list using{" "}
              <span className="font-semibold">{application.applicant_name}</span> ({application.email}, {application.phone || "no phone"}, {application.qualification || "—"}, Subjects: {subjects}).
            </li>
            <li>
              <strong>Create Teacher Portal login invite</strong> and email{" "}
              <span className="font-semibold">{application.email}</span> a direct link to set their password.
            </li>
            <li>
              <strong>Create {checklistItems.length} onboarding checklist items</strong> for this new hire (customizable in School Settings) and track them in the Onboarding tab.
            </li>
          </ol>

          <div className="flex items-center justify-end gap-2 border-t border-[#C3C6D7] dark:border-[#434654] pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold rounded-none hover:bg-[#F4F7FC] dark:hover:bg-[#11131B]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmHire}
              className="px-5 py-2 border border-emerald-700 bg-emerald-700 text-white text-[12px] font-semibold uppercase tracking-wider hover:bg-emerald-800 disabled:opacity-60 rounded-none"
            >
              {submitting ? "Hiring & Sending Invite..." : "Confirm Hire"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
