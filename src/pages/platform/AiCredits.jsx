import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/shared/PageHeader";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };
const LABEL_CLS = "text-[11px] uppercase tracking-[0.6px] font-semibold text-muted-foreground";
const INPUT_CLS = "w-full min-h-[38px] border border-border bg-background px-2.5 py-1.5 text-sm rounded-none";

const TABS = [
  { key: "pricing", label: "Feature Pricing" },
  { key: "schools", label: "Schools & Wallets" },
  { key: "costs", label: "Cost vs. Usage" },
  { key: "ledger", label: "Global Ledger" },
];

export default function PlatformAiCredits() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("pricing");
  const [pricingDrafts, setPricingDrafts] = useState({});
  const [allocModal, setAllocModal] = useState(null);
  const [allocCredits, setAllocCredits] = useState(200);
  const [allocBucket, setAllocBucket] = useState("purchased");
  const [allocNote, setAllocNote] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["platform-ai-credits"],
    queryFn: async () => {
      const res = await base44.functions.invoke("aiCredits", { action: "platform_overview" });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
  });

  const pricing = data?.pricing || [];
  const schools = data?.schools || [];
  const summary = data?.summary || {};
  const txs = data?.transactions || [];

  const updatePricingMut = useMutation({
    mutationFn: async (payload) => {
      const res = await base44.functions.invoke("aiCredits", {
        action: "update_pricing",
        ...payload,
      });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ["platform-ai-credits"] });
      toast.success(`Updated pricing for ${v.feature_key}`);
    },
    onError: (e) => toast.error(e?.message || "Could not update pricing."),
  });

  const updateWalletMut = useMutation({
    mutationFn: async (payload) => {
      const res = await base44.functions.invoke("aiCredits", {
        action: "update_school_wallet",
        ...payload,
      });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-ai-credits"] });
      toast.success("School wallet updated");
    },
    onError: (e) => toast.error(e?.message || "Could not update wallet."),
  });

  const allocateMut = useMutation({
    mutationFn: async () => {
      const res = await base44.functions.invoke("aiCredits", {
        action: "allocate_credits",
        school_id: allocModal.school_id,
        credits: Number(allocCredits),
        bucket: allocBucket,
        note: allocNote.trim() || "Platform admin credit allocation",
      });
      const d = res?.data ?? res;
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-ai-credits"] });
      setAllocModal(null);
      setAllocNote("");
      toast.success("Credits allocated");
    },
    onError: (e) => toast.error(e?.message || "Could not allocate credits."),
  });

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="Platform AI Credits"
        description="Configure feature credit prices, allocate credits to schools, pause wallets, and monitor provider costs."
      />

      <div className="flex flex-wrap border-b border-border bg-card">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-2.5 text-sm border-b-2 rounded-none ${
              activeTab === t.key
                ? "border-[#0A52D4] text-[#0A52D4] font-semibold bg-[#F3F3FE] dark:bg-[#282A32]"
                : "border-transparent text-muted-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="border border-border bg-card p-8 text-sm text-muted-foreground">
          Loading platform AI credit metrics...
        </div>
      ) : isError ? (
        <div className="border border-destructive bg-destructive/10 p-4 flex items-center justify-between text-sm">
          <span>Could not load AI credits overview.</span>
          <button type="button" onClick={() => refetch()} className="underline font-semibold">
            Retry
          </button>
        </div>
      ) : (
        <>
          {activeTab === "pricing" && (
            <div className="border border-border bg-card p-4 overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Feature</th>
                    <th className="py-2 pr-3 w-28">Credits</th>
                    <th className="py-2 pr-3 w-36">Est. Cost (USD)</th>
                    <th className="py-2 pr-3 w-24">Active</th>
                    <th className="py-2 text-right w-24">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pricing.map((p) => {
                    const draft = pricingDrafts[p.feature_key] || {
                      credit_cost: p.credit_cost,
                      est_provider_cost_usd: p.est_provider_cost_usd ?? 0.002,
                      is_active: p.is_active !== false,
                    };
                    const patch = (next) =>
                      setPricingDrafts((prev) => ({
                        ...prev,
                        [p.feature_key]: { ...draft, ...next },
                      }));
                    return (
                      <tr key={p.feature_key}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold">{p.label}</p>
                          <p style={FONT_MONO} className="text-[11px] text-muted-foreground">
                            {p.feature_key}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <input
                            type="number"
                            min="0"
                            value={draft.credit_cost}
                            onChange={(e) => patch({ credit_cost: Number(e.target.value) })}
                            style={FONT_MONO}
                            className={INPUT_CLS}
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <input
                            type="number"
                            step="0.0001"
                            min="0"
                            value={draft.est_provider_cost_usd}
                            onChange={(e) => patch({ est_provider_cost_usd: Number(e.target.value) })}
                            style={FONT_MONO}
                            className={INPUT_CLS}
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <input
                            type="checkbox"
                            checked={draft.is_active}
                            onChange={(e) => patch({ is_active: e.target.checked })}
                            className="h-4 w-4 accent-[#0A52D4]"
                          />
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            disabled={updatePricingMut.isPending}
                            onClick={() =>
                              updatePricingMut.mutate({
                                feature_key: p.feature_key,
                                ...draft,
                              })
                            }
                            className="px-3 py-1.5 bg-[#0A52D4] text-white text-xs font-semibold rounded-none"
                          >
                            Save
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "schools" && (
            <div className="border border-border bg-card p-4 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border text-[10px] uppercase text-muted-foreground">
                    <th className="py-2 pr-3">School</th>
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Used / Allow</th>
                    <th className="py-2 pr-3">Purchased</th>
                    <th className="py-2 pr-3">Available</th>
                    <th className="py-2 pr-3">Est. Cost</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {schools.map((s) => (
                    <tr key={s.school_id}>
                      <td className="py-2.5 pr-3 font-semibold">{s.school_name}</td>
                      <td className="py-2.5 pr-3 uppercase">{s.plan_code}</td>
                      <td style={FONT_MONO} className="py-2.5 pr-3">
                        {s.used_credits} / {s.monthly_allowance}
                      </td>
                      <td style={FONT_MONO} className="py-2.5 pr-3">{s.purchased_credits}</td>
                      <td style={FONT_MONO} className="py-2.5 pr-3 font-semibold">{s.available_credits}</td>
                      <td style={FONT_MONO} className="py-2.5 pr-3">${s.est_provider_cost_usd}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            s.status === "paused"
                              ? "bg-[#FFDAD6] text-[#93000A]"
                              : "bg-[#DCFCE7] text-[#14532D]"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAllocModal(s);
                            setAllocCredits(200);
                            setAllocBucket("purchased");
                          }}
                          className="px-2.5 py-1 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none"
                        >
                          Allocate
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateWalletMut.mutate({
                              school_id: s.school_id,
                              status: s.status === "paused" ? "active" : "paused",
                            })
                          }
                          className="px-2.5 py-1 border border-border text-[11px] font-semibold rounded-none"
                        >
                          {s.status === "paused" ? "Resume" : "Pause"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "costs" && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="border border-border bg-card p-4">
                <p className={LABEL_CLS}>Total Generations</p>
                <p style={FONT_MONO} className="text-2xl font-bold mt-1">{summary.total_generations || 0}</p>
              </div>
              <div className="border border-border bg-card p-4">
                <p className={LABEL_CLS}>Credits Consumed</p>
                <p style={FONT_MONO} className="text-2xl font-bold mt-1">{summary.total_credits_used || 0}</p>
              </div>
              <div className="border border-border bg-card p-4">
                <p className={LABEL_CLS}>Top-up Credits Issued</p>
                <p style={FONT_MONO} className="text-2xl font-bold mt-1">{summary.total_topup_credits || 0}</p>
              </div>
              <div className="border border-border bg-card p-4">
                <p className={LABEL_CLS}>Est. Provider Cost</p>
                <p style={FONT_MONO} className="text-2xl font-bold mt-1 text-[#0A52D4]">
                  ${Number(summary.total_provider_cost_usd || 0).toFixed(4)}
                </p>
              </div>
            </div>
          )}

          {activeTab === "ledger" && (
            <div className="border border-border bg-card p-4 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border text-[10px] uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">School</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Feature / Note</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3 text-right">Credits</th>
                    <th className="py-2 text-right">Est. USD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {txs.map((t) => (
                    <tr key={t.id}>
                      <td style={FONT_MONO} className="py-2 pr-3 whitespace-nowrap">{t.date_key || "—"}</td>
                      <td className="py-2 pr-3">{t.school_name}</td>
                      <td className="py-2 pr-3 uppercase text-[10px] font-semibold">{t.type}</td>
                      <td className="py-2 pr-3">{t.note || t.feature_label || "—"}</td>
                      <td className="py-2 pr-3 uppercase text-[10px]">{t.status}</td>
                      <td style={FONT_MONO} className="py-2 pr-3 text-right font-semibold">
                        {t.type === "deduction" ? `-${t.credits}` : `+${t.credits}`}
                      </td>
                      <td style={FONT_MONO} className="py-2 text-right">
                        {t.est_provider_cost_usd ? `$${Number(t.est_provider_cost_usd).toFixed(4)}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Allocate Credits Dialog */}
      <Dialog open={!!allocModal} onOpenChange={(o) => { if (!o) setAllocModal(null); }}>
        <DialogContent className="max-w-sm rounded-none">
          <DialogHeader>
            <DialogTitle>Allocate Credits · {allocModal?.school_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className={LABEL_CLS}>Credits (negative to deduct)</label>
              <input
                type="number"
                value={allocCredits}
                onChange={(e) => setAllocCredits(Number(e.target.value))}
                style={FONT_MONO}
                className={`${INPUT_CLS} mt-1`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Bucket</label>
              <select
                value={allocBucket}
                onChange={(e) => setAllocBucket(e.target.value)}
                className={`${INPUT_CLS} mt-1`}
              >
                <option value="purchased">Purchased / Rollover Credits</option>
                <option value="allowance">Monthly Allowance</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Note</label>
              <input
                type="text"
                value={allocNote}
                onChange={(e) => setAllocNote(e.target.value)}
                placeholder="e.g. Top-up payment verified"
                className={`${INPUT_CLS} mt-1`}
              />
            </div>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setAllocModal(null)}
              className="px-3 py-2 border border-border text-xs font-semibold rounded-none"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={allocateMut.isPending || !Number(allocCredits)}
              onClick={() => allocateMut.mutate()}
              className="px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold rounded-none"
            >
              {allocateMut.isPending ? "Saving..." : "Apply Credits"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
