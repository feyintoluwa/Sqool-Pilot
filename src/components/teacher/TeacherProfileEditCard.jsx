import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";
import { Loader2 } from "@/lib/icons";
import { upperName } from "@/lib/nameCase";
import { formatNigerianPhone } from "@/lib/phone";
import EmailInput from "@/components/shared/EmailInput";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";

function formatContactsSummary(contacts) {
  if (!Array.isArray(contacts) || contacts.length === 0) return "—";
  return contacts
    .map((c) => [c.name, c.relationship ? `(${c.relationship})` : "", c.phone].filter(Boolean).join(" "))
    .join(" · ");
}

export default function TeacherProfileEditCard({ teacherId, subject, status }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState("");
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    address: "",
    emergency_contacts: [],
  });

  const { data, isLoading } = useQuery({
    queryKey: ["teacher-profile-change-status", teacherId],
    queryFn: async () => {
      const res = await base44.functions.invoke("teacherProfileChangeRequest", {
        action: "my_status",
        teacher_id: teacherId || undefined,
      });
      return res?.data || res || { teacher: null, requests: [] };
    },
  });

  const profile = data?.teacher || null;
  const requests = Array.isArray(data?.requests) ? data.requests : [];
  const pendingReq = requests.find((r) => r.status === "pending") || null;
  const latestResolved = !pendingReq ? requests[0] || null : null;

  useEffect(() => {
    if (!profile || editing) return;
    setForm({
      full_name: profile.full_name || "",
      email: profile.email || "",
      phone: profile.phone || "",
      address: profile.address || "",
      emergency_contacts:
        Array.isArray(profile.emergency_contacts) && profile.emergency_contacts.length > 0
          ? profile.emergency_contacts.map((c) => ({ ...c }))
          : [],
    });
  }, [profile, editing]);

  const startEditing = () => {
    const source = pendingReq?.requested_changes || profile || {};
    setForm({
      full_name: source.full_name || "",
      email: source.email || "",
      phone: source.phone || "",
      address: source.address || "",
      emergency_contacts:
        Array.isArray(source.emergency_contacts) && source.emergency_contacts.length > 0
          ? source.emergency_contacts.map((c) => ({ ...c }))
          : [{ id: `ec-${Date.now()}`, name: "", relationship: "", phone: "", is_primary: true }],
    });
    setReason(pendingReq?.reason || "");
    setEditing(true);
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      const res = await base44.functions.invoke("teacherProfileChangeRequest", {
        action: "submit",
        teacher_id: profile?.id || teacherId,
        changes: form,
        reason,
      });
      const out = res?.data || res || {};
      if (out.error) throw new Error(out.error);
      return out;
    },
    onSuccess: () => {
      toast.success("Profile update submitted for admin approval");
      setEditing(false);
      setReason("");
      qc.invalidateQueries({ queryKey: ["teacher-profile-change-status"] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.error || err?.message || "Could not submit profile update.");
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: async (requestId) => {
      const res = await base44.functions.invoke("teacherProfileChangeRequest", {
        action: "withdraw",
        teacher_id: profile?.id || teacherId,
        request_id: requestId,
      });
      const out = res?.data || res || {};
      if (out.error) throw new Error(out.error);
      return out;
    },
    onSuccess: () => {
      toast.info("Pending profile change request withdrawn");
      qc.invalidateQueries({ queryKey: ["teacher-profile-change-status"] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.error || err?.message || "Could not withdraw request.");
    },
  });

  const addContactRow = () => {
    setForm((f) => ({
      ...f,
      emergency_contacts: [
        ...f.emergency_contacts,
        {
          id: `ec-${Date.now()}`,
          name: "",
          relationship: "",
          phone: "",
          is_primary: f.emergency_contacts.length === 0,
        },
      ],
    }));
  };

  const updateContact = (idx, key, val) => {
    setForm((f) => ({
      ...f,
      emergency_contacts: f.emergency_contacts.map((c, i) =>
        i === idx ? { ...c, [key]: val } : c
      ),
    }));
  };

  const removeContact = (idx) => {
    setForm((f) => ({
      ...f,
      emergency_contacts: f.emergency_contacts.filter((_, i) => i !== idx),
    }));
  };

  if (isLoading) {
    return (
      <section className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 rounded-none animate-pulse">
        <div className="h-5 w-40 bg-[#E7E7F2] dark:bg-[#282A32] mb-3" />
        <div className="h-24 bg-[#F3F3FE] dark:bg-[#191B23]" />
      </section>
    );
  }

  if (!profile) return null;

  return (
    <section
      style={FONT_BODY}
      className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] rounded-none overflow-hidden"
    >
      <div className="px-4 py-3 bg-[#F3F3FE] dark:bg-[#191B23] border-b border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 bg-[#0A52D4] text-white flex items-center justify-center rounded-none shrink-0">
            <Icon name="person" style={{ fontSize: "20px" }} />
          </div>
          <div className="min-w-0">
            <h3
              style={FONT_HEADLINE}
              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
            >
              My Profile
            </h3>
            <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
              Profile edits take effect once approved by a School Admin
            </p>
          </div>
        </div>

        {!editing && (
          <button
            type="button"
            onClick={startEditing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="edit" style={{ fontSize: "16px" }} />
            <span>{pendingReq ? "Edit request" : "Edit profile"}</span>
          </button>
        )}
      </div>

      {/* Pending Request Banner */}
      {pendingReq && !editing && (
        <div className="px-4 py-3 bg-[#FEF3C7] dark:bg-amber-950/40 border-b border-[#D97706] flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Icon name="hourglass_top" className="text-[#78350F] dark:text-amber-300 shrink-0 mt-0.5" style={{ fontSize: "18px" }} />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#78350F] dark:text-amber-200">
                  Changes awaiting School Admin approval
                </p>
                <p className="text-[12px] text-[#78350F]/90 dark:text-amber-200/80 mt-0.5">
                  Requested fields:{" "}
                  {(pendingReq.changed_fields || [])
                    .map((f) =>
                      f === "full_name"
                        ? "Full Name"
                        : f === "emergency_contacts"
                          ? "Emergency Contact"
                          : f.charAt(0).toUpperCase() + f.slice(1)
                    )
                    .join(", ")}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={withdrawMutation.isPending}
              onClick={() => withdrawMutation.mutate(pendingReq.id)}
              className="px-2.5 py-1 border border-[#78350F]/40 bg-white/80 dark:bg-[#191B23] text-[11px] font-semibold text-[#78350F] dark:text-amber-200 hover:bg-white rounded-none shrink-0"
            >
              Withdraw
            </button>
          </div>
        </div>
      )}

      {/* Rejected Feedback Banner */}
      {latestResolved?.status === "rejected" && !editing && (
        <div className="px-4 py-2.5 bg-[#FFDAD6]/60 dark:bg-[#93000A]/30 border-b border-[#BA1A1A] flex items-start gap-2">
          <Icon name="info" className="text-[#93000A] dark:text-[#FFB4AB] shrink-0 mt-0.5" style={{ fontSize: "18px" }} />
          <p className="text-[12px] text-[#93000A] dark:text-[#FFB4AB]">
            Your previous profile update was declined
            {latestResolved.review_note ? `: ${latestResolved.review_note}` : "."}
          </p>
        </div>
      )}

      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMutation.mutate();
          }}
          className="p-4 flex flex-col gap-3"
        >
          <div className="p-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[12px] text-[#434654] dark:text-[#C3C6D7]">
            Submit your updated details below. Your current record remains active until a School Admin approves these changes.
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="tp-full-name" className={LABEL_CLS}>
              FULL NAME *
            </label>
            <input
              id="tp-full-name"
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="tp-email" className={LABEL_CLS}>
                EMAIL *
              </label>
              <EmailInput
                id="tp-email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="tp-phone" className={LABEL_CLS}>
                PHONE NUMBER
              </label>
              <input
                id="tp-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: formatNigerianPhone(e.target.value) }))}
                placeholder="0801 234 5678"
                style={FONT_MONO}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="tp-address" className={LABEL_CLS}>
              HOME ADDRESS
            </label>
            <textarea
              id="tp-address"
              rows={2}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="Street address, area, city"
              className={`${INPUT_CLS} resize-none`}
            />
          </div>

          {/* Emergency Contacts */}
          <div className="flex flex-col gap-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL_CLS}>EMERGENCY CONTACTS</span>
              <button
                type="button"
                onClick={addContactRow}
                className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] rounded-none"
              >
                <Icon name="add" style={{ fontSize: "14px" }} />
                <span>Add contact</span>
              </button>
            </div>

            {form.emergency_contacts.length === 0 ? (
              <p className="text-[12px] text-[#737686]">No emergency contacts added.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {form.emergency_contacts.map((ec, idx) => (
                  <div
                    key={ec.id || idx}
                    className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                        Contact #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeContact(idx)}
                        className="text-[11px] font-semibold text-[#BA1A1A] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Full name"
                        value={ec.name || ""}
                        onChange={(e) => updateContact(idx, "name", e.target.value)}
                        className={INPUT_CLS}
                      />
                      <input
                        type="text"
                        placeholder="Relationship (e.g. Spouse)"
                        value={ec.relationship || ""}
                        onChange={(e) => updateContact(idx, "relationship", e.target.value)}
                        className={INPUT_CLS}
                      />
                      <input
                        type="tel"
                        placeholder="Phone number"
                        value={ec.phone || ""}
                        onChange={(e) => updateContact(idx, "phone", formatNigerianPhone(e.target.value))}
                        style={FONT_MONO}
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="tp-reason" className={LABEL_CLS}>
              NOTE FOR ADMIN (OPTIONAL)
            </label>
            <input
              id="tp-reason"
              type="text"
              maxLength={250}
              placeholder="e.g. Updated phone number and new home address"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
            <button
              type="button"
              disabled={submitMutation.isPending}
              onClick={() => setEditing(false)}
              className="px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[14px] font-semibold rounded-none hover:bg-[#EDEDF8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitMutation.isPending}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
            >
              {submitMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{submitMutation.isPending ? "Submitting…" : "Submit for approval"}</span>
            </button>
          </div>
        </form>
      ) : (
        <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] px-4">
          {[
            { label: "Full Name", value: upperName(profile.full_name) },
            { label: "Email", value: profile.email || "—" },
            { label: "Phone Number", value: profile.phone || "—", mono: true },
            { label: "Home Address", value: profile.address || "—" },
            { label: "Emergency Contact", value: formatContactsSummary(profile.emergency_contacts) },
            ...(subject ? [{ label: "Primary Subject", value: subject }] : []),
            ...(status ? [{ label: "Status", value: status }] : []),
          ].map((row) => (
            <li key={row.label} className="py-2.5 flex items-start justify-between gap-4">
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] shrink-0">
                {row.label}
              </span>
              <span
                style={row.mono ? FONT_MONO : undefined}
                className="text-right text-[14px] leading-[20px] font-medium text-[#191B23] dark:text-[#E1E2ED] break-words"
              >
                {row.value || "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
