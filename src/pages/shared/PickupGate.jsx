import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { useSubscription } from "@/hooks/useSubscription";
import PageFeatureLocked from "@/components/subscription/PageFeatureLocked";
import PageSkeleton from "@/components/shared/PageSkeleton";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "block text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-1";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

function formatTime(iso) {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "h:mm a");
  } catch {
    return String(iso);
  }
}

export default function PickupGate() {
  useStatusBarTint("#0A52D4");
  const { context } = useAuthorization();
  const schoolId = context?.school_id;
  const { subscription, canUse, loading: subLoading, userRole } = useSubscription(schoolId);
  const canUsePickup = canUse("safePickupPass");
  const qc = useQueryClient();

  const [codeInput, setCodeInput] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState("");

  const [overrideName, setOverrideName] = useState("");
  const [overrideRel, setOverrideRel] = useState("Parent");
  const [overrideNote, setOverrideNote] = useState("");
  const [showOverride, setShowOverride] = useState(false);
  const [loggingId, setLoggingId] = useState(null);

  const [logDate, setLogDate] = useState(format(new Date(), "yyyy-MM-dd"));

  const { data: students = [] } = useQuery({
    queryKey: ["students-gate-lookup", schoolId],
    enabled: !!schoolId,
    staleTime: 2 * 60 * 1000,
    queryFn: () =>
      base44.entities.Student.filter({ school_id: schoolId, status: "active" })
        .then(toArray)
        .then((arr) => arr.filter((s) => !s.is_archived)),
  });

  const { data: logsData, isLoading: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ["pickup-logs", schoolId, logDate],
    enabled: !!schoolId,
    queryFn: async () => {
      const res = await base44.functions.invoke("safePickup", {
        action: "list_logs",
        school_id: schoolId,
        date: logDate,
      });
      const payload = res?.data ?? res;
      return payload?.logs || [];
    },
  });

  const matchingStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    return students
      .filter(
        (s) =>
          String(s.full_name || "").toLowerCase().includes(q) ||
          String(s.admission_number || "").toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [students, studentSearch]);

  const runLookup = async ({ code, studentId }) => {
    if (!schoolId) return;
    setLookingUp(true);
    setLookupError("");
    setShowOverride(false);
    try {
      const res = await base44.functions.invoke("safePickup", {
        action: "lookup_gate",
        school_id: schoolId,
        code: code || undefined,
        student_id: studentId || undefined,
      });
      const payload = res?.data ?? res;
      if (payload?.error) {
        setLookupResult(null);
        setLookupError(payload.error);
        return;
      }
      setLookupResult(payload);
      setStudentSearch("");
    } catch (err) {
      setLookupResult(null);
      setLookupError(err?.response?.data?.error || err?.message || "Could not verify pickup pass.");
    } finally {
      setLookingUp(false);
    }
  };

  const confirmPickup = async ({ personName, relationship, phone, authorizedId, method, notes }) => {
    if (!lookupResult?.student?.id || !schoolId) return;
    setLoggingId(authorizedId || method);
    try {
      const res = await base44.functions.invoke("safePickup", {
        action: "log_pickup",
        school_id: schoolId,
        student_id: lookupResult.student.id,
        pickup_person_name: personName,
        pickup_relationship: relationship || "Guardian",
        pickup_phone: phone || "",
        authorized_pickup_id: authorizedId || "",
        verification_method: method,
        notes: notes || "",
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);

      toast.success(
        `Pickup confirmed for ${lookupResult.student.full_name} at ${payload.time}. Parent notified!`
      );
      setLookupResult(null);
      setCodeInput("");
      setOverrideName("");
      setOverrideNote("");
      setShowOverride(false);
      qc.invalidateQueries({ queryKey: ["pickup-logs", schoolId] });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not log pickup.");
    } finally {
      setLoggingId(null);
    }
  };

  const logs = logsData || [];

  if (subLoading) return <PageSkeleton />;

  if (!canUsePickup) {
    return (
      <PageFeatureLocked
        featureKey="safePickupPass"
        subscription={subscription}
        userRole={userRole}
        title="School Gate Safe Pickup Pass"
        description="Verify rotating 6-digit daily parent pickup codes at the school gate, manage authorized pickup persons, and send instant pickup alerts to parents."
      />
    );
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] pb-24 lg:pb-12 antialiased"
    >
      {/* Royal Blue Header Band */}
      <header className="bg-[#0A52D4] text-white border-b border-[#0844B3] pt-3 lg:pt-6 pb-5 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto">
          <p style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.12em] text-white/80">
            Campus Security · Dismissal Desk
          </p>
          <h1 style={FONT_HEADLINE} className="mt-1 text-[24px] sm:text-[28px] font-bold leading-tight">
            Safe Pickup Gate Desk
          </h1>
          <p className="mt-1 text-[13px] text-white/85">
            Verify a parent&apos;s 6-digit daily pickup code or look up a student to log release and alert parents instantly.
          </p>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {/* Verification Lookup Panel */}
        <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Option A: 6-Digit Code */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (codeInput.replace(/\D+/g, "").length < 6) {
                  toast.error("Enter the 6-digit daily pickup code.");
                  return;
                }
                runLookup({ code: codeInput });
              }}
              className="space-y-2"
            >
              <label className={LABEL_CLS}>VERIFY 6-DIGIT DAILY PICKUP CODE</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={7}
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="e.g. 482910"
                  style={FONT_MONO}
                  className={`${INPUT_CLS} text-[16px] tracking-[0.15em] font-bold`}
                />
                <button
                  type="submit"
                  disabled={lookingUp}
                  className="px-4 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-60 text-white text-[13px] font-semibold shrink-0 rounded-none"
                >
                  {lookingUp ? "Checking…" : "Verify"}
                </button>
              </div>
            </form>

            {/* Option B: Search Student */}
            <div className="space-y-2 relative">
              <label className={LABEL_CLS}>OR LOOK UP STUDENT BY NAME / ADM NO.</label>
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Type student name…"
                className={INPUT_CLS}
              />
              {matchingStudents.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-20 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] shadow-lg divide-y divide-[#E3E6F0] dark:divide-[#2E313E]">
                  {matchingStudents.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => runLookup({ studentId: s.id })}
                      className="w-full text-left px-3 py-2.5 hover:bg-[#EEF3FF] dark:hover:bg-[#0A52D4]/20 flex items-center justify-between gap-2 text-[13px]"
                    >
                      <span className="font-semibold">{s.full_name}</span>
                      <span style={FONT_MONO} className="text-[11px] text-[#0A52D4] dark:text-[#93B4FF]">
                        {s.admission_number || ""}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {lookupError && (
            <div className="border border-red-300 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300 flex items-center gap-2">
              <Icon name="gpp_bad" style={{ fontSize: "18px" }} />
              <span>{lookupError}</span>
            </div>
          )}

          {/* Verified Student Result Card */}
          {lookupResult?.student && (
            <div className="border-2 border-[#0A52D4] bg-[#F4F7FC] dark:bg-[#191B23] p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-16 h-16 bg-[#DBE1FF] border border-[#C3C6D7] flex items-center justify-center shrink-0 overflow-hidden font-bold text-[#0A52D4]">
                    {lookupResult.student.photo_url ? (
                      <img
                        src={lookupResult.student.photo_url}
                        alt={lookupResult.student.full_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      lookupResult.student.full_name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {lookupResult.matched_by_code && (
                        <span className="px-2 py-0.5 bg-[#DCFCE7] text-[#14532D] text-[10px] font-bold uppercase">
                          Code Verified
                        </span>
                      )}
                      <span style={FONT_MONO} className="text-[11px] text-[#0A52D4] dark:text-[#93B4FF] font-semibold">
                        {lookupResult.student.admission_number} · {lookupResult.student.class_name}
                      </span>
                    </div>
                    <h2 style={FONT_HEADLINE} className="text-[19px] font-bold mt-0.5">
                      {lookupResult.student.full_name}
                    </h2>
                    {lookupResult.student.parent_name && (
                      <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                        Parent: {lookupResult.student.parent_name}
                        {lookupResult.student.parent_phone ? ` · ${lookupResult.student.parent_phone}` : ""}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLookupResult(null)}
                  className="text-[12px] font-semibold text-[#434654] hover:underline"
                >
                  Clear
                </button>
              </div>

              {lookupResult.today_logs?.length > 0 && (
                <div className="border border-amber-400 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-[12.5px] text-amber-800 dark:text-amber-300 font-medium">
                  Already picked up today at {formatTime(lookupResult.today_logs[0].picked_up_at)} by{" "}
                  {lookupResult.today_logs[0].pickup_person_name}.
                </div>
              )}

              {/* Authorized Pickup Persons */}
              <div className="space-y-2">
                <p className={LABEL_CLS}>SELECT AUTHORIZED PERSON TO CONFIRM RELEASE</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(lookupResult.authorized_pickups || []).map((p) => (
                    <div
                      key={p.id}
                      className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold truncate">{p.full_name}</p>
                        <p className="text-[11.5px] text-[#434654] dark:text-[#C3C6D7] truncate">
                          {p.relationship} {p.phone ? `· ${p.phone}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(loggingId)}
                        onClick={() =>
                          confirmPickup({
                            personName:
                              p.full_name === "Primary Parent / Guardian" && lookupResult.student.parent_name
                                ? lookupResult.student.parent_name
                                : p.full_name,
                            relationship: p.relationship,
                            phone: p.phone || lookupResult.student.parent_phone,
                            authorizedId: p.id,
                            method: lookupResult.matched_by_code ? "daily_code" : "authorized_list",
                          })
                        }
                        className="h-8 px-3 bg-[#15803D] hover:bg-[#14532D] disabled:opacity-50 text-white text-[11.5px] font-semibold shrink-0 rounded-none"
                      >
                        {loggingId === p.id ? "Logging…" : "Release"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Emergency / Walk-in Override */}
              <div className="pt-1 border-t border-[#C3C6D7] dark:border-[#434654]">
                <button
                  type="button"
                  onClick={() => setShowOverride((v) => !v)}
                  className="text-[12px] font-semibold text-[#0A52D4] dark:text-[#93B4FF] hover:underline"
                >
                  {showOverride ? "Hide manual release" : "Different person picking up? Log manual verification"}
                </button>
                {showOverride && (
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Full name *"
                      value={overrideName}
                      onChange={(e) => setOverrideName(e.target.value)}
                      className={INPUT_CLS}
                    />
                    <input
                      type="text"
                      placeholder="Relationship (e.g. Father)"
                      value={overrideRel}
                      onChange={(e) => setOverrideRel(e.target.value)}
                      className={INPUT_CLS}
                    />
                    <input
                      type="text"
                      placeholder="Note (e.g. Parent called office)"
                      value={overrideNote}
                      onChange={(e) => setOverrideNote(e.target.value)}
                      className={INPUT_CLS}
                    />
                    <div className="sm:col-span-3 flex justify-end">
                      <button
                        type="button"
                        disabled={Boolean(loggingId) || overrideName.trim().length < 2}
                        onClick={() =>
                          confirmPickup({
                            personName: overrideName.trim(),
                            relationship: overrideRel.trim() || "Guardian",
                            method: lookupResult.matched_by_code ? "daily_code" : "emergency_override",
                            notes: overrideNote.trim(),
                          })
                        }
                        className="h-9 px-4 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-50 text-white text-[12px] font-semibold rounded-none"
                      >
                        Confirm Release &amp; Notify Parent
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Daily Pickup Log */}
        <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
          <div className="px-4 py-3.5 border-b border-[#C3C6D7] dark:border-[#434654] flex flex-wrap items-center justify-between gap-2">
            <div>
              <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#434654] dark:text-[#C3C6D7] font-semibold">
                GATE DISMISSAL LOG
              </span>
              <h2 style={FONT_HEADLINE} className="text-[17px] font-bold">
                Verified Pickups ({logs.length})
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="h-9 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 text-[12.5px] rounded-none"
              />
              <button
                type="button"
                onClick={() => refetchLogs()}
                className="h-9 px-2.5 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold rounded-none"
              >
                <Icon name="refresh" style={{ fontSize: "16px" }} />
              </button>
            </div>
          </div>

          {logsLoading ? (
            <div className="p-6 text-center text-[13px] text-[#434654]">Loading pickup log…</div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
              No pickups logged for {logDate}.
            </div>
          ) : (
            <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {logs.map((l) => (
                <div key={l.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold">
                      {l.student_name}{" "}
                      <span style={FONT_MONO} className="text-[11px] font-semibold text-[#0A52D4] dark:text-[#93B4FF]">
                        {l.class_name}
                      </span>
                    </p>
                    <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                      Picked up by <span className="font-semibold">{l.pickup_person_name}</span> ({l.pickup_relationship}) · Verified by {l.verified_by_name}
                    </p>
                  </div>
                  <span style={FONT_MONO} className="text-[11.5px] font-semibold text-[#15803D] dark:text-emerald-400 shrink-0">
                    {formatTime(l.picked_up_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
