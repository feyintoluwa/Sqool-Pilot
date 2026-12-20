import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import UpgradeModal from "@/components/subscription/UpgradeModal";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-h-[38px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-2.5 py-1.5 text-[13px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "allowances", label: "Teacher Allowances" },
  { key: "transactions", label: "Transactions" },
  { key: "topups", label: "Top-Ups & Plan" },
];

function fmtDate(iso) {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "MMM d, yyyy");
  } catch {
    return String(iso).slice(0, 10);
  }
}

export default function AdminAiUsage() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const schoolId = school?.id;
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState("overview");
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const canExportCsv = canUse("aiUsageExport");
  const canManageAllowances = canUse("aiTeacherAllowances");
  const [defaultDaily, setDefaultDaily] = useState(15);
  const [defaultMonthly, setDefaultMonthly] = useState(100);
  const [teacherEdits, setTeacherEdits] = useState({});
  const [topupAmount, setTopupAmount] = useState(200);
  const [topupNote, setTopupNote] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["school-ai-usage", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const res = await base44.functions.invoke("aiCredits", {
        action: "school_overview",
        school_id: schoolId,
      });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
  });

  const wallet = data?.wallet;
  const teachers = data?.usage_by_teacher || [];
  const byFeature = data?.usage_by_feature || [];
  const txs = data?.transactions || [];
  const pricing = data?.pricing || [];

  useEffect(() => {
    if (wallet) {
      setDefaultDaily(wallet.default_teacher_daily_limit ?? 15);
      setDefaultMonthly(wallet.default_teacher_monthly_limit ?? 100);
    }
  }, [wallet?.id, wallet?.default_teacher_daily_limit, wallet?.default_teacher_monthly_limit]);

  const defaultsMutation = useMutation({
    mutationFn: async () => {
      const res = await base44.functions.invoke("aiCredits", {
        action: "update_school_defaults",
        school_id: schoolId,
        default_teacher_daily_limit: Number(defaultDaily),
        default_teacher_monthly_limit: Number(defaultMonthly),
      });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["school-ai-usage", schoolId] });
      toast.success("Default teacher limits saved");
    },
    onError: (e) => toast.error(e?.message || "Could not save defaults."),
  });

  const teacherMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await base44.functions.invoke("aiCredits", {
        action: "update_teacher_allowance",
        school_id: schoolId,
        ...payload,
      });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["school-ai-usage", schoolId] });
      setTeacherEdits((prev) => {
        const next = { ...prev };
        delete next[vars.teacher_id];
        return next;
      });
      toast.success(`Updated AI allowance for ${vars.teacher_name}`);
    },
    onError: (e) => toast.error(e?.message || "Could not update teacher allowance."),
  });

  const topupMutation = useMutation({
    mutationFn: async () => {
      const res = await base44.functions.invoke("aiCredits", {
        action: "request_topup",
        school_id: schoolId,
        credits: Number(topupAmount),
        note: topupNote.trim(),
      });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: (d) => {
      setTopupNote("");
      toast.success(d.message || "Top-up request submitted");
    },
    onError: (e) => toast.error(e?.message || "Could not submit top-up request."),
  });

  if (schoolLoading || isLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading AI Usage Dashboard" />;
  }

  const pct = wallet?.usage_percent ?? 0;
  const totalPool =
    (Number(wallet?.monthly_allowance) || 0) + (Number(wallet?.purchased_credits) || 0);

  return (
    <div
      style={FONT_BODY}
      className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-10"
    >
      {/* Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-5 flex flex-col gap-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95 truncate">
              {school?.name || "SQOOL PILOT"}
            </span>
            <span className="text-[14px] leading-[20px] text-white/90">Administration · AI Credits</span>
          </div>
          <button
            type="button"
            onClick={() => outletCtx.openSidebar?.()}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none"
          >
            <Icon name="menu" style={{ fontSize: "20px" }} />
          </button>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1
              style={FONT_HEADLINE}
              className="text-[26px] lg:text-[32px] leading-[32px] lg:leading-[38px] font-bold text-white"
            >
              AI Usage Dashboard
            </h1>
            <p className="text-[13px] text-white/90 mt-0.5">
              Plan: <strong className="uppercase">{wallet?.plan_code || "standard"}</strong> · Renews{" "}
              {fmtDate(wallet?.cycle_end)}
            </p>
          </div>
          <span
            style={FONT_MONO}
            className={`px-2.5 py-1 text-[11px] font-semibold uppercase rounded-none border ${
              wallet?.status === "paused"
                ? "bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]"
                : "bg-[#DCFCE7] text-[#14532D] border-[#15803D]/30"
            }`}
          >
            {wallet?.status === "paused" ? "AI Paused" : "Wallet Active"}
          </span>
        </div>
      </header>

      {/* Tabs */}
      <nav className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] sticky top-0 z-10">
        <div className="flex items-stretch overflow-x-auto no-scrollbar lg:px-4">
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-3.5 py-3 border-b-2 text-[13px] whitespace-nowrap shrink-0 rounded-none ${
                  active
                    ? "border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] bg-[#F3F3FE] dark:bg-[#282A32] font-semibold"
                    : "border-transparent text-[#434654] dark:text-[#C3C6D7]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="flex-1 w-full max-w-5xl lg:px-6 pt-3 lg:pt-4 flex flex-col gap-3">
        {isError && (
          <div className="mx-4 lg:mx-0 border border-[#BA1A1A] bg-[#FFDAD6]/50 p-3 text-sm text-[#93000A] flex items-center justify-between">
            <span>Could not load AI wallet data.</span>
            <button type="button" onClick={() => refetch()} className="underline font-semibold">
              Retry
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && wallet && (
          <>
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 space-y-3">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                  <span className={LABEL_CLS}>MONTHLY ALLOWANCE</span>
                  <p style={FONT_MONO} className="text-[20px] font-bold mt-0.5 tabular-nums">
                    {wallet.monthly_allowance}
                  </p>
                  <p className="text-[11px] text-muted-foreground">+{wallet.purchased_credits || 0} purchased</p>
                </div>
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                  <span className={LABEL_CLS}>USED THIS CYCLE</span>
                  <p style={FONT_MONO} className="text-[20px] font-bold mt-0.5 tabular-nums">
                    {wallet.used_credits}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Reserved: {wallet.reserved_credits || 0}</p>
                </div>
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                  <span className={LABEL_CLS}>AVAILABLE</span>
                  <p
                    style={FONT_MONO}
                    className={`text-[20px] font-bold mt-0.5 tabular-nums ${
                      wallet.available_credits <= 0 ? "text-[#BA1A1A]" : "text-[#15803D] dark:text-[#86EFAC]"
                    }`}
                  >
                    {wallet.available_credits}
                  </p>
                  <p className="text-[11px] text-muted-foreground">of {totalPool} total pool</p>
                </div>
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
                  <span className={LABEL_CLS}>USAGE %</span>
                  <p
                    style={FONT_MONO}
                    className={`text-[20px] font-bold mt-0.5 tabular-nums ${
                      pct >= 90 ? "text-[#BA1A1A]" : pct >= 70 ? "text-[#D97706]" : "text-[#0A52D4] dark:text-[#B4C5FF]"
                    }`}
                  >
                    {pct}%
                  </p>
                  <p className="text-[11px] text-muted-foreground">Alerts at 70 / 90 / 100%</p>
                </div>
              </div>

              <div className="h-2.5 w-full bg-[#DFE1F3] dark:bg-[#282A32]">
                <div
                  className={`h-full transition-all ${
                    pct >= 90 ? "bg-[#BA1A1A]" : pct >= 70 ? "bg-[#D97706]" : "bg-[#0A52D4]"
                  }`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-2.5">
                <span className={LABEL_CLS}>USAGE BY FEATURE</span>
                {byFeature.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">No credit usage recorded in this cycle yet.</p>
                ) : (
                  <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 text-sm">
                    {byFeature.map((f) => (
                      <li key={f.feature_key} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[13px]">{f.label}</p>
                          <p className="text-[11px] text-muted-foreground">{f.count} generation(s)</p>
                        </div>
                        <span style={FONT_MONO} className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                          {f.credits} cr
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-2.5">
                <span className={LABEL_CLS}>TOP TEACHERS THIS CYCLE</span>
                {teachers.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">No active teachers found.</p>
                ) : (
                  <ul className="divide-y divide-[#C3C6D7]/70 dark:divide-[#434654]/70 text-sm">
                    {teachers.slice(0, 6).map((t) => (
                      <li key={t.teacher_id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[13px] truncate">{t.full_name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {t.generations} generation(s) · {t.ai_enabled ? "Enabled" : "Disabled"}
                          </p>
                        </div>
                        <span style={FONT_MONO} className="font-semibold shrink-0">
                          {t.used_cycle}/{t.monthly_limit + t.allocated_bonus_credits}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}

        {/* TAB 2: TEACHER ALLOWANCES */}
        {activeTab === "allowances" && !canManageAllowances && (
          <section className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-8 text-center space-y-3 rounded-none">
            <Icon name="lock" className="text-[#0A52D4] dark:text-[#B4C5FF]" style={{ fontSize: "28px" }} />
            <h2 style={FONT_HEADLINE} className="text-lg font-bold">Per-Teacher AI Allowances are a Pro Feature</h2>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Configure custom daily and monthly AI credit caps per teacher and allocate bonus credits on the Pro and Max plans.
            </p>
            <button
              type="button"
              onClick={() => setUpgradeFeature("aiTeacherAllowances")}
              className="inline-flex items-center gap-1.5 px-4 h-10 bg-[#0A52D4] text-white text-xs font-bold uppercase tracking-[0.4px] rounded-none hover:bg-[#003CA4]"
            >
              Upgrade to Pro
            </button>
          </section>
        )}
        {activeTab === "allowances" && canManageAllowances && (
          <div className="flex flex-col gap-3">
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
              <span className={LABEL_CLS}>SCHOOL DEFAULT LIMITS (PER TEACHER)</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className={LABEL_CLS}>Daily Credits</label>
                  <input
                    type="number"
                    min="0"
                    value={defaultDaily}
                    onChange={(e) => setDefaultDaily(e.target.value)}
                    style={FONT_MONO}
                    className={`${INPUT_CLS} mt-1`}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Monthly Credits</label>
                  <input
                    type="number"
                    min="0"
                    value={defaultMonthly}
                    onChange={(e) => setDefaultMonthly(e.target.value)}
                    style={FONT_MONO}
                    className={`${INPUT_CLS} mt-1`}
                  />
                </div>
                <button
                  type="button"
                  disabled={defaultsMutation.isPending}
                  onClick={() => defaultsMutation.mutate()}
                  className="h-[38px] px-4 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                >
                  {defaultsMutation.isPending ? "Saving..." : "Save Defaults"}
                </button>
              </div>
            </section>

            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-2.5">
              <span className={LABEL_CLS}>INDIVIDUAL TEACHER ALLOWANCES</span>
              <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                {teachers.map((t) => {
                  const draft = teacherEdits[t.teacher_id] || {
                    ai_enabled: t.ai_enabled,
                    daily_credit_limit: t.daily_limit,
                    monthly_credit_limit: t.monthly_limit,
                    allocated_bonus_credits: t.allocated_bonus_credits,
                  };
                  const setDraft = (patch) =>
                    setTeacherEdits((prev) => ({
                      ...prev,
                      [t.teacher_id]: { ...draft, ...patch },
                    }));
                  return (
                    <li key={t.teacher_id} className="py-3 flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p style={FONT_HEADLINE} className="text-[14px] font-semibold">
                            {t.full_name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Used today: {t.used_today} cr · This cycle: {t.used_cycle} cr
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.ai_enabled}
                            onChange={(e) => setDraft({ ai_enabled: e.target.checked })}
                            className="h-4 w-4 accent-[#0A52D4]"
                          />
                          <span>{draft.ai_enabled ? "AI Enabled" : "AI Disabled"}</span>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                        <div>
                          <label className="text-[10px] uppercase font-semibold text-muted-foreground">Daily</label>
                          <input
                            type="number"
                            min="0"
                            value={draft.daily_credit_limit}
                            onChange={(e) => setDraft({ daily_credit_limit: Number(e.target.value) })}
                            style={FONT_MONO}
                            className={INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] uppercase font-semibold text-muted-foreground">Monthly</label>
                          <input
                            type="number"
                            min="0"
                            value={draft.monthly_credit_limit}
                            onChange={(e) => setDraft({ monthly_credit_limit: Number(e.target.value) })}
                            style={FONT_MONO}
                            className={INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] uppercase font-semibold text-muted-foreground">Bonus</label>
                          <input
                            type="number"
                            min="0"
                            value={draft.allocated_bonus_credits}
                            onChange={(e) => setDraft({ allocated_bonus_credits: Number(e.target.value) })}
                            style={FONT_MONO}
                            className={INPUT_CLS}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={teacherMutation.isPending}
                          onClick={() =>
                            teacherMutation.mutate({
                              teacher_id: t.teacher_id,
                              teacher_name: t.full_name,
                              teacher_email: t.email,
                              ...draft,
                            })
                          }
                          className="h-[38px] px-3 border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] text-xs font-semibold rounded-none hover:bg-[#DBE1FF]/30"
                        >
                          Save
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}

        {/* TAB 3: TRANSACTIONS */}
        {activeTab === "transactions" && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={LABEL_CLS}>CREDIT TRANSACTION LEDGER ({txs.length})</span>
              {txs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!canExportCsv) {
                      setUpgradeFeature("aiUsageExport");
                      return;
                    }
                    const esc = (v) => {
                      const s = String(v ?? "");
                      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
                    };
                    const header = ["Date", "Type", "Feature", "Details", "Teacher", "Status", "Credits"];
                    const rows = txs.map((tx) => {
                      const isDeduct = tx.type === "deduction";
                      return [
                        tx.date_key || fmtDate(tx.created_date),
                        tx.type || "",
                        tx.feature_label || tx.feature_key || "",
                        tx.note || tx.feature_label || "",
                        tx.teacher_name || "System",
                        tx.status || "",
                        isDeduct ? `-${tx.credits}` : `+${tx.credits}`,
                      ]
                        .map(esc)
                        .join(",");
                    });
                    const csv = [header.join(","), ...rows].join("\n");
                    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `ai-credit-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success(`Exported ${txs.length} transactions to CSV`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-8 border border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] dark:border-[#B4C5FF] hover:bg-[#DBE1FF]/30 text-[11px] font-semibold uppercase tracking-[0.4px] rounded-none"
                >
                  <Icon name={canExportCsv ? "download" : "lock"} style={{ fontSize: "15px" }} />
                  <span>Export CSV</span>
                </button>
              )}
            </div>
            {txs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No transactions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px] border-collapse">
                  <thead>
                    <tr className="border-b border-[#C3C6D7] dark:border-[#434654] text-[10px] uppercase text-muted-foreground">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Details</th>
                      <th className="py-2 pr-3">Teacher</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Credits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C3C6D7]/60 dark:divide-[#434654]/60">
                    {txs.map((tx) => {
                      const isDeduct = tx.type === "deduction";
                      return (
                        <tr key={tx.id}>
                          <td style={FONT_MONO} className="py-2 pr-3 whitespace-nowrap text-[11px]">
                            {tx.date_key || fmtDate(tx.created_date)}
                          </td>
                          <td className="py-2 pr-3 uppercase text-[10px] font-semibold">{tx.type}</td>
                          <td className="py-2 pr-3">{tx.note || tx.feature_label || "—"}</td>
                          <td className="py-2 pr-3 whitespace-nowrap">{tx.teacher_name || "System"}</td>
                          <td className="py-2 pr-3">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] uppercase font-semibold rounded-none ${
                                tx.status === "settled"
                                  ? "bg-[#DCFCE7] text-[#14532D]"
                                  : tx.status === "released"
                                  ? "bg-[#E7E7F2] text-[#434654]"
                                  : "bg-[#FEF3C7] text-[#78350F]"
                              }`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td
                            style={FONT_MONO}
                            className={`py-2 text-right font-semibold tabular-nums ${
                              isDeduct ? "text-[#BA1A1A]" : "text-[#15803D]"
                            }`}
                          >
                            {isDeduct ? `-${tx.credits}` : `+${tx.credits}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: TOP-UPS & PLAN */}
        {activeTab === "topups" && wallet && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-3">
              <span className={LABEL_CLS}>REQUEST CREDIT TOP-UP</span>
              <p className="text-xs text-muted-foreground">
                Purchased credits are stored separately from your monthly allowance and{" "}
                {wallet.purchased_rollover !== false ? "roll over across billing cycles." : "expire at cycle end."}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[200, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTopupAmount(amt)}
                    className={`py-2.5 border text-center rounded-none ${
                      Number(topupAmount) === amt
                        ? "border-[#0A52D4] bg-[#0A52D4] text-white font-semibold"
                        : "border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]"
                    }`}
                  >
                    <span style={FONT_MONO} className="text-sm font-bold block">
                      +{amt}
                    </span>
                    <span className="text-[10px] uppercase">credits</span>
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={topupNote}
                onChange={(e) => setTopupNote(e.target.value)}
                placeholder="Optional note or payment reference..."
                className={INPUT_CLS}
              />
              <button
                type="button"
                disabled={topupMutation.isPending}
                onClick={() => topupMutation.mutate()}
                className="w-full py-2.5 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider rounded-none hover:bg-[#003CA4] disabled:opacity-60"
              >
                {topupMutation.isPending ? "Submitting..." : `Request +${topupAmount} Credits`}
              </button>
            </section>

            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] p-4 space-y-2.5">
              <span className={LABEL_CLS}>CURRENT AI CREDIT RATES</span>
              <ul className="divide-y divide-[#C3C6D7]/60 dark:divide-[#434654]/60 text-[13px]">
                {pricing.map((p) => (
                  <li key={p.feature_key} className="py-1.5 flex items-center justify-between">
                    <span>{p.label}</span>
                    <span style={FONT_MONO} className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                      {p.credit_cost} {p.credit_cost === 1 ? "credit" : "credits"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>

      <UpgradeModal
        open={Boolean(upgradeFeature)}
        onClose={() => setUpgradeFeature(null)}
        featureKey={upgradeFeature || "aiUsageExport"}
        currentPlan={subscription?.current_plan}
      />
    </div>
  );
}
