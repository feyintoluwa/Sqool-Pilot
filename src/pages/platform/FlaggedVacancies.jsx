import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { RefreshCw } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import PlatformPage from "@/components/platform/PlatformPage";

const REASON_LABELS = {
  scam_or_fraud: "Suspected scam or fraud",
  misleading_details: "Misleading details",
  expired_or_fake: "Expired or fake position",
  inappropriate_content: "Inappropriate content",
  other: "Other",
};

const STATUS_BADGES = {
  pending: "border-amber-300 bg-amber-50 text-amber-800",
  action_taken: "border-red-300 bg-red-50 text-red-800",
  dismissed: "border-slate-300 bg-slate-100 text-slate-700",
};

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

export default function PlatformFlaggedVacancies() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [notesById, setNotesById] = useState({});

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["platform-flagged-vacancies", statusFilter],
    queryFn: async () => {
      const res = await base44.functions.invoke("platformFlaggedVacancies", {
        action: "list",
        status: statusFilter,
      });
      return res?.data ?? res;
    },
  });

  const moderateMutation = useMutation({
    mutationFn: async ({ reportId, action, reviewNote }) => {
      const res = await base44.functions.invoke("platformFlaggedVacancies", {
        action,
        reportId,
        reviewNote,
      });
      return res?.data ?? res;
    },
    onSuccess: (_, vars) => {
      const label =
        vars.action === "dismiss"
          ? "Report dismissed"
          : vars.action === "unlist_job_board"
          ? "Vacancy removed from public job board"
          : "Vacancy closed and removed from job board";
      toast.success(label);
      qc.invalidateQueries({ queryKey: ["platform-flagged-vacancies"] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.error || "Could not update report.");
    },
  });

  const items = Array.isArray(data?.items) ? data.items : [];
  const counts = data?.counts || { all: 0, pending: 0, action_taken: 0, dismissed: 0 };

  const tabs = [
    { key: "pending", label: `Pending (${counts.pending})` },
    { key: "action_taken", label: `Action Taken (${counts.action_taken})` },
    { key: "dismissed", label: `Dismissed (${counts.dismissed})` },
    { key: "all", label: `All (${counts.all})` },
  ];

  return (
    <PlatformPage
      label="Moderation"
      title="Flagged Vacancies"
      description="Review suspicious job board listings reported by visitors and take action."
      actions={
        <Button
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 text-xs"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      }
    >
      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3 mb-5">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3 py-1.5 text-xs font-semibold border transition-colors ${
              statusFilter === tab.key
                ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                : "border-border bg-background text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="border border-border bg-card p-5 animate-pulse space-y-2">
              <div className="h-4 w-1/3 bg-muted" />
              <div className="h-3 w-2/3 bg-muted/60" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="border border-border bg-card p-6 text-sm text-destructive">
          Could not load flagged listings. Try refreshing.
        </div>
      ) : items.length === 0 ? (
        <div className="border border-border bg-card p-8 text-center">
          <p className="text-sm font-semibold text-foreground">
            No {statusFilter === "all" ? "" : statusFilter.replace("_", " ")} reports
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            When visitors flag a suspicious vacancy on the job board, it will appear here for review.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((report) => {
            const isPending = (report.status || "pending") === "pending";
            const badgeClass =
              STATUS_BADGES[report.status || "pending"] || STATUS_BADGES.pending;
            const liveUrl =
              report.school_slug && report.vacancy_id
                ? `/careers/${report.school_slug}/${report.vacancy_id}`
                : "";

            return (
              <div
                key={report.id}
                className="border border-border bg-card p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`inline-block border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badgeClass}`}
                      >
                        {(report.status || "pending").replace("_", " ")}
                      </span>
                      <span className="inline-block border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-foreground">
                        {REASON_LABELS[report.reason] || report.reason}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Reported {formatDateTime(report.created_at || report.created_date)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-foreground">
                      {report.vacancy_title || "Untitled Vacancy"}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      School:{" "}
                      <span className="font-semibold text-foreground">
                        {report.school_name || report.school_id}
                      </span>{" "}
                      · Vacancy status:{" "}
                      <span className="font-mono uppercase">{report.vacancy_status}</span>
                      {report.vacancy_show_on_job_board ? " · On Job Board" : " · Not on Job Board"}
                    </p>
                  </div>

                  {liveUrl && (
                    <a
                      href={liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 border border-border px-3 py-1.5 text-xs font-semibold text-[#0A52D4] hover:border-[#0A52D4]"
                    >
                      Inspect listing ↗
                    </a>
                  )}
                </div>

                {report.details && (
                  <div className="border-l-2 border-red-400 bg-muted/40 px-3 py-2 text-xs text-foreground whitespace-pre-line">
                    {report.details}
                  </div>
                )}

                {report.reporter_email && (
                  <p className="text-xs text-muted-foreground">
                    Reporter email: <span className="text-foreground">{report.reporter_email}</span>
                  </p>
                )}

                {isPending ? (
                  <div className="border-t border-border pt-3 flex flex-col gap-3">
                    <input
                      type="text"
                      value={notesById[report.id] || ""}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [report.id]: e.target.value }))
                      }
                      placeholder="Optional moderation note..."
                      className="h-9 w-full border border-border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        disabled={moderateMutation.isPending}
                        onClick={() =>
                          moderateMutation.mutate({
                            reportId: report.id,
                            action: "dismiss",
                            reviewNote: notesById[report.id] || "",
                          })
                        }
                      >
                        Dismiss Report
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs border-amber-400 text-amber-800 hover:bg-amber-50"
                        disabled={moderateMutation.isPending}
                        onClick={() =>
                          moderateMutation.mutate({
                            reportId: report.id,
                            action: "unlist_job_board",
                            reviewNote: notesById[report.id] || "",
                          })
                        }
                      >
                        Remove from Job Board
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-8 text-xs"
                        disabled={moderateMutation.isPending}
                        onClick={() =>
                          moderateMutation.mutate({
                            reportId: report.id,
                            action: "close_vacancy",
                            reviewNote: notesById[report.id] || "",
                          })
                        }
                      >
                        Close Vacancy
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="border-t border-border pt-2.5 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Reviewed by <strong className="text-foreground">{report.reviewed_by || "Admin"}</strong>{" "}
                      on {formatDateTime(report.reviewed_at)}
                    </span>
                    {report.review_note && (
                      <span className="italic text-foreground">“{report.review_note}”</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PlatformPage>
  );
}
