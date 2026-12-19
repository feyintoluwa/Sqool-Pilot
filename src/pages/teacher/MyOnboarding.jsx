import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/shared/PageHeader";
import Icon from "@/components/ui/icon";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ACCEPTED_DOC_TYPES, MAX_UPLOAD_BYTES, readFileAsBase64 } from "@/lib/publicCareersApi";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const ALLOWED_EXTS = new Set(["pdf", "docx", "jpg", "jpeg", "png"]);

const STATUS_BADGES = {
  pending: "border-[#C3C6D7] bg-[#F4F7FC] text-[#434654] dark:bg-[#282A32] dark:text-[#C3C6D7]",
  submitted: "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  approved: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
  rejected: "border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-200",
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

function getFileExt(nameOrUrl = "") {
  const clean = String(nameOrUrl).split("?")[0];
  return clean.includes(".") ? clean.split(".").pop().toLowerCase() : "";
}

export default function MyOnboarding() {
  const qc = useQueryClient();
  const [submittingId, setSubmittingId] = useState("");
  const [openingKey, setOpeningKey] = useState("");
  const [notesById, setNotesById] = useState({});
  const [previewDoc, setPreviewDoc] = useState(null); // { url, name, ext }

  // Add document / initialize checklist state for existing teachers
  const [initializing, setInitializing] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocNote, setNewDocNote] = useState("");
  const [newDocFile, setNewDocFile] = useState(null);
  const [addingDoc, setAddingDoc] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["teacher-my-onboarding"],
    queryFn: async () => {
      const res = await base44.functions.invoke("teacherOnboarding", { action: "list" });
      return res?.data ?? res;
    },
  });

  const items = Array.isArray(data?.items) ? data.items : [];
  const defaultChecklist = Array.isArray(data?.default_checklist) ? data.default_checklist : [];
  const summary = data?.summary || {
    total: 0,
    approved: 0,
    submitted: 0,
    pending: 0,
    rejected: 0,
    with_files: 0,
  };
  const percent = summary.total > 0 ? Math.round((summary.approved / summary.total) * 100) : 0;
  const uploadedDocs = items.filter((i) => Boolean(i.file_url));

  const existingNamesLower = new Set(items.map((i) => String(i.item_name || "").trim().toLowerCase()));
  const missingDefaults = defaultChecklist.filter((n) => !existingNamesLower.has(n.toLowerCase()));

  const resolveFileUrl = async (fileKeyOrUrl) => {
    if (!fileKeyOrUrl) return null;
    if (!String(fileKeyOrUrl).startsWith("r2/")) return fileKeyOrUrl;
    const res = await base44.functions.invoke("hrMediaViewUrl", { keys: [fileKeyOrUrl] });
    return res?.data?.urls?.[fileKeyOrUrl] || res?.urls?.[fileKeyOrUrl] || null;
  };

  const handlePreviewFile = async (item) => {
    if (!item?.file_url) return;
    setOpeningKey(item.file_url);
    try {
      const url = await resolveFileUrl(item.file_url);
      if (!url) throw new Error("No URL returned");
      const ext = getFileExt(item.file_name || item.file_url);
      setPreviewDoc({
        url,
        name: item.file_name || item.item_name || "Document",
        ext,
      });
    } catch {
      toast.error("Could not open file from cloud storage.");
    } finally {
      setOpeningKey("");
    }
  };

  const handleInitChecklist = async () => {
    setInitializing(true);
    try {
      const res = await base44.functions.invoke("teacherOnboarding", { action: "init_checklist" });
      const out = res?.data ?? res;
      if (out?.error) throw new Error(out.error);
      toast.success(
        out.created_count > 0
          ? `Added ${out.created_count} required document item(s)`
          : "All standard checklist items are already on your profile"
      );
      qc.invalidateQueries({ queryKey: ["teacher-my-onboarding"] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not load checklist.");
    } finally {
      setInitializing(false);
    }
  };

  const handleAddDocument = async (e) => {
    e.preventDefault();
    const trimmedName = newDocName.trim();
    if (!trimmedName) {
      toast.error("Enter a document name.");
      return;
    }
    if (newDocFile) {
      const ext = getFileExt(newDocFile.name);
      if (!ALLOWED_EXTS.has(ext)) {
        toast.error("Unsupported file type. Only PDF, DOCX, JPG, and PNG files are allowed.");
        return;
      }
      if (newDocFile.size > MAX_UPLOAD_BYTES) {
        toast.error("File is too large. Maximum size is 5 MB.");
        return;
      }
    }

    setAddingDoc(true);
    try {
      const file_base64 = newDocFile ? await readFileAsBase64(newDocFile) : undefined;
      const res = await base44.functions.invoke("teacherOnboarding", {
        action: "add_document",
        item_name: trimmedName,
        submission_note: newDocNote.trim(),
        file_base64,
        file_name: newDocFile?.name || undefined,
      });
      const out = res?.data ?? res;
      if (out?.error) throw new Error(out.error);
      toast.success(
        newDocFile ? `Uploaded "${trimmedName}" for admin review` : `Added "${trimmedName}"`
      );
      setNewDocName("");
      setNewDocNote("");
      setNewDocFile(null);
      setShowAddForm(false);
      qc.invalidateQueries({ queryKey: ["teacher-my-onboarding"] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not add document.");
    } finally {
      setAddingDoc(false);
    }
  };

  const handleFileUpload = async (item, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = getFileExt(file.name);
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
    <div className="max-w-4xl space-y-5 pb-8">
      <PageHeader
        title="My Onboarding & Documents"
        description="Upload, view, and track your onboarding and credential documents (PDF, DOCX, JPG, PNG · max 5 MB)."
        actions={
          data?.teacher ? (
            <div className="flex flex-wrap items-center gap-2">
              {missingDefaults.length > 0 && items.length > 0 && (
                <button
                  type="button"
                  disabled={initializing}
                  onClick={handleInitChecklist}
                  className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-xs font-semibold uppercase tracking-wider text-foreground hover:border-[#0A52D4] hover:text-[#0A52D4] rounded-none disabled:opacity-50"
                >
                  {initializing ? "Loading..." : `Add Missing (${missingDefaults.length})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="px-3.5 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none hover:bg-[#003CA4] inline-flex items-center gap-1.5"
              >
                <Icon name={showAddForm ? "close" : "add"} style={{ fontSize: "16px" }} />
                <span>{showAddForm ? "Close" : "Add Document"}</span>
              </button>
            </div>
          ) : null
        }
      />

      {/* Add Document Form (for existing & new teachers alike) */}
      {showAddForm && (
        <form
          onSubmit={handleAddDocument}
          className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#0A52D4] dark:text-[#B4C5FF]">
              Add a Document
            </p>
            <span className="text-[11px] text-muted-foreground">PDF, DOCX, JPG, PNG · max 5 MB</span>
          </div>

          {missingDefaults.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {missingDefaults.slice(0, 8).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNewDocName(preset)}
                  className={`px-2 py-1 border text-[11px] font-semibold rounded-none ${
                    newDocName === preset
                      ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                      : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-foreground hover:border-[#0A52D4]"
                  }`}
                >
                  + {preset}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">
                Document Name *
              </label>
              <input
                type="text"
                required
                value={newDocName}
                onChange={(e) => setNewDocName(e.target.value)}
                placeholder="e.g. TRCN Registration, Academic Certificate"
                className="w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2 text-sm rounded-none focus:border-[#0A52D4] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">
                Select File (optional now)
              </label>
              <input
                type="file"
                accept={ACCEPTED_DOC_TYPES}
                onChange={(e) => setNewDocFile(e.target.files?.[0] || null)}
                className="w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-1.5 text-xs rounded-none file:mr-2.5 file:py-1 file:px-2.5 file:border-0 file:bg-[#0A52D4] file:text-white file:text-[11px] file:font-semibold file:rounded-none cursor-pointer"
              />
            </div>
          </div>

          <textarea
            rows={2}
            value={newDocNote}
            onChange={(e) => setNewDocNote(e.target.value)}
            placeholder="Optional note or details (e.g. certificate number, referee contact details)..."
            className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-2.5 text-xs rounded-none focus:border-[#0A52D4] focus:outline-none"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setNewDocFile(null);
              }}
              className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-xs font-semibold rounded-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addingDoc || !newDocName.trim()}
              className="px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none hover:bg-[#003CA4] disabled:opacity-60"
            >
              {addingDoc ? "Saving..." : newDocFile ? "Upload Document" : "Add Item"}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading your onboarding documents...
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
      ) : !data?.teacher ? (
        <div className="border border-[#C3C6D7] dark:border-[#434654] bg-card p-8 text-center">
          <p className="text-base font-semibold text-foreground">No staff profile linked</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Your account is not linked to a teacher record yet. Contact your school administrator.
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="border border-[#C3C6D7] dark:border-[#434654] bg-card p-6 sm:p-8 space-y-4">
          <div className="space-y-1">
            <p style={FONT_HEADLINE} className="text-lg font-bold text-foreground">
              Upload your staff documents
            </p>
            <p className="text-sm text-muted-foreground">
              Even if you joined before digital onboarding was set up, you can load the school&apos;s
              standard document checklist or add your documents individually below.
            </p>
          </div>

          {defaultChecklist.length > 0 && (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground mb-2">
                Standard school documents
              </p>
              <div className="flex flex-wrap gap-1.5">
                {defaultChecklist.map((name) => (
                  <span
                    key={name}
                    className="px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-xs text-foreground"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={initializing}
              onClick={handleInitChecklist}
              className="px-4 py-2.5 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none hover:bg-[#003CA4] disabled:opacity-60"
            >
              {initializing ? "Loading checklist..." : "Load Required Documents Checklist"}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-background text-xs font-semibold uppercase tracking-wider rounded-none hover:border-[#0A52D4]"
            >
              Add Single Document
            </button>
          </div>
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
                <p style={FONT_HEADLINE} className="text-lg font-bold text-foreground mt-0.5">
                  {summary.approved} of {summary.total} items approved
                </p>
              </div>
              <span style={FONT_MONO} className="text-base font-bold text-[#0A52D4]">
                {percent}%
              </span>
            </div>
            <div className="h-2.5 w-full bg-muted">
              <div
                className="h-full bg-[#0A52D4] transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {uploadedDocs.length} file{uploadedDocs.length === 1 ? "" : "s"} uploaded ·{" "}
              {summary.submitted} awaiting admin review · {summary.pending} pending
              {summary.rejected > 0 ? ` · ${summary.rejected} needs resubmission` : ""}
            </p>
          </div>

          {/* Submitted Documents Quick-View Grid */}
          {uploadedDocs.length > 0 && (
            <section className="border border-[#C3C6D7] dark:border-[#434654] bg-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-muted-foreground">
                  My Uploaded Documents ({uploadedDocs.length})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {uploadedDocs.map((doc) => {
                  const status = doc.status || "submitted";
                  const badge = STATUS_BADGES[status] || STATUS_BADGES.submitted;
                  const ext = getFileExt(doc.file_name || doc.file_url).toUpperCase() || "FILE";
                  return (
                    <div
                      key={`doc-${doc.id}`}
                      className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/60 dark:bg-[#191B23] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] flex items-center justify-center shrink-0">
                          <span style={FONT_MONO} className="text-[10px] font-bold">
                            {ext.slice(0, 4)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {doc.item_name}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {doc.file_name || "Uploaded document"}
                            {doc.submitted_at ? ` · ${formatDate(doc.submitted_at)}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`px-1.5 py-0.5 border text-[9px] font-mono font-semibold uppercase ${badge}`}>
                          {status}
                        </span>
                        <button
                          type="button"
                          disabled={openingKey === doc.file_url}
                          onClick={() => handlePreviewFile(doc)}
                          className="text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline disabled:opacity-50"
                        >
                          {openingKey === doc.file_url ? "Opening..." : "View"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Full Checklist Items */}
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
                        {item.due_date ? `Due: ${formatDate(item.due_date)}` : "Optional / ongoing"}
                        {item.file_name ? ` · File: ${item.file_name}` : ""}
                        {item.submitted_at ? ` · Submitted: ${formatDate(item.submitted_at)}` : ""}
                      </p>
                    </div>

                    {item.file_url && (
                      <button
                        type="button"
                        disabled={openingKey === item.file_url}
                        onClick={() => handlePreviewFile(item)}
                        className="shrink-0 px-2.5 py-1 border border-[#0A52D4] text-xs font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#DBE1FF]/30 disabled:opacity-50"
                      >
                        {openingKey === item.file_url ? "Opening..." : "View document"}
                      </button>
                    )}
                  </div>

                  {status === "rejected" && item.review_note && (
                    <div className="border border-red-300 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-800 dark:text-red-200">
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

      {/* In-App Document Preview Dialog */}
      <Dialog open={!!previewDoc} onOpenChange={(o) => { if (!o) setPreviewDoc(null); }}>
        <DialogContent className="max-w-2xl rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-base truncate pr-6">
              {previewDoc?.name || "Document Preview"}
            </DialogTitle>
          </DialogHeader>
          {previewDoc && (
            <div className="space-y-3">
              {["jpg", "jpeg", "png"].includes(previewDoc.ext) ? (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.name}
                  className="w-full max-h-[65vh] object-contain border border-[#C3C6D7] bg-[#F4F7FC]"
                />
              ) : previewDoc.ext === "pdf" ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.name}
                  className="w-full h-[65vh] border border-[#C3C6D7]"
                />
              ) : (
                <div className="border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] p-8 text-center space-y-2">
                  <Icon name="description" style={{ fontSize: "32px" }} className="text-[#0A52D4]" />
                  <p className="text-sm font-semibold">{previewDoc.name}</p>
                  <p className="text-xs text-muted-foreground">
                    This file format cannot be previewed directly inside the browser. Use the button
                    below to open or download it.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none hover:bg-[#003CA4] inline-flex items-center gap-1.5"
                >
                  <Icon name="open_in_new" style={{ fontSize: "15px" }} />
                  <span>Open / Download</span>
                </a>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
