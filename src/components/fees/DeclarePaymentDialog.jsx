import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Upload, X, ImageIcon } from "@/lib/icons";
import { base44 } from "@/api/base44Client";
import { uploadSchoolFileToR2 } from "@/lib/r2Client";
import { toast } from "sonner";
import { format } from "date-fns";

export default function DeclarePaymentDialog({
  open,
  onOpenChange,
  feeRecord,
  feeLabel,
  existingPayments = [],
  student,
  parentEmail,
  school,
  onSuccess,
}) {
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState("");
  const [receiptName, setReceiptName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const balance = feeRecord ? Math.max(0, (Number(feeRecord.amount_due) || 0) - (Number(feeRecord.amount_paid) || 0)) : 0;
  const pendingAmount = (existingPayments || [])
    .filter((p) => p && !p.is_voided && p.verification_status === "pending")
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const availableBalance = Math.max(0, balance - pendingAmount);

  const resetForm = () => {
    setAmount("");
    setPaymentDate(format(new Date(), "yyyy-MM-dd"));
    setMethod("bank_transfer");
    setReference("");
    setReceiptUrl("");
    setReceiptPreviewUrl("");
    setReceiptName("");
  };

  const handleClose = () => {
    resetForm();
    onOpenChange(false);
  };

  const handleUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { file_url, view_url } = await uploadSchoolFileToR2({
        file,
        schoolId: feeRecord?.school_id,
        category: "fee-receipts",
      });
      setReceiptUrl(file_url);
      setReceiptPreviewUrl(view_url || "");
      setReceiptName(file.name || "Receipt");
      toast.success("Receipt uploaded");
    } catch (e) {
      toast.error(e?.message || "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    const amt = parseFloat(amount);
    if (availableBalance <= 0) {
      toast.error("Your full remaining balance is already pending verification.");
      return;
    }
    if (!amt || amt <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (amt > availableBalance + 0.01) {
      toast.error(
        pendingAmount > 0
          ? `Amount cannot exceed ₦${availableBalance.toLocaleString()} (₦${pendingAmount.toLocaleString()} is already pending verification).`
          : "Amount cannot exceed the outstanding balance"
      );
      return;
    }
    if (!receiptUrl) {
      toast.error("Please upload a receipt or proof of payment");
      return;
    }

    setSubmitting(true);
    try {
      const created = await base44.entities.FeePayment.create({
        fee_record_id: feeRecord.id,
        student_id: feeRecord.student_id,
        school_id: feeRecord.school_id,
        amount: amt,
        payment_date: paymentDate,
        payment_method: method,
        reference_number: reference,
        receipt_url: receiptUrl,
        submitted_by_email: parentEmail,
        verification_status: "pending",
      });
      if (created?.id) {
        base44.functions
          .invoke("verifyFeePayment", { payment_id: created.id, action: "notify_submitted" })
          .catch(() => {});
      }
      toast.success("Payment submitted for verification");
      resetForm();
      onSuccess?.();
      onOpenChange(false);
    } catch (e) {
      toast.error("Failed to submit payment. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Declare payment</DialogTitle>
        </DialogHeader>
        {feeRecord && (
          <div className="space-y-4 py-2">
            <div className="p-3 rounded-xl bg-muted text-sm">
              <p className="font-medium">{student?.full_name || "Student"}</p>
              <p className="text-muted-foreground">{feeLabel || feeRecord.fee_name}</p>
              <p className="text-muted-foreground mt-1">Outstanding balance: <span className="font-semibold font-mono text-warning">₦{balance.toLocaleString()}</span></p>
              {pendingAmount > 0 && (
                <div className="mt-2 p-2 rounded-lg border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200">
                  <p className="font-semibold">
                    ₦{pendingAmount.toLocaleString()} is already awaiting verification.
                  </p>
                  <p>
                    {availableBalance > 0
                      ? `Remaining amount you can declare: ₦${availableBalance.toLocaleString()}.`
                      : "Wait for the school to verify your pending payment before submitting another."}
                  </p>
                </div>
              )}
            </div>

            {school?.bank_name && school?.bank_account_number && (
              <div className="p-3 border border-[#0A52D4]/30 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-wider text-[#0A52D4] dark:text-[#93B4FF]">
                    School Bank Details
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(school.bank_account_number);
                      toast.success("Account number copied");
                    }}
                    className="px-2 py-0.5 bg-[#0A52D4] text-white font-semibold hover:bg-[#0844B3]"
                  >
                    Copy No.
                  </button>
                </div>
                <p className="font-semibold text-foreground">
                  {school.bank_name} · <span className="font-mono">{school.bank_account_number}</span>
                </p>
                {school.bank_account_name && (
                  <p className="text-muted-foreground">{school.bank_account_name}</p>
                )}
                {school.bank_payment_note && (
                  <p className="text-muted-foreground italic">{school.bank_payment_note}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Amount (₦)</Label>
                <Input
                  className="mt-1.5 h-10 rounded-xl"
                  type="number"
                  placeholder={balance.toString()}
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                />
              </div>
              <div>
                <Label>Payment Date</Label>
                <Input
                  className="mt-1.5 h-10 rounded-xl"
                  type="date"
                  value={paymentDate}
                  onChange={e => setPaymentDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label>Payment Method</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Reference Number (optional)</Label>
              <Input
                className="mt-1.5 h-10 rounded-xl"
                placeholder="e.g. TXN-12345"
                value={reference}
                onChange={e => setReference(e.target.value)}
              />
            </div>

            <div>
              <Label>Receipt / Proof of Payment</Label>
              {!receiptUrl ? (
                <label className="mt-1.5 flex flex-col items-center justify-center gap-2 h-28 rounded-xl border-2 border-dashed border-border cursor-pointer hover:bg-muted/50 transition-colors">
                  {uploading ? (
                    <div className="text-sm text-muted-foreground">Uploading...</div>
                  ) : (
                    <>
                      <Upload className="h-5 w-5 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">Tap to upload receipt</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    disabled={uploading}
                    onChange={e => handleUpload(e.target.files?.[0])}
                  />
                </label>
              ) : (
                <div className="mt-1.5 relative rounded-xl border overflow-hidden">
                  {receiptPreviewUrl && !/\.pdf$/i.test(receiptName || receiptUrl) ? (
                    <img src={receiptPreviewUrl} alt="Receipt" className="w-full h-28 object-cover" />
                  ) : (
                    <div className="w-full h-24 bg-muted/50 flex flex-col items-center justify-center gap-1 px-4 text-center">
                      <ImageIcon className="h-5 w-5 text-primary" />
                      <span className="text-xs font-medium truncate max-w-full">{receiptName || "Receipt uploaded"}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptUrl("");
                      setReceiptPreviewUrl("");
                      setReceiptName("");
                    }}
                    className="absolute top-1.5 right-1.5 h-7 w-7 rounded-lg bg-background/90 flex items-center justify-center hover:bg-background"
                    aria-label="Remove receipt"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 px-2 py-0.5 rounded-md bg-background/90 text-xs text-muted-foreground">
                    <ImageIcon className="h-3 w-3" /> Receipt attached
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            loading={submitting}
            disabled={
              availableBalance <= 0 ||
              !amount ||
              parseFloat(amount) <= 0 ||
              !receiptUrl ||
              uploading
            }
          >
            {submitting ? "Submitting..." : "Submit for verification"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}