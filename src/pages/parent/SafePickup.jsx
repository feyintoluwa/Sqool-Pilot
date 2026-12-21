import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { openWhatsAppShare } from "@/lib/whatsappShare";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "block text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-1";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const RELATIONSHIPS = [
  "Mother",
  "Father",
  "Driver",
  "Aunt / Uncle",
  "Grandparent",
  "Nanny",
  "Sibling",
  "Guardian",
  "Other",
];

function formatCodeDisplay(code) {
  const clean = String(code || "").replace(/\D+/g, "");
  if (clean.length === 6) return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  return clean || "— — —";
}

function formatTime(iso) {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "dd MMM yyyy · h:mm a");
  } catch {
    return String(iso);
  }
}

export default function ParentSafePickup() {
  useStatusBarTint("#0A52D4");
  const { linkedStudents = [], loading: parentLoading } = useParentContext();
  const qc = useQueryClient();

  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const activeStudentId = selectedStudentId || linkedStudents[0]?.id || null;
  const activeStudent = linkedStudents.find((s) => s.id === activeStudentId) || null;

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ full_name: "", relationship: "Driver", phone: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["parent-safe-pickup", activeStudentId],
    enabled: !!activeStudentId,
    queryFn: async () => {
      const res = await base44.functions.invoke("safePickup", {
        action: "list_parent",
        student_id: activeStudentId,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      return payload;
    },
  });

  const dailyCode = data?.daily_code || "";
  const dailyDate = data?.daily_code_date || "";
  const authorizedList = (data?.authorized_pickups || []).filter(
    (p) => p.full_name !== "Primary Parent / Guardian"
  );
  const logs = data?.logs || [];

  const handleRegenerate = async () => {
    if (!activeStudentId) return;
    setRegenerating(true);
    try {
      const res = await base44.functions.invoke("safePickup", {
        action: "regenerate_code",
        student_id: activeStudentId,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success("Fresh pickup code generated for today");
      qc.invalidateQueries({ queryKey: ["parent-safe-pickup", activeStudentId] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not regenerate code.");
    } finally {
      setRegenerating(false);
    }
  };

  const handleAddPerson = async (e) => {
    e.preventDefault();
    if (!activeStudentId || form.full_name.trim().length < 2) {
      toast.error("Enter the pickup person's full name.");
      return;
    }
    setSaving(true);
    try {
      const res = await base44.functions.invoke("safePickup", {
        action: "add_authorized",
        student_id: activeStudentId,
        ...form,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success(`${form.full_name.trim()} added to authorized pickups`);
      setForm({ full_name: "", relationship: "Driver", phone: "", notes: "" });
      setShowAdd(false);
      qc.invalidateQueries({ queryKey: ["parent-safe-pickup", activeStudentId] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not add pickup person.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const res = await base44.functions.invoke("safePickup", {
        action: "remove_authorized",
        pickup_id: removeTarget.id,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success("Authorized pickup person removed");
      setRemoveTarget(null);
      qc.invalidateQueries({ queryKey: ["parent-safe-pickup", activeStudentId] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not remove person.");
    } finally {
      setRemoving(false);
    }
  };

  if (parentLoading) {
    return <PageSkeleton variant="band" rows={4} label="Loading safe pickup pass" />;
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] pb-24 lg:pb-12 antialiased"
    >
      {/* Royal Blue Header Band */}
      <header className="bg-[#0A52D4] text-white border-b border-[#0844B3] pt-3 lg:pt-6 pb-5 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <p style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.12em] text-white/80">
            Campus Security
          </p>
          <h1 style={FONT_HEADLINE} className="mt-1 text-[24px] sm:text-[28px] font-bold leading-tight">
            Safe Pickup Pass
          </h1>
          <p className="mt-1 text-[13px] text-white/85">
            Share your rotating daily pickup code with trusted family or drivers and get instant alerts when your child is picked up.
          </p>

          {linkedStudents.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {linkedStudents.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStudentId(s.id)}
                  className={`px-3 py-1.5 text-[12px] font-semibold rounded-none border transition-colors ${
                    s.id === activeStudentId
                      ? "bg-white text-[#0A52D4] border-white"
                      : "bg-white/10 text-white border-white/30 hover:bg-white/20"
                  }`}
                >
                  {s.full_name}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {!activeStudent ? (
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-8 text-center text-[13.5px] text-[#434654] dark:text-[#C3C6D7]">
            No linked student found yet. Once your school approves your child link, your Safe Pickup Pass will appear here.
          </div>
        ) : (
          <>
            {/* Today's 6-Digit Daily Pickup Code */}
            <section className="border border-[#0A52D4]/40 bg-white dark:bg-[#1D1F27] p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#0A52D4] dark:text-[#93B4FF] font-semibold">
                    TODAY&apos;S PICKUP CODE · {dailyDate || "TODAY"}
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[17px] font-bold mt-0.5">
                    {activeStudent.full_name}
                  </h2>
                </div>
                <span className="px-2 py-0.5 bg-[#DCFCE7] text-[#14532D] text-[10px] font-bold uppercase">
                  Active Today
                </span>
              </div>

              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] py-5 px-4 text-center">
                <p
                  style={FONT_MONO}
                  className="text-[36px] sm:text-[42px] font-bold tracking-[0.18em] text-[#0A52D4] dark:text-[#93B4FF] leading-none"
                >
                  {isLoading ? "··· ···" : formatCodeDisplay(dailyCode)}
                </p>
                <p className="mt-2 text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  Show or read this 6-digit code to school gate staff at closing time. Rotates automatically every day.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!dailyCode}
                  onClick={() => {
                    navigator.clipboard?.writeText(dailyCode);
                    toast.success("Pickup code copied");
                  }}
                  className="h-9 px-3.5 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-50 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
                >
                  <Icon name="content_copy" style={{ fontSize: "15px" }} />
                  <span>Copy Code</span>
                </button>
                <button
                  type="button"
                  disabled={!dailyCode}
                  onClick={() =>
                    openWhatsAppShare({
                      phone: "",
                      text: `Safe Pickup Code for *${activeStudent.full_name}* (${dailyDate}): *${formatCodeDisplay(dailyCode)}*\nPlease show this code to school gate staff at pickup.`,
                    })
                  }
                  className="h-9 px-3.5 border border-[#15803D] bg-[#ECFDF5] text-[#14532D] hover:bg-[#DCFCE7] text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
                >
                  <Icon name="chat" style={{ fontSize: "15px" }} />
                  <span>Share via WhatsApp</span>
                </button>
                <button
                  type="button"
                  disabled={regenerating}
                  onClick={handleRegenerate}
                  className="h-9 px-3 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none hover:border-[#0A52D4] ml-auto"
                >
                  <Icon name="refresh" className={regenerating ? "animate-spin" : ""} style={{ fontSize: "15px" }} />
                  <span>New Code</span>
                </button>
              </div>
            </section>

            {/* Authorized Pickup Persons */}
            <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
              <div className="px-4 py-3.5 border-b border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-2">
                <div>
                  <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#434654] dark:text-[#C3C6D7] font-semibold">
                    TRUSTED CONTACTS
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[17px] font-bold">
                    Authorized Pickup Persons
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdd((v) => !v)}
                  className="h-9 px-3 bg-[#0A52D4] hover:bg-[#0844B3] text-white text-[12px] font-semibold inline-flex items-center gap-1 rounded-none"
                >
                  <Icon name={showAdd ? "close" : "person_add"} style={{ fontSize: "15px" }} />
                  <span>{showAdd ? "Cancel" : "Add Person"}</span>
                </button>
              </div>

              {showAdd && (
                <form
                  onSubmit={handleAddPerson}
                  className="p-4 border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <div>
                    <label className={LABEL_CLS}>FULL NAME *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Aunty Bisi / Mr. Musa (Driver)"
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>RELATIONSHIP</label>
                    <select
                      value={form.relationship}
                      onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                      className={INPUT_CLS}
                    >
                      {RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={LABEL_CLS}>PHONE NUMBER</label>
                    <input
                      type="tel"
                      placeholder="e.g. 0803 123 4567"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>NOTE (OPTIONAL)</label>
                    <input
                      type="text"
                      placeholder="e.g. Silver Toyota Camry"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-10 px-4 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-60 text-white text-[13px] font-semibold rounded-none"
                    >
                      {saving ? "Saving…" : "Save Authorized Person"}
                    </button>
                  </div>
                </form>
              )}

              {authorizedList.length === 0 ? (
                <div className="p-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No extra pickup persons added yet. Add a spouse, driver, relative, or nanny allowed to pick up {activeStudent.full_name}.
                </div>
              ) : (
                <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                  {authorizedList.map((p) => (
                    <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-[14px] font-bold">{p.full_name}</p>
                          <span style={FONT_MONO} className="px-1.5 py-0.5 bg-[#EEF3FF] dark:bg-[#0A52D4]/20 text-[#0A52D4] dark:text-[#93B4FF] text-[10px] uppercase font-semibold">
                            {p.relationship}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                          {[p.phone, p.notes].filter(Boolean).join(" · ") || "Authorized for school pickup"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(p)}
                        className="text-[12px] font-semibold text-red-600 dark:text-red-400 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Pickup History */}
            <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
              <div className="px-4 py-3.5 border-b border-[#C3C6D7] dark:border-[#434654]">
                <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#434654] dark:text-[#C3C6D7] font-semibold">
                  VERIFIED LOG
                </span>
                <h2 style={FONT_HEADLINE} className="text-[17px] font-bold">
                  Recent Pickup History
                </h2>
              </div>
              {logs.length === 0 ? (
                <div className="p-6 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No pickups logged yet. You will receive an instant notification whenever {activeStudent.full_name} is released at the gate.
                </div>
              ) : (
                <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                  {logs.map((l) => (
                    <div key={l.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold">
                          Picked up by {l.pickup_person_name}{" "}
                          <span className="font-normal text-[#434654] dark:text-[#C3C6D7]">
                            ({l.pickup_relationship || "Guardian"})
                          </span>
                        </p>
                        <p className="text-[11.5px] text-[#434654] dark:text-[#C3C6D7]">
                          Verified by {l.verified_by_name || "School Staff"}
                        </p>
                      </div>
                      <span style={FONT_MONO} className="text-[11px] text-[#15803D] dark:text-emerald-400 shrink-0">
                        {formatTime(l.picked_up_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <ConfirmDeleteDialog
        open={!!removeTarget}
        onOpenChange={(o) => { if (!o && !removing) setRemoveTarget(null); }}
        onConfirm={handleRemove}
        loading={removing}
        title="Remove authorized pickup person?"
        description={`${removeTarget?.full_name || "This person"} will no longer appear on your child's approved pickup list.`}
        confirmLabel="Remove"
      />
    </div>
  );
}
