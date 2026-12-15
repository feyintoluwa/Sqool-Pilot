import { useState } from "react";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { Loader2 } from "@/lib/icons";
import { toast } from "sonner";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };

const TYPE_LABELS = {
  student: "student",
  teacher: "staff",
  document: "document",
  notice: "notice",
  academic_year: "school year",
};

export default function ArchiveRecordDialog({
  open,
  onClose,
  schoolId,
  recordType,
  recordIds = [],
  recordLabel = "",
  onArchived,
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const count = recordIds.length;
  const noun = TYPE_LABELS[recordType] || "record";

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!schoolId || count === 0) return;
    setSubmitting(true);
    try {
      const res = await base44.functions.invoke("schoolArchive", {
        action: "archive",
        school_id: schoolId,
        record_type: recordType,
        record_ids: recordIds,
        reason: reason.trim(),
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      if ((data?.archived_count || 0) === 0 && data?.skipped?.[0]?.reason) {
        throw new Error(data.skipped[0].reason);
      }
      toast.success(
        `Archived ${data.archived_count} ${noun} record${data.archived_count === 1 ? "" : "s"} to School Archive.`
      );
      setReason("");
      onArchived?.(data);
      onClose?.();
    } catch (err) {
      toast.error(err?.message || "Could not archive record.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Archive to School Archive"
      style={FONT_BODY}
      className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-[#191B23]/55"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div className="w-full max-w-[420px] bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] rounded-none flex flex-col">
        <div className="px-4 py-3 bg-[#0A52D4] text-white flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
              SCHOOL ARCHIVE
            </span>
            <h2
              style={FONT_HEADLINE}
              className="text-[18px] leading-[24px] font-bold text-white truncate"
            >
              Archive {count > 1 ? `${count} ${noun} records` : recordLabel || `${noun} record`}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] shrink-0"
          >
            <Icon name="close" style={{ fontSize: "20px" }} />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-4 flex flex-col gap-3.5">
          <p className="text-[13px] leading-[19px] text-[#434654] dark:text-[#C3C6D7]">
            Archiving removes {count > 1 ? "these records" : "this record"} from active lists and
            daily workflows while <strong className="text-[#191B23] dark:text-white">preserving the original record, full history, and linked data</strong>. Nothing is deleted and you can restore at any time from School Archive.
          </p>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="archive-reason"
              className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
            >
              REASON (OPTIONAL)
            </label>
            <input
              id="archive-reason"
              type="text"
              maxLength={250}
              placeholder="e.g. Graduated 2025/2026, Transferred, Contract ended"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
            />
          </div>

          <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] font-semibold rounded-none hover:bg-[#F3F3FE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Archiving...</span>
                </>
              ) : (
                <>
                  <Icon name="inventory_2" style={{ fontSize: "17px" }} />
                  <span>Archive</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
