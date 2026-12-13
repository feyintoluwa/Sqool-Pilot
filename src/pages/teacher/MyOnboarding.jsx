import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/shared/PageHeader";
import { ACCEPTED_DOC_TYPES, MAX_UPLOAD_BYTES, readFileAsBase64 } from "@/lib/publicCareersApi";

const ALLOWED_EXTS = new Set(["pdf", "docx", "jpg", "jpeg", "png"]);

const STATUS_BADGES = {
  pending: "border-[#C3C6D7] bg-[#F4F7FC] text-[#434654]",
  submitted: "border-amber-300 bg-amber-50 text-amber-800",
  approved: "border-emerald-300 bg-emerald-50 text-emerald-800",
  rejected: "border-red-300 bg-red-50 text-red-700",
};

function formatDate(str) {
  if (!str) return "—";
  const d = new Date(str.length === 10 ? `${str}T00:00:00` : str);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function MyOnboarding() {
  const qc = useQueryClient();
  const [submittingId, setSubmittingId] = useState("");
  const [openingKey, setOpeningKey] = useState("");
  const [notesById, setNotesById] = useState({});

  const handleViewFile = async (fileKeyOrUrl) => {
    if (!fileKeyOrUrl) return;
    if (!String(fileKeyOrUrl).startsWith("r2/")) {
      window.open(fileKeyOrUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setOpeningKey(fileKeyOrUrl);
    try {
      const res = await base44.functions.invoke("hrMediaViewUrl", { keys: [fileKeyOrUrl] });
      const url = res?.data?.urls?.[fileKeyOrUrl] || res?.urls?.[fileKeyOrUrl];
      if (!url) throw new Error("No URL returned");
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Could not open file from cloud storage.");
    } finally {
      setOpeningKey("");
    }
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["teacher-my-onboarding"],
    queryFn: async () => {
      const res = await base44.functions.invoke("teacherOnboarding", { action: "list" });
      return res?.data ?? res;
    },
  });

  const items = Array.isArray(data?.items) ? data.items : [];
  const summary = data?.summary || { total: 0, approved: 0, submitted: 0, pending: 0, rejected: 0 };
  const percent = summary.total > 0 ? Math.round((summary.approved / summary.total) * 100) : 0;

  const handleFileUpload = async (item, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
    if (!ALLOWED_EXTS.has(ext)) {
      toast.error("Unsupported file type. Only PDF, DOCX, JPG, and PNG files are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("File is too large. Maximum size is 5 MB.");
      e.target.value = "";
      return;
    }

    setSubmittingId(item.id);
    try {
      const file_base64 = await readFileAsBase64(file);
      await base44.functions.invoke("teacherOnboarding", {
        action: "upload_item_file",
        itemId: item.id,
        file_base64,
        file_name: file.name,
        submission_note: notesById[item.id] || item.submission_note || "",
      });

      toast.success(`Submitted "${item.item_name}" for review`);
      qc.invalidateQueries({ queryKey: ["teacher-my-onboarding"] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not upload document.");
    } finally {
      setSubmittingId("");
      e.target.value = "";
    }
  };

  const handleNoteOnlySubmit = async (item) => {
    const text = String(notesById[item.id] || "").trim();
    if (!text) {
      toast.error("Please enter details or upload a file first.");
      return;
    }
    setSubmittingId(item.id);
    try {
      await base44.functions.invoke("teacherOnboarding", {
        action: "submit_item",
        itemId: item.id,
        submission_note: text,
      });
      toast.success(`Submitted details for "${item.item_name}"`);
      qc.invalidateQueries({ queryKey: ["teacher-my-onboarding"] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not submit details.");
    } finally {
      setSubmittingId("");
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader
        title="My Onboarding"
        description="Upload and track the documents requested by your school administration."
      />

      {isLoading ? (
        <div className="border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading your onboarding checklist...
        </div>
      ) : isError ? (
        <div className="border border-border bg-card p-6 space-y-3">
          <p className="text-sm text-destructive">Could not load your onboarding checklist.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none"
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="border border-border bg-card p-8 text-center">
          <p className="text-base font-semibold text-foreground">No onboarding items assigned</p>
          <p className="mt-1 text-sm text-muted-foreground">
            You do not have any pending onboarding documents to submit right now.
          </p>
        </div>
      ) : (
        <>
          {/* Progress Card */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-card p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Onboarding Progress
                </p>
                <p className="text-lg font-bold text-foreground mt-0.5">
                  {summary.approved} of {summary.total} items approved
                </p>
              </div>
              <span className="font-mono text-base font-bold text-[#0A52D4]">{percent}%</span>
            </div>
            <div className="h-2.5 w-full bg-muted">
              <div
                className="h-full bg-[#0A52D4] transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {summary.submitted} awaiting admin review · {summary.pending} pending
              {summary.rejected > 0 ? ` · ${summary.rejected} needs resubmission` : ""}
            </p>
          </div>

          {/* Checklist Items */}
          <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654] bg-card">
            {items.map((item) => {
              const status = item.status || "pending";
              const badge = STATUS_BADGES[status] || STATUS_BADGES.pending;
              const isBusy = submittingId === item.id;
              const isApproved = status === "approved";

              return (
                <li key={item.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          {item.item_name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 border text-[10px] font-mono font-semibold uppercase ${badge}`}
                        >
                          {status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Due: {formatDate(item.due_date)}
                        {item.file_name ? ` · Uploaded: ${item.file_name}` : ""}
                      </p>
                    </div>

                    {item.file_url && (
                      <button
                        type="button"
                        disabled={openingKey === item.file_url}
                        onClick={() => handleViewFile(item.file_url)}
                        className="shrink-0 px-2.5 py-1 border border-border text-xs font-semibold text-[#0A52D4] hover:border-[#0A52D4] disabled:opacity-50"
                      >
                        {openingKey === item.file_url ? "Opening..." : "View file ↗"}
                      </button>
                    )}
                  </div>

                  {status === "rejected" && item.review_note && (
                    <div className="border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                      <strong>Admin feedback:</strong> {item.review_note}
                    </div>
                  )}

                  {item.submission_note && isApproved && (
                    <p className="border-l-2 border-emerald-500 bg-muted/40 px-3 py-2 text-xs text-foreground whitespace-pre-line">
                      {item.submission_note}
                    </p>
                  )}

                  {!isApproved && (
                    <div className="space-y-2.5 pt-1">
                      <textarea
                        rows={2}
                        value={notesById[item.id] ?? item.submission_note ?? ""}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Optional note or details (e.g. referee names/contacts, or N/A if not applicable)..."
                        className="w-full border border-border bg-background p-2.5 text-xs text-foreground rounded-none"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] cursor-pointer">
                          <span>
                            {isBusy
                              ? "Uploading..."
                              : item.file_url
                              ? "Replace File"
                              : "Upload Document"}
                          </span>
                          <input
                            type="file"
                            accept={ACCEPTED_DOC_TYPES}
                            disabled={isBusy}
                            onChange={(e) => handleFileUpload(item, e)}
                            className="sr-only"
                          />
                        </label>

                        <button
                          type="button"
                          disabled={isBusy || !String(notesById[item.id] ?? "").trim()}
                          onClick={() => handleNoteOnlySubmit(item)}
                          className="border border-border bg-background px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-foreground hover:border-[#0A52D4] hover:text-[#0A52D4] disabled:opacity-50"
                        >
                          Submit Details Only
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
