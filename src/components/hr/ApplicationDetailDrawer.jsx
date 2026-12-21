import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { isSafeFileUrl } from "@/lib/safeFileUrl";
import ApplicationMessageModal from "./ApplicationMessageModal";

const STAGES = [
  { key: "applied", label: "Applied" },
  { key: "shortlisted", label: "Shortlisted" },
  { key: "interview", label: "Interview" },
  { key: "offer", label: "Offer" },
  { key: "hired", label: "Hired" },
  { key: "rejected", label: "Rejected" },
];

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isImageUrl(url = "", fileName = "") {
  const target = `${url} ${fileName}`.toLowerCase();
  return /\.(png|jpe?g|webp|gif)(\?|$|\s)/.test(target);
}

function isPdfUrl(url = "", fileName = "") {
  const target = `${url} ${fileName}`.toLowerCase();
  return /\.pdf(\?|$|\s)/.test(target);
}

export default function ApplicationDetailDrawer({
  application,
  vacancy,
  school,
  currentUser,
  onClose,
  onStageChange,
  onUpdated,
}) {
  const qc = useQueryClient();
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [reqDocName, setReqDocName] = useState("");
  const [requestingDoc, setRequestingDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null); // { label, file_name, file_url, resolved_url }
  const [resolvingDocKey, setResolvingDocKey] = useState("");
  const [messageModal, setMessageModal] = useState({ open: false, type: "interview" });
  const loggedViewRef = useRef(null);

  const resolveMediaUrl = async (rawKeyOrUrl) => {
    if (!rawKeyOrUrl) return "";
    if (!String(rawKeyOrUrl).startsWith("r2/")) return rawKeyOrUrl;
    const res = await base44.functions.invoke("hrMediaViewUrl", { keys: [rawKeyOrUrl] });
    const urls = res?.data?.urls || res?.urls || {};
    return urls[rawKeyOrUrl] || "";
  };

  const handleOpenDoc = async (doc, mode = "preview") => {
    setResolvingDocKey(doc.file_url);
    try {
      const resolvedUrl = await resolveMediaUrl(doc.file_url);
      if (!resolvedUrl) {
        toast.error("Could not load file link from cloud storage.");
        return;
      }
      if (!isSafeFileUrl(resolvedUrl)) {
        toast.error("This document link is not valid. Ask the applicant to upload it again.");
        return;
      }
      if (mode === "newtab") {
        window.open(resolvedUrl, "_blank", "noopener,noreferrer");
      } else {
        setPreviewDoc({ ...doc, resolved_url: resolvedUrl });
      }
    } catch {
      toast.error("Could not load file link.");
    } finally {
      setResolvingDocKey("");
    }
  };

  // Record every view of this application in ApplicationAuditLog
  useEffect(() => {
    if (!application?.id || loggedViewRef.current === application.id) return;
    loggedViewRef.current = application.id;
    base44.functions
      .invoke("logApplicationAudit", {
        applicationId: application.id,
        action: "viewed",
        details: `Opened application detail drawer (${application.reference_number || application.id})`,
      })
      .then(() => {
        qc.invalidateQueries({ queryKey: ["hr-application-audit", application.id] });
      })
      .catch(() => {});
  }, [application?.id]);

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["hr-application-audit", application?.id],
    enabled: Boolean(application?.id),
    queryFn: async () => {
      const list = await base44.entities.ApplicationAuditLog.filter({
        application_id: application.id,
      });
      return (list || []).sort((a, b) =>
        String(b.created_at || b.created_date || "").localeCompare(
          String(a.created_at || a.created_date || "")
        )
      );
    },
  });

  const { data: stageHistory = [], isLoading: historyLoading } = useQuery({
    queryKey: ["hr-application-history", application?.id],
    enabled: Boolean(application?.id),
    queryFn: async () => {
      const list = await base44.entities.ApplicationStageHistory.filter({
        application_id: application.id,
      });
      return (list || []).sort((a, b) =>
        String(b.changed_at || b.created_date || "").localeCompare(
          String(a.changed_at || a.created_date || "")
        )
      );
    },
  });

  const documents = useMemo(() => {
    if (!application) return [];
    const seen = new Set();
    const list = [];

    if (Array.isArray(application.document_entries) && application.document_entries.length > 0) {
      for (const entry of application.document_entries) {
        if (entry?.file_url && !seen.has(entry.file_url)) {
          seen.add(entry.file_url);
          list.push({
            label: entry.label || "Document",
            file_name: entry.file_name || "View file",
            file_url: entry.file_url,
            uploaded_at: entry.uploaded_at || "",
          });
        }
      }
    }

    if (application.cv_file_url && !seen.has(application.cv_file_url)) {
      seen.add(application.cv_file_url);
      list.unshift({
        label: "CV / Resume",
        file_name: "Applicant CV",
        file_url: application.cv_file_url,
        uploaded_at: application.created_at || "",
      });
    }

    if (Array.isArray(application.other_documents)) {
      application.other_documents.forEach((url, idx) => {
        if (url && !seen.has(url)) {
          seen.add(url);
          list.push({
            label: `Supporting Document ${idx + 1}`,
            file_name: `Document ${idx + 1}`,
            file_url: url,
            uploaded_at: "",
          });
        }
      });
    }

    return list;
  }, [application]);

  if (!application) return null;

  const internalNotes = Array.isArray(application.internal_notes)
    ? application.internal_notes
    : [];
  const requestedDocs = Array.isArray(application.requested_documents)
    ? application.requested_documents
    : [];
  const screeningAnswers = Array.isArray(application.screening_answers)
    ? application.screening_answers
    : [];
  const subjects = Array.isArray(application.subjects_can_teach)
    ? application.subjects_can_teach
    : [];
  const sentMessages = Array.isArray(application.sent_messages)
    ? application.sent_messages
    : [];

  const handleAddInternalNote = async (e) => {
    e.preventDefault();
    const text = noteText.trim();
    if (!text) return;
    setSavingNote(true);
    try {
      const nextNotes = [
        {
          id: `note-${Date.now()}`,
          author: currentUser?.full_name || currentUser?.email || "Admin",
          text,
          created_at: new Date().toISOString(),
        },
        ...internalNotes,
      ];
      await base44.entities.Application.update(application.id, {
        internal_notes: nextNotes,
      });
      base44.functions
        .invoke("logApplicationAudit", {
          applicationId: application.id,
          action: "note_added",
          details: "Added internal evaluation note",
        })
        .then(() => qc.invalidateQueries({ queryKey: ["hr-application-audit", application.id] }))
        .catch(() => {});
      setNoteText("");
      toast.success("Internal note saved");
      if (onUpdated) onUpdated();
    } catch {
      toast.error("Could not save note.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleRequestMissingDocument = async (e) => {
    e.preventDefault();
    const name = reqDocName.trim();
    if (!name) return;
    setRequestingDoc(true);
    try {
      const nextRequested = [
        ...requestedDocs,
        {
          id: `req-${Date.now()}`,
          name,
          status: "pending",
          requested_at: new Date().toISOString(),
        },
      ];
      await base44.entities.Application.update(application.id, {
        requested_documents: nextRequested,
      });
      base44.functions
        .invoke("logApplicationAudit", {
          applicationId: application.id,
          action: "document_requested",
          details: `Requested missing document: ${name}`,
        })
        .then(() => qc.invalidateQueries({ queryKey: ["hr-application-audit", application.id] }))
        .catch(() => {});
      setReqDocName("");
      toast.success(`Requested "${name}" — applicant can upload it via their status link`);
      if (onUpdated) onUpdated();
    } catch {
      toast.error("Could not request document.");
    } finally {
      setRequestingDoc(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex justify-end bg-black/50"
        role="dialog"
        aria-modal="true"
        aria-label={`Application details for ${application.applicant_name}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-2xl h-full overflow-y-auto bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] border-l border-[#C3C6D7] dark:border-[#434654] flex flex-col">
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 bg-[#0A52D4] text-white px-5 py-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/80">
                <span style={FONT_MONO}>{application.reference_number}</span>
                {application.email_verified && (
                  <span className="border border-white/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                    Email Verified
                  </span>
                )}
              </div>
              <h2 style={FONT_HEADLINE} className="mt-1 text-[20px] font-bold truncate">
                {application.applicant_name}
              </h2>
              <p className="text-[12px] text-white/85 truncate">
                {vacancy?.title || "Vacancy"} · Applied{" "}
                {formatDateTime(application.created_at || application.created_date)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close detail panel"
              className="h-8 w-8 shrink-0 flex items-center justify-center border border-white/30 text-white hover:bg-white/10 rounded-none"
            >
              ✕
            </button>
          </div>

          {/* Stage & Email Template Action Bar */}
          <div className="border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="drawer-stage-select"
                className="text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]"
              >
                Stage:
              </label>
              <select
                id="drawer-stage-select"
                value={application.stage || "applied"}
                onChange={(e) => onStageChange(application, e.target.value)}
                className="h-9 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[12px] font-semibold rounded-none"
              >
                {STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMessageModal({ open: true, type: "interview" })}
                className="px-2.5 py-1.5 border border-[#0A52D4] bg-[#0A52D4] text-white text-[11px] font-semibold uppercase tracking-wider hover:bg-[#0842B0] rounded-none"
              >
                Interview Invite
              </button>
              <button
                type="button"
                onClick={() => setMessageModal({ open: true, type: "offer" })}
                className="px-2.5 py-1.5 border border-emerald-700 bg-emerald-700 text-white text-[11px] font-semibold uppercase tracking-wider hover:bg-emerald-800 rounded-none"
              >
                Send Offer
              </button>
              <button
                type="button"
                onClick={() => setMessageModal({ open: true, type: "rejection" })}
                className="px-2.5 py-1.5 border border-[#BA1A1A] bg-white dark:bg-[#191B23] text-[#BA1A1A] text-[11px] font-semibold uppercase tracking-wider hover:bg-[#FFDAD6]/40 rounded-none"
              >
                Rejection
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="p-5 space-y-6">
            {/* Scheduled Interview Banner */}
            {application.interview_details?.date && (
              <div className="border border-[#0A52D4]/40 bg-[#0A52D4]/[0.05] p-4 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4]">
                  Scheduled Interview (Visible on Applicant Status Page)
                </p>
                <p className="text-[13px] font-semibold">
                  {application.interview_details.date} at {application.interview_details.time}
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] break-words">
                  Venue / Link: {application.interview_details.location}
                </p>
              </div>
            )}

            {/* Applicant Submitted Details */}
            <section className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7] border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-1.5">
                Submitted Details
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                <div>
                  <dt className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">Email</dt>
                  <dd className="font-medium break-all">
                    <a href={`mailto:${application.email}`} className="text-[#0A52D4] hover:underline">
                      {application.email}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">Phone</dt>
                  <dd className="font-medium">
                    <a href={`tel:${application.phone}`} className="text-[#0A52D4] hover:underline">
                      {application.phone || "—"}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">Qualification</dt>
                  <dd className="font-medium">{application.qualification || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                    Years of Experience
                  </dt>
                  <dd className="font-medium">
                    {application.years_experience ?? "—"}
                    {application.years_experience !== undefined && application.years_experience !== null
                      ? ` ${Number(application.years_experience) === 1 ? "year" : "years"}`
                      : ""}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[11px] text-[#434654] dark:text-[#C3C6D7] mb-1">
                    Subjects Can Teach
                  </dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {subjects.length > 0 ? (
                      subjects.map((sub) => (
                        <span
                          key={sub}
                          className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-2 py-0.5 text-[11px] font-medium"
                        >
                          {sub}
                        </span>
                      ))
                    ) : (
                      <span>—</span>
                    )}
                  </dd>
                </div>
                {application.cover_note && (
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] text-[#434654] dark:text-[#C3C6D7] mb-1">
                      Cover Note
                    </dt>
                    <dd className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] p-3 text-[13px] whitespace-pre-line leading-relaxed">
                      {application.cover_note}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* Documents Viewable in Browser + Request Missing Document */}
            <section className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7] border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-1.5">
                Documents ({documents.length})
              </h3>
              {documents.length === 0 ? (
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  No documents uploaded.
                </p>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                  {documents.map((doc, idx) => (
                    <li
                      key={`${doc.file_url}-${idx}`}
                      className="p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold truncate">{doc.label}</p>
                        <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] truncate">
                          {doc.file_name}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={resolvingDocKey === doc.file_url}
                          onClick={() => handleOpenDoc(doc, "preview")}
                          className="px-2.5 py-1 border border-[#0A52D4] text-[#0A52D4] text-[11px] font-semibold hover:bg-[#0A52D4] hover:text-white disabled:opacity-50 rounded-none"
                        >
                          {resolvingDocKey === doc.file_url ? "Loading..." : "View in Browser"}
                        </button>
                        <button
                          type="button"
                          disabled={resolvingDocKey === doc.file_url}
                          onClick={() => handleOpenDoc(doc, "newtab")}
                          className="px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold hover:border-[#0A52D4] disabled:opacity-50 rounded-none"
                        >
                          Open ↗
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* Request Missing Document */}
              <form onSubmit={handleRequestMissingDocument} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={reqDocName}
                  onChange={(e) => setReqDocName(e.target.value)}
                  placeholder="Request missing document (e.g. TRCN Certificate)..."
                  className="h-9 flex-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[12px] rounded-none"
                />
                <button
                  type="submit"
                  disabled={requestingDoc || !reqDocName.trim()}
                  className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] text-[11px] font-semibold uppercase tracking-wider hover:border-[#0A52D4] hover:text-[#0A52D4] disabled:opacity-50 rounded-none"
                >
                  {requestingDoc ? "Adding..." : "Request Doc"}
                </button>
              </form>

              {requestedDocs.length > 0 && (
                <div className="text-[11px] space-y-1">
                  <p className="font-semibold text-[#434654] dark:text-[#C3C6D7]">
                    Requested from applicant:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {requestedDocs.map((r, i) => (
                      <span
                        key={r.id || i}
                        className={`px-2 py-0.5 border text-[11px] font-medium ${
                          r.status === "uploaded"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : "border-amber-300 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {r.name} ({r.status === "uploaded" ? "Uploaded" : "Pending"})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Screening Answers */}
            {screeningAnswers.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7] border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-1.5">
                  Screening Answers ({screeningAnswers.length})
                </h3>
                <div className="space-y-3">
                  {screeningAnswers.map((qa, idx) => (
                    <div
                      key={`${idx}-${qa.question?.slice(0, 16)}`}
                      className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] p-3"
                    >
                      <p className="text-[12px] font-semibold">
                        {idx + 1}. {qa.question}
                      </p>
                      <p className="mt-1 text-[13px] text-[#191B23] dark:text-[#E1E2ED] whitespace-pre-line">
                        {qa.answer || "—"}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Internal Admin Notes (Never Visible to Applicant) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-1.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
                  Internal Admin Notes ({internalNotes.length})
                </h3>
                <span className="border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-900">
                  Private — Never shown to applicant
                </span>
              </div>

              <form onSubmit={handleAddInternalNote} className="space-y-2">
                <textarea
                  rows={2}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add an internal evaluation note for your team..."
                  className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-2.5 text-[13px] rounded-none"
                />
                <button
                  type="submit"
                  disabled={savingNote || !noteText.trim()}
                  className="px-3.5 py-1.5 border border-[#0A52D4] bg-[#0A52D4] text-white text-[11px] font-semibold uppercase tracking-wider hover:bg-[#0842B0] disabled:opacity-50 rounded-none"
                >
                  {savingNote ? "Saving..." : "Add Internal Note"}
                </button>
              </form>

              {internalNotes.length > 0 && (
                <ul className="space-y-2">
                  {internalNotes.map((n, idx) => (
                    <li
                      key={n.id || idx}
                      className="border-l-2 border-[#0A52D4] bg-[#F4F7FC] dark:bg-[#11131B] px-3 py-2"
                    >
                      <p className="text-[13px] whitespace-pre-line">{n.text}</p>
                      <p className="mt-1 text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                        {n.author || "Admin"} · {formatDateTime(n.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Sent Emails Log */}
            {sentMessages.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7] border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-1.5">
                  Emails Sent ({sentMessages.length})
                </h3>
                <ul className="space-y-1.5 text-[12px]">
                  {sentMessages.map((m, idx) => (
                    <li
                      key={m.id || idx}
                      className="border border-[#C3C6D7] dark:border-[#434654] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-medium truncate">{m.subject}</span>
                      <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                        {formatDateTime(m.sent_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Stage History */}
            <section className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7] border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-1.5">
                Stage History
              </h3>
              {historyLoading ? (
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  Loading stage history...
                </p>
              ) : stageHistory.length === 0 ? (
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  No stage changes recorded yet.
                </p>
              ) : (
                <ol className="space-y-2.5 border-l-2 border-[#C3C6D7] dark:border-[#434654] pl-3.5">
                  {stageHistory.map((h) => (
                    <li key={h.id} className="relative text-[12px]">
                      <span className="absolute -left-[19px] top-1.5 h-2 w-2 bg-[#0A52D4]" />
                      <p className="font-semibold">
                        {h.from_stage ? (
                          <>
                            <span className="uppercase">{h.from_stage}</span> →{" "}
                            <span className="uppercase text-[#0A52D4]">{h.to_stage}</span>
                          </>
                        ) : (
                          <span className="uppercase text-[#0A52D4]">{h.to_stage}</span>
                        )}
                      </p>
                      {h.note && (
                        <p className="text-[#434654] dark:text-[#C3C6D7]">{h.note}</p>
                      )}
                      <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                        {h.changed_by || "System"} · {formatDateTime(h.changed_at || h.created_date)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Access & Audit Log */}
            <section className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7] border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-1.5">
                Access &amp; Audit Log ({auditLogs.length})
              </h3>
              {auditLogs.length === 0 ? (
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  No access events recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#C3C6D7]/60 dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654] text-[12px]">
                  {auditLogs.slice(0, 25).map((log) => (
                    <li key={log.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold uppercase text-[10px] px-1.5 py-0.5 mr-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B]">
                          {log.action?.replace("_", " ")}
                        </span>
                        <span className="text-[#191B23] dark:text-[#E1E2ED]">
                          {log.actor_email || "System"}
                        </span>
                        {log.actor_role === "super_admin_support" && (
                          <span className="ml-1.5 px-1.5 py-0.5 bg-amber-100 text-amber-900 text-[10px] font-semibold uppercase">
                            Support View
                          </span>
                        )}
                        {log.details && (
                          <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                            {log.details}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                        {formatDateTime(log.created_at || log.created_date)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Inline Browser Document Viewer Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
        >
          <div className="w-full max-w-4xl h-[85vh] bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] flex flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-[#C3C6D7] dark:border-[#434654] px-4 py-3">
              <div className="min-w-0">
                <p className="text-[13px] font-bold truncate">{previewDoc.label}</p>
                <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] truncate">
                  {previewDoc.file_name}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.resolved_url || previewDoc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 border border-[#0A52D4] text-[#0A52D4] text-[11px] font-semibold uppercase"
                >
                  Open / Download ↗
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="h-8 w-8 border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center text-sm"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#F4F7FC] dark:bg-[#11131B] overflow-auto flex items-center justify-center p-2">
              {isImageUrl(previewDoc.file_url, previewDoc.file_name) ? (
                <img
                  src={previewDoc.resolved_url || previewDoc.file_url}
                  alt={previewDoc.label}
                  className="max-w-full max-h-full object-contain"
                />
              ) : isPdfUrl(previewDoc.file_url, previewDoc.file_name) ? (
                <iframe
                  src={previewDoc.resolved_url || previewDoc.file_url}
                  title={previewDoc.label}
                  className="w-full h-full border-0 bg-white"
                />
              ) : (
                <div className="max-w-md text-center space-y-3 p-6 bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654]">
                  <p className="text-sm font-semibold">
                    Browser preview is best for PDF and image files.
                  </p>
                  <p className="text-xs text-[#434654] dark:text-[#C3C6D7]">
                    Click below to open or download <strong>{previewDoc.file_name}</strong>.
                  </p>
                  <a
                    href={previewDoc.resolved_url || previewDoc.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider"
                  >
                    Open Document ↗
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Email Template Modal */}
      <ApplicationMessageModal
        open={messageModal.open}
        onClose={() => setMessageModal((prev) => ({ ...prev, open: false }))}
        application={application}
        vacancy={vacancy}
        school={school}
        initialType={messageModal.type}
        onSent={() => {
          qc.invalidateQueries({ queryKey: ["hr-application-history", application.id] });
          if (onUpdated) onUpdated();
        }}
      />
    </>
  );
}