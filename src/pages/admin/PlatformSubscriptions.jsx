import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useR2Url } from "@/lib/r2Client";
import PageHeader from "@/components/shared/PageHeader";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import ManualSubscriptionDialog from "@/components/subscription/ManualSubscriptionDialog";
import {
  CheckCircle, Clock, AlertTriangle, Search, Eye, ThumbsUp, ThumbsDown, Ban, ExternalLink, Plus, CalendarPlus
} from "@/lib/icons";
import { toast } from "sonner";
import { format } from "date-fns";

const STATUS_CONFIG = {
  trial:           { label: "Trial",            color: "bg-primary/10 text-primary" },
  active:          { label: "Active",           color: "bg-emerald-100 text-emerald-700" },
  pending_payment: { label: "Pending Approval", color: "bg-amber-100 text-amber-700" },
  expired:         { label: "Expired",          color: "bg-red-100 text-red-700" },
  suspended:       { label: "Suspended",        color: "bg-red-100 text-red-700" },
};

export default function PlatformSubscriptions() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const resolvedProofUrl = useR2Url(selected?.payment_proof_url);
  const [notes, setNotes] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showManualDialog, setShowManualDialog] = useState(false);
  const [extendMonths, setExtendMonths] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["platform-subscriptions"],
    queryFn: async () => {
      const res = await base44.functions.invoke("getAllSubscriptions", {});
      return res.data.subscriptions || [];
    },
  });

  const actionMutation = useMutation({
    mutationFn: ({ subscription_id, action, notes }) =>
      base44.functions.invoke("approveSubscription", { subscription_id, action, notes }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["platform-subscriptions"] });
      setSelected(null);
      setNotes("");
      const labels = { approve: "Approved", reject: "Rejected", suspend: "Suspended", expire: "Marked expired" };
      toast.success(`${labels[vars.action] || "Done"} successfully`);
    },
    onError: (err) => toast.error(err.message),
  });

  const manageMutation = useMutation({
    mutationFn: (payload) => base44.functions.invoke("manageSubscription", payload),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["platform-subscriptions"] });
      if (vars.action !== "extend") {
        setSelected(null);
        setNotes("");
      }
      setExtendMonths(1);
      const labels = { extend: "Subscription extended", cancel: "Subscription cancelled", suspend: "Suspended" };
      toast.success(labels[vars.action] || "Done");
    },
    onError: (err) => toast.error(err.message || "Action failed"),
  });

  const handleAction = (action) => {
    if (!selected) return;
    actionMutation.mutate({ subscription_id: selected.id, action, notes });
  };

  const handleExtend = () => {
    if (!selected || !extendMonths) return;
    manageMutation.mutate({
      action: "extend",
      subscription_id: selected.id,
      duration_months: parseInt(extendMonths, 10) || 1,
      notes,
    });
  };

  const handleCancel = () => {
    if (!selected) return;
    manageMutation.mutate({ action: "cancel", subscription_id: selected.id, notes });
  };

  const subscriptions = (data || []).filter((s) => {
    const matchesSearch =
      s.school_name?.toLowerCase().includes(search.toLowerCase()) ||
      s.admin_email?.toLowerCase().includes(search.toLowerCase()) ||
      s.school_username?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = filterStatus === "all" || s.subscription_status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  if (isLoading)
    return <PageSkeleton variant="plain" rows={5} label="Loading subscriptions" />;

  return (
    <div>
      <PageHeader
        title="Platform Subscriptions"
        description="Review and approve school subscription payments"
        actions={
          <Button onClick={() => setShowManualDialog(true)} className="rounded-lg gap-1.5">
            <Plus className="h-4 w-4" /> New Subscription
          </Button>
        }
      />

      <ManualSubscriptionDialog open={showManualDialog} onOpenChange={setShowManualDialog} />

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by school name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 rounded-xl"
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {["all", "pending_payment", "active", "trial", "expired", "suspended"].map((s) => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                filterStatus === s
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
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
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">School</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Plan</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Status</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Billing</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Expiry</th>
                <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-muted-foreground">No subscriptions found.</td>
                </tr>
              ) : (
                subscriptions.map((sub) => {
                  const conf = STATUS_CONFIG[sub.subscription_status] || STATUS_CONFIG.trial;
                  return (
                    <tr key={sub.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium">{sub.school_name}</div>
                        <div className="text-xs text-muted-foreground">{sub.admin_email}</div>
                      </td>
                      <td className="px-4 py-3 capitalize font-medium">{sub.current_plan || "basic"}</td>
                      <td className="px-4 py-3">
                        <Badge className={`${conf.color} text-xs`}>{conf.label}</Badge>
                        {sub.requested_plan && sub.subscription_status === "pending_payment" && (
                          <div className="text-xs text-muted-foreground mt-0.5">
                            Requesting: <span className="font-semibold capitalize">{sub.requested_plan}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 capitalize text-muted-foreground">{sub.billing_mode || "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {sub.expiry_date ? format(new Date(sub.expiry_date), "dd MMM yyyy") : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg h-7 text-xs gap-1"
                          onClick={() => { setSelected(sub); setNotes(""); }}
                        >
                          <Eye className="h-3 w-3" /> Review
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
            <DialogTitle>Review Subscription — {selected?.school_name}</DialogTitle>
          </DialogHeader>

          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Status:</span> <Badge className={`${STATUS_CONFIG[selected.subscription_status]?.color} text-xs ml-1`}>{STATUS_CONFIG[selected.subscription_status]?.label}</Badge></div>
                <div><span className="text-muted-foreground">Current Plan:</span> <span className="font-semibold capitalize ml-1">{selected.current_plan}</span></div>
                {selected.requested_plan && (
                  <div><span className="text-muted-foreground">Requested Plan:</span> <span className="font-semibold capitalize ml-1">{selected.requested_plan}</span></div>
                )}
                <div><span className="text-muted-foreground">Billing:</span> <span className="capitalize ml-1">{selected.billing_mode || "—"}</span></div>
                <div><span className="text-muted-foreground">Payment:</span> <span className="capitalize ml-1">{selected.payment_method ? selected.payment_method.replace("_", " ") : "—"}</span></div>
                {selected.payment_reference && (
                  <div className="col-span-2"><span className="text-muted-foreground">Ref:</span> <span className="font-mono ml-1">{selected.payment_reference}</span></div>
                )}
                {selected.expiry_date && (
                  <div><span className="text-muted-foreground">Expires:</span> <span className="ml-1">{format(new Date(selected.expiry_date), "dd MMM yyyy")}</span></div>
                )}
                {selected.start_date && (
                  <div><span className="text-muted-foreground">Start:</span> <span className="ml-1">{format(new Date(selected.start_date), "dd MMM yyyy")}</span></div>
                )}
                {selected.approved_by && (
                  <div className="col-span-2"><span className="text-muted-foreground">Approved by:</span> <span className="ml-1">{selected.approved_by}</span>{selected.approved_at && <span className="text-muted-foreground ml-1">· {format(new Date(selected.approved_at), "dd MMM yyyy")}</span>}</div>
                )}
              </div>

              {/* Payment proof */}
              {selected.payment_proof_url && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1.5">Payment Proof</p>
                  {resolvedProofUrl ? (
                    <a
                      href={resolvedProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-primary text-sm hover:underline"
                    >
                      <ExternalLink className="h-4 w-4" /> View Payment Proof
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">Loading secure proof link…</span>
                  )}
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
                {selected.subscription_status === "pending_payment" && (
                  <>
                    <Button
                      onClick={() => handleAction("approve")}
                      disabled={actionMutation.isPending}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    >
                      <ThumbsUp className="h-4 w-4" /> Approve
                    </Button>
                    <Button
                      onClick={() => handleAction("reject")}
                      disabled={actionMutation.isPending}
                      variant="outline"
                      className="rounded-xl border-red-300 text-red-600 hover:bg-red-50 gap-1.5"
                    >
                      <ThumbsDown className="h-4 w-4" /> Reject
                    </Button>
                  </>
                )}
                {selected.subscription_status === "active" && (
                  <>
                    <div className="flex items-center gap-2 mr-auto">
                      <Input
                        type="number"
                        min="1"
                        value={extendMonths}
                        onChange={(e) => setExtendMonths(e.target.value)}
                        className="w-20 h-9 rounded-lg"
                      />
                      <Button
                        onClick={handleExtend}
                        disabled={manageMutation.isPending}
                        variant="outline"
                        className="rounded-xl gap-1.5"
                      >
                        <CalendarPlus className="h-4 w-4" /> Extend
                      </Button>
                    </div>
                    <Button
                      onClick={() => handleAction("suspend")}
                      disabled={actionMutation.isPending}
                      variant="outline"
                      className="rounded-xl border-red-300 text-red-600 hover:bg-red-50 gap-1.5"
                    >
                      <Ban className="h-4 w-4" /> Suspend
                    </Button>
                    <Button
                      onClick={handleCancel}
                      disabled={manageMutation.isPending}
                      variant="outline"
                      className="rounded-xl border-red-300 text-red-600 hover:bg-red-50 gap-1.5"
                    >
                      Cancel Subscription
                    </Button>
                  </>
                )}
                <Button variant="ghost" className="rounded-xl" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}