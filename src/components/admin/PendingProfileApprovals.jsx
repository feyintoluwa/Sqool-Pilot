import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { Loader2 } from "@/lib/icons";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const FIELD_LABELS = {
  full_name: "Full Name",
  email: "Email",
  phone: "Phone Number",
  address: "Home Address",
  emergency_contacts: "Emergency Contacts",
};

function formatFieldValue(field, val) {
  if (field === "emergency_contacts") {
    if (!Array.isArray(val) || val.length === 0) return "None";
    return val
      .map((c) => [c.name, c.relationship ? `(${c.relationship})` : "", c.phone].filter(Boolean).join(" "))
      .join(" · ");
  }
  return String(val || "").trim() || "—";
}

export default function PendingProfileApprovals({ schoolId, teacherId }) {
  const qc = useQueryClient();
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState("");

  const { data: requests = [] } = useQuery({
    queryKey: ["pending-profile-approvals", schoolId, teacherId || "all"],
    queryFn: async () => {
      const res = await base44.functions.invoke("teacherProfileChangeRequest", {
        action: "list_pending",
        school_id: schoolId,
        ...(teacherId ? { teacher_id: teacherId } : {}),
      });
      const out = res?.data || res || {};
      return Array.isArray(out.requests) ? out.requests : [];
    },
    enabled: !!schoolId,
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ requestId, decision, note }) => {
      const res = await base44.functions.invoke("teacherProfileChangeRequest", {
        action: "review",
        request_id: requestId,
        decision,
        review_note: note || "",
      });
      const out = res?.data || res || {};
      if (out.error) throw new Error(out.error);
      return out;
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.decision === "approve"
          ? "Staff profile changes approved and applied"
          : "Profile change request declined"
      );
      setRejectingId(null);
      setRejectNote("");
      qc.invalidateQueries({ queryKey: ["pending-profile-approvals"] });
      qc.invalidateQueries({ queryKey: ["teachers"] });
      qc.invalidateQueries({ queryKey: ["teacher-profile"] });
      qc.invalidateQueries({ queryKey: ["teacher-profile-change-status"] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.error || err?.message || "Could not process review.");
    },
  });

  if (!requests || requests.length === 0) return null;

  return (
    <section
      style={FONT_BODY}
      className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#D97706] px-4 lg:px-5 py-4 flex flex-col gap-3 rounded-none"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-[#FEF3C7] text-[#78350F] border border-[#D97706]/40 flex items-center justify-center rounded-none shrink-0">
            <Icon name="manage_accounts" style={{ fontSize: "17px" }} />
          </div>
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#78350F] dark:text-amber-200">
            STAFF PROFILE EDIT APPROVALS
          </span>
        </div>
        <span
          style={FONT_MONO}
          className="px-2 py-0.5 bg-[#FEF3C7] text-[#78350F] text-[11px] font-semibold rounded-none"
        >
          {requests.length} pending
        </span>
      </div>

      <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
        {requests.map((req) => {
          const fields = Array.isArray(req.changed_fields) ? req.changed_fields : [];
          const isRejecting = rejectingId === req.id;
          return (
            <div key={req.id} className="p-3.5 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {req.teacher_name || "Staff member"}
                  </p>
                  {req.reason && (
                    <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                      Note: &ldquo;{req.reason}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate({ requestId: req.id, decision: "approve" })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#15803D] text-white text-[12px] font-semibold rounded-none hover:bg-[#14532D] disabled:opacity-60"
                  >
                    {reviewMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Icon name="check" style={{ fontSize: "15px" }} />
                    )}
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={reviewMutation.isPending}
                    onClick={() => {
                      setRejectingId(isRejecting ? null : req.id);
                      setRejectNote("");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#BA1A1A]/50 bg-white dark:bg-[#191B23] text-[#BA1A1A] dark:text-[#FFB4AB] text-[12px] font-semibold rounded-none hover:bg-[#FFDAD6]/30"
                  >
                    <Icon name="close" style={{ fontSize: "15px" }} />
                    <span>Decline</span>
                  </button>
                </div>
              </div>

              {/* Field-by-field diff */}
              <div className="bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                {fields.map((field) => (
                  <div key={field} className="px-3 py-2 text-[12px] grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3">
                    <span className="font-semibold uppercase text-[10px] tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7] self-center">
                      {FIELD_LABELS[field] || field}
                    </span>
                    <span className="text-[#737686] line-through break-words">
                      {formatFieldValue(field, req.current_values?.[field])}
                    </span>
                    <span className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF] break-words">
                      {formatFieldValue(field, req.requested_changes?.[field])}
                    </span>
                  </div>
                ))}
              </div>

              {isRejecting && (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Optional reason for declining…"
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    className="flex-1 min-h-[36px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2.5 py-1.5 text-[13px] rounded-none focus:border-[#BA1A1A] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={reviewMutation.isPending}
                    onClick={() =>
                      reviewMutation.mutate({
                        requestId: req.id,
                        decision: "reject",
                        note: rejectNote,
                      })
                    }
                    className="px-3 py-1.5 bg-[#BA1A1A] text-white text-[12px] font-semibold rounded-none hover:bg-[#93000A] shrink-0"
                  >
                    Confirm decline
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
