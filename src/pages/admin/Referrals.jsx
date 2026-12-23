import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/shared/PageHeader";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ThumbsUp, ThumbsDown, Gift, CheckCircle, Clock, Search } from "@/lib/icons";
import { toast } from "sonner";
import { format } from "date-fns";

const STATUS_CONFIG = {
  pending:    { label: "Pending",    color: "bg-amber-100 text-amber-700" },
  successful: { label: "Successful", color: "bg-emerald-100 text-emerald-700" },
  rejected:   { label: "Rejected",    color: "bg-red-100 text-red-700" },
};

const REWARD_CONFIG = {
  none:     { label: "No Reward",   color: "bg-muted text-muted-foreground" },
  pending:  { label: "Awaiting Decision", color: "bg-amber-100 text-amber-700" },
  approved: { label: "Approved",    color: "bg-blue-100 text-blue-700" },
  rejected: { label: "Rejected",    color: "bg-red-100 text-red-700" },
  applied:  { label: "Applied",     color: "bg-emerald-100 text-emerald-700" },
};

export default function Referrals() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [notes, setNotes] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  const { data, isLoading } = useQuery({
    queryKey: ["platform-referrals"],
    queryFn: async () => {
      const res = await base44.entities.Referral.list("-created_date", 200);
      return res.items || res || [];
    },
  });

  const rewardMutation = useMutation({
    mutationFn: ({ referral_id, action, notes }) =>
      base44.functions.invoke("manageReferral", { action, referral_id, notes }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["platform-referrals"] });
      setSelected(null);
      setNotes("");
      const labels = { approve_reward: "Reward approved", reject_reward: "Reward rejected", apply_reward: "Reward applied" };
      toast.success(labels[vars.action] || "Done");
    },
    onError: (err) => toast.error(err.message || "Action failed"),
  });

  const handleAction = (action) => {
    if (!selected) return;
    rewardMutation.mutate({ referral_id: selected.id, action, notes });
  };

  const referrals = (data || []).filter((r) => {
    const matchesSearch =
      r.referrer_school_name?.toLowerCase().includes(search.toLowerCase()) ||
      r.referred_school_name?.toLowerCase().includes(search.toLowerCase()) ||
      r.referral_code?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = filterStatus === "all" || r.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  if (isLoading) return <PageSkeleton variant="plain" rows={5} label="Loading referrals" />;

  return (
    <div>
      <PageHeader title="Referrals" description="Review school referrals and approve referral rewards" />

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            placeholder="Search by school name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 h-9 rounded-lg border border-input bg-transparent text-sm"
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {["all", "pending", "successful", "rejected"].map((s) => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                filterStatus === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {s === "all" ? "All" : STATUS_CONFIG[s]?.label || s}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="border border-border overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-sm">
            <thead className="bg-muted border-b sticky top-0 z-10">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Referrer</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Referred School</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Code</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Status</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Reward</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Dates</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {referrals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-muted-foreground">No referrals found.</td>
                </tr>
              ) : (
                referrals.map((r) => {
                  const sConf = STATUS_CONFIG[r.status] || STATUS_CONFIG.pending;
                  const rConf = REWARD_CONFIG[r.reward_status] || REWARD_CONFIG.none;
                  return (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-medium">{r.referrer_school_name || "—"}</td>
                      <td className="px-4 py-3">{r.referred_school_name || "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs">{r.referral_code}</td>
                      <td className="px-4 py-3"><Badge className={`${sConf.color} text-xs`}>{sConf.label}</Badge></td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <Badge className={`${rConf.color} text-xs`}>{rConf.label}</Badge>
                          {(r.referred_plan || r.reward_days_earned > 0) && (
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {r.referred_plan ? `${r.referred_plan} → ${r.referrer_plan || "?"}` : ""}
                              {r.reward_days_earned > 0 ? ` (+${r.reward_days_earned}d)` : ""}
                            </span>
                          )}
                          {Array.isArray(r.fraud_flags) && r.fraud_flags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {r.fraud_flags.map((flag) => (
                                <Badge key={flag} className="bg-red-100 text-red-700 text-[10px] px-1.5 py-0">
                                  {flag.replace(/_/g, " ")}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <div>Referred: {r.date_referred ? format(new Date(r.date_referred), "dd MMM yy") : "—"}</div>
                        {r.date_converted && <div>Converted: {format(new Date(r.date_converted), "dd MMM yy")}</div>}
                        {r.reward_applied_date && <div>Reward: {format(new Date(r.reward_applied_date), "dd MMM yy")}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg h-7 text-xs gap-1"
                          onClick={() => { setSelected(r); setNotes(""); }}
                        >
                          <Gift className="h-3 w-3" /> Review
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Modal */}
      <Dialog open={!!selected} onOpenChange={() => { setSelected(null); setNotes(""); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Review Referral — {selected?.referral_code}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Referrer:</span> <span className="font-medium ml-1">{selected.referrer_school_name}</span></div>
                <div><span className="text-muted-foreground">Referred:</span> <span className="font-medium ml-1">{selected.referred_school_name}</span></div>
                <div><span className="text-muted-foreground">Status:</span> <Badge className={`${STATUS_CONFIG[selected.status]?.color} text-xs ml-1`}>{STATUS_CONFIG[selected.status]?.label}</Badge></div>
                <div><span className="text-muted-foreground">Reward:</span> <Badge className={`${REWARD_CONFIG[selected.reward_status]?.color} text-xs ml-1`}>{REWARD_CONFIG[selected.reward_status]?.label}</Badge></div>
                {selected.date_referred && <div><span className="text-muted-foreground">Date referred:</span> <span className="ml-1">{format(new Date(selected.date_referred), "dd MMM yyyy")}</span></div>}
                {selected.date_converted && <div><span className="text-muted-foreground">Date converted:</span> <span className="ml-1">{format(new Date(selected.date_converted), "dd MMM yyyy")}</span></div>}
                {selected.reward_approved_by && <div className="col-span-2"><span className="text-muted-foreground">Approved by:</span> <span className="ml-1">{selected.reward_approved_by}</span></div>}
                {(selected.referred_plan || selected.referrer_plan || selected.reward_days_earned > 0) && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Plan / Reward:</span>{" "}
                    <span className="font-mono text-xs ml-1">
                      {selected.referred_plan || "?"} → {selected.referrer_plan || "?"} · +
                      {selected.reward_days_earned || 30} free days
                    </span>
                  </div>
                )}
              </div>

              {Array.isArray(selected.fraud_flags) && selected.fraud_flags.length > 0 && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800 space-y-1">
                  <p className="font-semibold">Anti-Fraud Flags Detected</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.fraud_flags.map((flag) => (
                      <Badge key={flag} className="bg-red-100 text-red-800 text-xs">
                        {flag.replace(/_/g, " ")}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {selected.notes && (
                <div className="rounded-lg bg-muted p-2.5 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Notes:</span> {selected.notes}
                </div>
              )}

              {selected.reward_status === "pending" && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800 flex items-start gap-2">
                  <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Reward Decision Required</p>
                    <p className="text-xs mt-0.5">
                      Approving will add +{selected.reward_days_earned || 30} free day(s) to the referrer&apos;s subscription if it&apos;s active. If the referrer has no active subscription, the reward will be banked as approved and auto-applied when they subscribe.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <Label className="text-xs">Notes (optional)</Label>
                <Textarea
                  placeholder="Add a note for this action..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 rounded-xl text-sm resize-none h-20"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {selected.reward_status === "pending" && (
                  <>
                    <Button
                      onClick={() => handleAction("approve_reward")}
                      disabled={rewardMutation.isPending}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    >
                      <ThumbsUp className="h-4 w-4" /> Approve Reward
                    </Button>
                    <Button
                      onClick={() => handleAction("reject_reward")}
                      disabled={rewardMutation.isPending}
                      variant="outline"
                      className="rounded-xl border-red-300 text-red-600 hover:bg-red-50 gap-1.5"
                    >
                      <ThumbsDown className="h-4 w-4" /> Reject Reward
                    </Button>
                  </>
                )}
                {selected.reward_status === "approved" && (
                  <Button
                    onClick={() => handleAction("apply_reward")}
                    disabled={rewardMutation.isPending}
                    className="rounded-xl bg-primary hover:bg-primary-deep text-primary-foreground gap-1.5"
                  >
                    <CheckCircle className="h-4 w-4" /> Apply Free Month
                  </Button>
                )}
                <Button variant="ghost" className="rounded-xl" onClick={() => setSelected(null)}>Cancel</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}