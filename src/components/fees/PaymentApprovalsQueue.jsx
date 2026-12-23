import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useR2Url } from "@/lib/r2Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { toArray, getFeeDisplayMeta } from "@/lib/feeUtils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { CheckCircle2, XCircle, Clock, ImageIcon, Receipt } from "@/lib/icons";
import { toast } from "sonner";
import EmptyState from "@/components/shared/EmptyState";

const METHOD_LABELS = {
  bank_transfer: "Bank Transfer",
  cash: "Cash",
  online: "Online",
};

export default function PaymentApprovalsQueue() {
  const { school } = useSchoolContext();
  const schoolId = school?.id;
  const qc = useQueryClient();
  const [receiptView, setReceiptView] = useState(null);
  const resolvedReceiptView = useR2Url(receiptView);
  const [rejectDialog, setRejectDialog] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [processing, setProcessing] = useState(null);

  const { data: pendingPayments = [], isLoading } = useQuery({
    queryKey: ["fee_payments_pending", schoolId],
    queryFn: () =>
      base44.entities.FeePayment.filter(
        { school_id: schoolId, verification_status: "pending" },
        undefined,
        2000
      ).then(toArray),
    enabled: !!schoolId,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", schoolId],
    queryFn: () =>
      base44.entities.Student.filter({ school_id: schoolId }, undefined, 5000).then(toArray),
    enabled: !!schoolId,
  });

  const { data: feeRecords = [] } = useQuery({
    queryKey: ["fee_records_all", schoolId],
    queryFn: () =>
      base44.entities.FeeRecord.filter({ school_id: schoolId }, undefined, 5000).then(toArray),
    enabled: !!schoolId,
  });

  const { data: fees = [] } = useQuery({
    queryKey: ["fees", schoolId],
    queryFn: () =>
      base44.entities.Fee.filter({ school_id: schoolId }, undefined, 1000).then(toArray),
    enabled: !!schoolId,
  });

  const studentMap = useMemo(() => Object.fromEntries(students.map(s => [s.id, s])), [students]);
  const recordMap = useMemo(() => Object.fromEntries(feeRecords.map(r => [r.id, r])), [feeRecords]);
  const feeById = useMemo(() => new Map(fees.map(f => [f.id, f])), [fees]);

  const handleApprove = async (payment) => {
    setProcessing(payment.id);
    try {
      await base44.functions.invoke("verifyFeePayment", {
        payment_id: payment.id,
        action: "approve",
      });
      toast.success("Payment approved and applied to fee record");
      qc.invalidateQueries({ queryKey: ["fee_payments_pending"] });
      qc.invalidateQueries({ queryKey: ["fee_payments"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      qc.invalidateQueries({ queryKey: ["fee_payments_parent"] });
      qc.invalidateQueries({ queryKey: ["fees-alerts"] });
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Failed to approve payment");
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async () => {
    if (!rejectDialog) return;
    setProcessing(rejectDialog.id);
    try {
      await base44.functions.invoke("verifyFeePayment", {
        payment_id: rejectDialog.id,
        action: "reject",
        rejection_reason: rejectReason,
      });
      toast.success("Payment rejected. Parent will be notified.");
      qc.invalidateQueries({ queryKey: ["fee_payments_pending"] });
      qc.invalidateQueries({ queryKey: ["fee_payments"] });
      qc.invalidateQueries({ queryKey: ["fee_payments_parent"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      qc.invalidateQueries({ queryKey: ["fees-alerts"] });
      setRejectDialog(null);
      setRejectReason("");
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Failed to reject payment");
    } finally {
      setProcessing(null);
    }
  };

  if (isLoading) {
    return <div className="text-muted-foreground text-sm">Loading...</div>;
  }

  if (pendingPayments.length === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="No pending approvals"
        description="Parent-declared payments awaiting verification will appear here."
      />
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Clock className="h-4 w-4 text-warning" />
        <p className="text-sm text-muted-foreground">
          {pendingPayments.length} payment{pendingPayments.length !== 1 ? "s" : ""} awaiting verification
        </p>
      </div>

      <div className="space-y-3">
        {pendingPayments.map(payment => {
          const student = studentMap[payment.student_id];
          const record = recordMap[payment.fee_record_id];
          const feeMeta = record ? getFeeDisplayMeta(record, feeById) : null;
          return (
            <Card key={payment.id} className="border shadow-sm">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm">{student?.full_name || "Unknown student"}</p>
                    <p className="text-xs text-muted-foreground">{feeMeta?.fullLabel || "Fee record"}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold font-mono">₦{(payment.amount || 0).toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">{payment.payment_date}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 mt-3 flex-wrap">
                  <span className="text-xs px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                    {METHOD_LABELS[payment.payment_method] || payment.payment_method}
                  </span>
                  {payment.reference_number && (
                    <span className="text-xs text-muted-foreground">Ref: {payment.reference_number}</span>
                  )}
                  <span className="text-xs text-muted-foreground">by {payment.submitted_by_email || "—"}</span>
                </div>

                {payment.receipt_url && (
                  <button
                    onClick={() => setReceiptView(payment.receipt_url)}
                    className="mt-3 flex items-center gap-1.5 text-xs text-primary hover:underline"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    View receipt
                  </button>
                )}

                <div className="flex items-center gap-2 mt-4">
                  <Button
                    size="sm"
                    onClick={() => handleApprove(payment)}
                    loading={processing === payment.id}
                    disabled={processing === payment.id}
                    className="h-8"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => { setRejectDialog(payment); setRejectReason(""); }}
                    disabled={processing === payment.id}
                    className="h-8"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Receipt viewer */}
      <Dialog open={!!receiptView} onOpenChange={() => setReceiptView(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Payment receipt</DialogTitle></DialogHeader>
          {receiptView && (
            !resolvedReceiptView ? (
              <div className="py-10 text-center text-xs text-muted-foreground">Loading receipt…</div>
            ) : receiptView.match(/\.(pdf)$/i) ? (
              <iframe src={resolvedReceiptView} title="Receipt" className="w-full h-[60vh] border" />
            ) : (
              <img src={resolvedReceiptView} alt="Receipt" className="w-full rounded-xl border" />
            )
          )}
        </DialogContent>
      </Dialog>

      {/* Reject dialog */}
      <Dialog open={!!rejectDialog} onOpenChange={() => setRejectDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Reject payment</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              The parent will be notified that this payment was not approved.
            </p>
            <div>
              <Label>Reason (optional)</Label>
              <Input
                className="mt-1.5 h-10 rounded-xl"
                placeholder="e.g. Receipt unclear, amount mismatch"
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialog(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              loading={processing === rejectDialog?.id}
            >
              Reject payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}