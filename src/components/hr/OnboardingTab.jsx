import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import ArchiveRecordDialog from "@/components/admin/ArchiveRecordDialog";
import { base44 } from "@/api/base44Client";
import { isSafeFileUrl } from "@/lib/safeFileUrl";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const STATUS_BADGE = {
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

export default function OnboardingTab({
  school,
  checklistItems,
  checklistLoading,
  currentUser,
}) {
  const qc = useQueryClient();
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [expandedStaffId, setExpandedStaffId] = useState(null);
  const [openingKey, setOpeningKey] = useState("");
  const [archiveDoc, setArchiveDoc] = useState(null);

  const handleViewFile = async (fileKeyOrUrl) => {
    if (!fileKeyOrUrl) return;
    if (!String(fileKeyOrUrl).startsWith("r2/")) {
      if (!isSafeFileUrl(fileKeyOrUrl)) {
        toast.error("This document link is not valid.");
        return;
      }
      window.open(fileKeyOrUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setOpeningKey(fileKeyOrUrl);
    try {
      const res = await base44.functions.invoke("hrMediaViewUrl", { keys: [fileKeyOrUrl] });
      const url = res?.data?.urls?.[fileKeyOrUrl] || res?.urls?.[fileKeyOrUrl];
      if (!url) throw new Error("No URL returned");
      if (!isSafeFileUrl(url)) throw new Error("Unsafe URL");
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Could not open file from cloud storage.");
    } finally {
      setOpeningKey("");
    }
  };

  const { data: teachers = [] } = useQuery({
    queryKey: ["hr-onboarding-teachers", school?.id],
    enabled: Boolean(school?.id),
    queryFn: () => base44.entities.Teacher.filter({ school_id: school.id }),
  });

  const teacherById = useMemo(() => {
    const map = {};
    for (const t of teachers || []) map[t.id] = t;
    return map;
  }, [teachers]);

  const groupedByStaff = useMemo(() => {
    const groups = new Map();
    for (const item of (checklistItems || []).filter((i) => !i.is_archived)) {
      const staffId = item.staff_id || "unknown";
      if (!groups.has(staffId)) {
        groups.set(staffId, {
          staffId,
          teacher: teacherById[staffId] || null,
          items: [],
        });
      }
      groups.get(staffId).items.push(item);
    }

    return Array.from(groups.values()).map((g) => {
      const total = g.items.length;
      const approved = g.items.filter((i) => i.status === "approved").length;
      const submitted = g.items.filter((i) => i.status === "submitted").length;
      const rejected = g.items.filter((i) => i.status === "rejected").length;
      const pending = total - approved - submitted - rejected;
      const percent = total > 0 ? Math.round((approved / total) * 100) : 0;
      return { ...g, total, approved, submitted, rejected, pending, percent };
    });
  }, [checklistItems, teacherById]);

  const reviewMutation = useMutation({
    mutationFn: async ({ itemId, status, reviewNote }) => {
      const reviewer = currentUser?.full_name || currentUser?.email || "Admin";
      return base44.entities.OnboardingChecklistItem.update(itemId, {
        status,
        review_note: reviewNote || "",
        reviewed_by: reviewer,
        reviewed_at: new Date().toISOString(),
      });
    },
    onSuccess: (_, vars) => {
      toast.success(
        vars.status === "approved"
          ? "Onboarding item approved"
          : "Onboarding item rejected — teacher will be prompted to resubmit"
      );
      setRejectingId(null);
      setRejectNote("");
      qc.invalidateQueries({ queryKey: ["hr-onboarding", school?.id] });
    },
    onError: () => toast.error("Could not update onboarding item."),
  });

  return (
    <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            NEW HIRE CHECKLISTS
          </span>
          <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
            Staff Onboarding ({groupedByStaff.length}{" "}
            {groupedByStaff.length === 1 ? "hire" : "hires"})
          </h2>
          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
            Track onboarding document submissions from newly hired teachers and approve or reject each item.
          </p>
        </div>

        <Link
          to="/admin/settings#onboarding-checklist"
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4] hover:text-[#0A52D4] rounded-none"
        >
          Edit Default Checklist in Settings
        </Link>
      </div>

      {checklistLoading ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Loading onboarding checklists...
        </div>
      ) : groupedByStaff.length === 0 ? (
        <div className="border border-[#C3C6D7] dark:border-[#434654] py-10 px-4 text-center">
          <p className="text-[15px] font-semibold">No onboarding checklists yet</p>
          <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
            When you mark an applicant as Hired in the Applications pipeline, their teacher profile and onboarding checklist will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByStaff.map((group) => {
            const isExpanded =
              expandedStaffId === null ? true : expandedStaffId === group.staffId;
            const teacherName = group.teacher?.full_name || `Staff #${group.staffId.slice(0, 8)}`;

            return (
              <div
                key={group.staffId}
                className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC]/40 dark:bg-[#11131B]/40"
              >
                {/* New Hire Summary Header */}
                <div className="bg-white dark:bg-[#1D1F27] p-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#C3C6D7] dark:border-[#434654]">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                        {teacherName}
                      </h3>
                      {group.teacher?.id && (
                        <Link
                          to={`/admin/teachers/${group.teacher.id}`}
                          className="text-[11px] font-semibold text-[#0A52D4] hover:underline"
                        >
                          Staff profile ↗
                        </Link>
                      )}
                    </div>
                    <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                      {[group.teacher?.email, group.teacher?.subject, group.teacher?.qualification]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="min-w-[160px]">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold">
                          {group.approved}/{group.total} Approved
                        </span>
                        <span style={FONT_MONO} className="font-bold text-[#0A52D4]">
                          {group.percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#C3C6D7]/50 dark:bg-[#434654]">
                        <div
                          className="h-full bg-[#0A52D4] transition-all"
                          style={{ width: `${group.percent}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                        {group.submitted} awaiting review · {group.pending} pending
                        {group.rejected > 0 ? ` · ${group.rejected} rejected` : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedStaffId((prev) =>
                          prev === group.staffId ? "__none__" : group.staffId
                        )
                      }
                      className="px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold rounded-none"
                    >
                      {isExpanded ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                {/* Checklist Items */}
                {isExpanded && (
                  <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                    {group.items.map((item) => {
                      const status = item.status || "pending";
                      const badge = STATUS_BADGE[status] || STATUS_BADGE.pending;
                      const isRejecting = rejectingId === item.id;

                      return (
                        <li
                          key={item.id}
                          className="p-3.5 bg-white/80 dark:bg-[#1D1F27]/80 flex flex-col gap-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-semibold">
                                  {item.item_name}
                                </span>
                                <span
                                  style={FONT_MONO}
                                  className={`px-2 py-0.5 border text-[10px] font-semibold uppercase ${badge}`}
                                >
                                  {status}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                                Due: {formatDate(item.due_date)}
                                {item.submitted_at
                                  ? ` · Submitted ${formatDate(item.submitted_at)}`
                                  : ""}
                              </p>
                              {item.submission_note && (
                                <p className="mt-1.5 border-l-2 border-[#0A52D4] bg-[#F4F7FC] dark:bg-[#11131B] px-2.5 py-1.5 text-[12px] whitespace-pre-line">
                                  {item.submission_note}
                                </p>
                              )}
                              {item.review_note && status === "rejected" && (
                                <p className="mt-1 text-[11px] text-red-700">
                                  Rejection note: {item.review_note}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {item.file_url && (
                                <button
                                  type="button"
                                  disabled={openingKey === item.file_url}
                                  onClick={() => handleViewFile(item.file_url)}
                                  className="px-2.5 py-1 border border-[#0A52D4] text-[#0A52D4] text-[11px] font-semibold hover:bg-[#0A52D4] hover:text-white disabled:opacity-50 rounded-none"
                                >
                                  {openingKey === item.file_url ? "Opening..." : "View File ↗"}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setArchiveDoc(item)}
                                className="px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7] text-[11px] font-semibold hover:border-[#0A52D4] hover:text-[#0A52D4] rounded-none"
                              >
                                Archive
                              </button>

                              {status !== "approved" && (
                                <button
                                  type="button"
                                  disabled={reviewMutation.isPending}
                                  onClick={() =>
                                    reviewMutation.mutate({
                                      itemId: item.id,
                                      status: "approved",
                                      reviewNote: "",
                                    })
                                  }
                                  className="px-2.5 py-1 border border-emerald-700 bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 disabled:opacity-50 rounded-none"
                                >
                                  Approve
                                </button>
                              )}

                              {status !== "rejected" && status !== "pending" && (
                                <button
                                  type="button"
                                  disabled={reviewMutation.isPending}
                                  onClick={() => {
                                    setRejectingId(item.id);
                                    setRejectNote(item.review_note || "");
                                  }}
                                  className="px-2.5 py-1 border border-[#BA1A1A] text-[#BA1A1A] text-[11px] font-semibold hover:bg-[#FFDAD6]/40 disabled:opacity-50 rounded-none"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Optional Rejection Note Box */}
                          {isRejecting && (
                            <div className="flex flex-col sm:flex-row gap-2 pt-1 border-t border-[#C3C6D7]/60 dark:border-[#434654]">
                              <input
                                type="text"
                                value={rejectNote}
                                onChange={(e) => setRejectNote(e.target.value)}
                                placeholder="Reason for rejection (shown to teacher so they can fix & resubmit)..."
                                className="h-8 flex-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2.5 text-[12px] rounded-none"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={reviewMutation.isPending}
                                  onClick={() =>
                                    reviewMutation.mutate({
                                      itemId: item.id,
                                      status: "rejected",
                                      reviewNote: rejectNote.trim(),
                                    })
                                  }
                                  className="px-3 py-1 bg-[#BA1A1A] text-white text-[11px] font-semibold rounded-none"
                                >
                                  Confirm Reject
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingId(null);
                                    setRejectNote("");
                                  }}
                                  className="px-2.5 py-1 border border-[#C3C6D7] text-[11px] font-semibold rounded-none"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
      <ArchiveRecordDialog
        open={!!archiveDoc}
        onClose={() => setArchiveDoc(null)}
        schoolId={school?.id}
        recordType="document"
        recordIds={archiveDoc ? [archiveDoc.id] : []}
        recordLabel={archiveDoc?.item_name}
        onArchived={() => {
          qc.invalidateQueries({ queryKey: ["hr-onboarding-items"] });
          qc.invalidateQueries({ queryKey: ["onboarding-items"] });
          qc.invalidateQueries({ queryKey: ["school-archive"] });
        }}
      />
    </section>
  );
}