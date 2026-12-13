import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import { Container, Eyebrow } from "@/components/landing/primitives";
import useDocumentMeta from "@/hooks/useDocumentMeta";
import {
  ACCEPTED_DOC_TYPES,
  getSchoolInitials,
  uploadPublicApplicationFile,
} from "@/lib/publicCareersApi";

const STAGE_ORDER = ["applied", "shortlisted", "interview", "offer", "hired"];

const STAGE_STYLES = {
  applied: "border-[#0A52D4]/40 bg-[#0A52D4]/10 text-[#0A52D4]",
  shortlisted: "border-indigo-300 bg-indigo-50 text-indigo-800",
  interview: "border-amber-300 bg-amber-50 text-amber-800",
  offer: "border-teal-300 bg-teal-50 text-teal-800",
  hired: "border-emerald-300 bg-emerald-50 text-emerald-800",
  rejected: "border-slate-300 bg-slate-100 text-slate-700",
};

function formatDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function ApplicationStatus() {
  const { token } = useParams();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [uploadingId, setUploadingId] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingData, setDeletingData] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useDocumentMeta(
    statusData
      ? `Application ${statusData.reference_number} — ${statusData.school_name}`
      : "Application Status — Sqool Pilot",
    "Check your school job application progress and upload requested documents."
  );

  const loadStatus = useCallback(async () => {
    if (!token) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const res = await base44.functions.invoke("publicApplicationStatus", {
        action: "get",
        token,
      });
      const data = res?.data ?? res;
      if (data?.not_found) {
        setNotFound(true);
        setStatusData(null);
      } else {
        setStatusData(data);
      }
    } catch (err) {
      if (err?.response?.status === 404 || err?.response?.data?.not_found) {
        setNotFound(true);
      } else {
        setError("Could not load your application status. Check your connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleUploadRequestedDoc = async (docItem, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError("");
    setUploadSuccess("");
    setUploadingId(docItem.id);
    try {
      const uploaded = await uploadPublicApplicationFile({
        file,
        statusToken: token,
      });
      const res = await base44.functions.invoke("publicApplicationStatus", {
        action: "attach_document",
        token,
        requested_id: docItem.id,
        document_name: docItem.name,
        file_url: uploaded.file_url,
        file_name: uploaded.file_name || file.name,
      });
      const updated = res?.data ?? res;
      setStatusData(updated);
      setUploadSuccess(`Uploaded "${docItem.name}" successfully.`);
    } catch (err) {
      setUploadError(
        err?.response?.data?.error ||
          err?.message ||
          "Could not upload document. Please try again."
      );
    } finally {
      setUploadingId("");
      e.target.value = "";
    }
  };

  const handleDeleteMyData = async () => {
    setDeleteError("");
    setDeletingData(true);
    try {
      const res = await base44.functions.invoke("publicApplicationStatus", {
        action: "request_deletion",
        token,
      });
      const data = res?.data ?? res;
      setStatusData((prev) => ({
        ...prev,
        ...data,
        anonymized: true,
      }));
      setConfirmDeleteOpen(false);
    } catch (err) {
      setDeleteError(
        err?.response?.data?.error ||
          err?.message ||
          "Could not process your deletion request. Please try again."
      );
    } finally {
      setDeletingData(false);
    }
  };

  const currentStageIndex = statusData ? STAGE_ORDER.indexOf(statusData.stage) : -1;
  const requestedDocs = Array.isArray(statusData?.requested_documents)
    ? statusData.requested_documents
    : [];
  const pendingRequestedCount = requestedDocs.filter((d) => d.status !== "uploaded").length;
  const uploadedDocs = Array.isArray(statusData?.uploaded_documents)
    ? statusData.uploaded_documents
    : [];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <LandingNav />
      <main className="flex-1">
        {loading ? (
          <section className="py-12 sm:py-16">
            <Container>
              <div className="max-w-2xl mx-auto border border-border bg-surface p-6 animate-pulse space-y-4">
                <div className="h-4 w-32 bg-border/50" />
                <div className="h-7 w-2/3 bg-border/60" />
                <div className="h-4 w-1/2 bg-border/40" />
                <div className="h-24 w-full bg-border/30" />
              </div>
            </Container>
          </section>
        ) : notFound ? (
          <section className="py-16 sm:py-24">
            <Container>
              <div className="max-w-lg mx-auto border border-border bg-surface p-6 sm:p-8">
                <Eyebrow className="mb-3">Application Status</Eyebrow>
                <h1 className="text-xl font-semibold text-ink sm:text-2xl">
                  Status link not found
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  This private application status link is invalid or could not be found. Please use the exact link emailed to you when you applied.
                </p>
                <Link
                  to="/jobs"
                  className="mt-5 inline-flex items-center border border-[#0A52D4] bg-[#0A52D4] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
                >
                  Browse open jobs
                </Link>
              </div>
            </Container>
          </section>
        ) : error ? (
          <section className="py-16 sm:py-24">
            <Container>
              <div className="max-w-lg mx-auto border border-border bg-surface p-6 sm:p-8">
                <p className="text-sm font-medium text-ink">{error}</p>
                <button
                  type="button"
                  onClick={loadStatus}
                  className="mt-4 inline-flex items-center border border-[#0A52D4] bg-[#0A52D4] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
                >
                  Try again
                </button>
              </div>
            </Container>
          </section>
        ) : statusData?.anonymized ? (
          <section className="py-16 sm:py-24">
            <Container>
              <div className="max-w-lg mx-auto border border-border bg-surface p-6 sm:p-8 space-y-3">
                <Eyebrow>Data Erased</Eyebrow>
                <h1 className="text-xl font-semibold text-ink sm:text-2xl">
                  Your application data has been deleted
                </h1>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Personal details, documents, and answers for application{" "}
                  <strong className="text-ink">{statusData.reference_number}</strong> have been
                  permanently anonymized and removed.
                </p>
                <Link
                  to="/jobs"
                  className="mt-2 inline-flex items-center border border-[#0A52D4] bg-[#0A52D4] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
                >
                  Browse open jobs
                </Link>
              </div>
            </Container>
          </section>
        ) : (
          <section className="py-10 sm:py-14">
            <Container>
              <div className="max-w-3xl mx-auto space-y-6">
                {/* Summary Header Card */}
                <div className="border border-border bg-background p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {statusData.school_logo_url ? (
                        <img
                          src={statusData.school_logo_url}
                          alt={`${statusData.school_name} logo`}
                          className="h-12 w-12 shrink-0 object-contain border border-border bg-white p-1"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center bg-[#0A52D4] text-sm font-bold text-white">
                          {getSchoolInitials(statusData.school_name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="label-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                          Application Status
                        </p>
                        <h1 className="mt-0.5 text-xl sm:text-2xl font-semibold text-ink leading-snug">
                          {statusData.vacancy_title}
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {statusData.school_slug ? (
                            <Link
                              to={`/careers/${statusData.school_slug}`}
                              className="font-medium text-ink hover:text-[#0A52D4] hover:underline"
                            >
                              {statusData.school_name}
                            </Link>
                          ) : (
                            statusData.school_name
                          )}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-block shrink-0 border px-3 py-1 label-mono text-xs font-semibold uppercase tracking-wider ${
                        STAGE_STYLES[statusData.stage] || STAGE_STYLES.applied
                      }`}
                    >
                      {statusData.stage_label || statusData.stage}
                    </span>
                  </div>

                  <dl className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-border pt-4 text-xs">
                    <div>
                      <dt className="uppercase tracking-wider text-muted-foreground text-[10px]">
                        Reference Number
                      </dt>
                      <dd className="mt-1 label-mono font-bold text-ink">
                        {statusData.reference_number}
                      </dd>
                    </div>
                    <div>
                      <dt className="uppercase tracking-wider text-muted-foreground text-[10px]">
                        Applicant
                      </dt>
                      <dd className="mt-1 font-medium text-ink">
                        {statusData.applicant_name}
                      </dd>
                    </div>
                    <div>
                      <dt className="uppercase tracking-wider text-muted-foreground text-[10px]">
                        Submitted
                      </dt>
                      <dd className="mt-1 font-medium text-ink">
                        {formatDateTime(statusData.created_at) || "—"}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Scheduled Interview Details */}
                {statusData.interview_details && (
                  <div className="border border-[#0A52D4]/40 bg-[#0A52D4]/[0.04] p-5 sm:p-6 space-y-3">
                    <div>
                      <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4]">
                        Interview Scheduled
                      </p>
                      <h2 className="mt-0.5 text-base font-semibold text-ink">
                        Your Interview Details
                      </h2>
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#0A52D4]/20 pt-3.5 text-xs">
                      <div>
                        <dt className="uppercase tracking-wider text-muted-foreground text-[10px]">
                          Date
                        </dt>
                        <dd className="mt-1 font-semibold text-ink">
                          {statusData.interview_details.date
                            ? formatDateTime(`${statusData.interview_details.date}T00:00:00`)
                            : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="uppercase tracking-wider text-muted-foreground text-[10px]">
                          Time
                        </dt>
                        <dd className="mt-1 font-semibold text-ink">
                          {statusData.interview_details.time || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="uppercase tracking-wider text-muted-foreground text-[10px]">
                          Venue / Link
                        </dt>
                        <dd className="mt-1 font-semibold text-ink break-words">
                          {/^https?:\/\//i.test(statusData.interview_details.location || "") ? (
                            <a
                              href={statusData.interview_details.location}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0A52D4] hover:underline"
                            >
                              Join Interview Link ↗
                            </a>
                          ) : (
                            statusData.interview_details.location || "—"
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}

                {/* Missing / Requested Documents Section */}
                {requestedDocs.length > 0 && (
                  <div className="border border-amber-300 bg-amber-50/60 p-5 sm:p-6 space-y-4">
                    <div>
                      <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-amber-900">
                        Action Requested by School
                      </p>
                      <h2 className="mt-0.5 text-base font-semibold text-amber-950">
                        {pendingRequestedCount > 0
                          ? `Please upload ${pendingRequestedCount} requested ${
                              pendingRequestedCount === 1 ? "document" : "documents"
                            }`
                          : "All requested documents uploaded"}
                      </h2>
                      <p className="mt-1 text-xs text-amber-900/90">
                        Accepted formats: PDF, DOCX, JPG, or PNG only (max 5 MB per file).
                      </p>
                    </div>

                    {uploadError && (
                      <p className="border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                        {uploadError}
                      </p>
                    )}
                    {uploadSuccess && (
                      <p className="border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                        {uploadSuccess}
                      </p>
                    )}

                    <ul className="space-y-2.5">
                      {requestedDocs.map((doc) => {
                        const isUploaded = doc.status === "uploaded";
                        const isUploading = uploadingId === doc.id;
                        return (
                          <li
                            key={doc.id}
                            className="border border-border bg-background p-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink">{doc.name}</p>
                              <p className="text-xs text-muted-foreground truncate">
                                {isUploaded
                                  ? `Uploaded: ${doc.file_name || "Document"}${
                                      doc.uploaded_at
                                        ? ` on ${formatDateTime(doc.uploaded_at)}`
                                        : ""
                                    }`
                                  : "Pending upload"}
                              </p>
                            </div>
                            {isUploaded ? (
                              <span className="inline-block shrink-0 border border-emerald-300 bg-emerald-50 px-2.5 py-1 label-mono text-[11px] font-semibold uppercase text-emerald-800">
                                Uploaded
                              </span>
                            ) : (
                              <label className="shrink-0 inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] cursor-pointer">
                                <span>{isUploading ? "Uploading..." : "Upload Document"}</span>
                                <input
                                  type="file"
                                  accept={ACCEPTED_DOC_TYPES}
                                  disabled={isUploading}
                                  onChange={(e) => handleUploadRequestedDoc(doc, e)}
                                  className="sr-only"
                                />
                              </label>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Simple Stage Progress & Timeline */}
                <div className="border border-border bg-background p-5 sm:p-6 space-y-5">
                  <div>
                    <p className="label-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      Progress
                    </p>
                    <h2 className="mt-0.5 text-base font-semibold text-ink">
                      Application Timeline
                    </h2>
                  </div>

                  {/* Step Indicator */}
                  {statusData.stage !== "rejected" && (
                    <div className="grid grid-cols-5 gap-1.5">
                      {STAGE_ORDER.map((stageKey, idx) => {
                        const reached = currentStageIndex >= idx;
                        return (
                          <div key={stageKey} className="space-y-1.5">
                            <div
                              className={`h-1.5 w-full ${
                                reached ? "bg-[#0A52D4]" : "bg-border"
                              }`}
                            />
                            <p
                              className={`text-[10px] uppercase tracking-wider truncate ${
                                reached ? "font-semibold text-ink" : "text-muted-foreground"
                              }`}
                            >
                              {stageKey}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Chronological Updates (Sanitized — no internal admin notes) */}
                  <ol className="space-y-3 border-l-2 border-border pl-4">
                    {(statusData.timeline || []).map((entry, idx) => (
                      <li key={`${entry.stage}-${idx}`} className="relative">
                        <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 bg-[#0A52D4]" />
                        <p className="text-sm font-semibold text-ink">{entry.label}</p>
                        {entry.timestamp && (
                          <p className="text-xs text-muted-foreground">
                            {formatDateTime(entry.timestamp)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Submitted Documents */}
                {uploadedDocs.length > 0 && (
                  <div className="border border-border bg-background p-5 sm:p-6">
                    <p className="label-mono text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
                      Submitted Documents ({uploadedDocs.length})
                    </p>
                    <ul className="divide-y divide-border">
                      {uploadedDocs.map((doc, idx) => (
                        <li
                          key={`${doc.label}-${idx}`}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="font-medium text-ink">{doc.label}</span>
                          <span className="text-muted-foreground truncate max-w-[220px]">
                            {doc.file_name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {/* Applicant Data Deletion Request */}
                <div className="border border-border bg-surface p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-ink">
                        Your Privacy &amp; Data Rights
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        You may withdraw your application and erase your personal data at any time.
                      </p>
                    </div>
                    {!confirmDeleteOpen && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="text-xs font-semibold text-red-700 hover:underline"
                      >
                        Request deletion of my data
                      </button>
                    )}
                  </div>

                  {confirmDeleteOpen && (
                    <div className="border border-red-300 bg-red-50/70 p-4 space-y-3">
                      <p className="text-xs text-red-950 leading-relaxed">
                        <strong>Confirm permanent deletion:</strong> This will immediately erase
                        your name, contact details, CV, uploaded documents, and screening answers
                        from this application. This cannot be undone.
                      </p>
                      {deleteError && (
                        <p className="text-xs font-medium text-red-700">{deleteError}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={deletingData}
                          onClick={handleDeleteMyData}
                          className="border border-red-700 bg-red-700 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-red-800 disabled:opacity-60"
                        >
                          {deletingData ? "Deleting..." : "Yes, Delete My Data"}
                        </button>
                        <button
                          type="button"
                          disabled={deletingData}
                          onClick={() => setConfirmDeleteOpen(false)}
                          className="border border-border-strong bg-background px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Container>
          </section>
        )}
      </main>
      <LandingFooter />
    </div>
  );
}
