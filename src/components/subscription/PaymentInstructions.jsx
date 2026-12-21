import { useState, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { base44 } from "@/api/base44Client";
import { uploadSchoolFileToR2 } from "@/lib/r2Client";
import { Copy, Upload, Send, ArrowLeft, CheckCircle, Building2, CreditCard, Hash } from "@/lib/icons";
import { PLANS, PAYMENT_INFO } from "@/lib/subscriptionConfig";
import { toast } from "sonner";

export default function PaymentInstructions({ selectedPlan, billingMode = "monthly", subscription, schoolId, onBack, onSubmitted }) {
  const plan = PLANS[selectedPlan];
  const price = plan?.price?.[billingMode] || plan?.price?.monthly || 0;
  const [reference, setReference] = useState("");
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef(null);

  const copy = (text) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File too large (max 5MB)");
      return;
    }
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    if (!reference.trim()) { toast.error("Please enter a payment reference"); return; }
    setSubmitting(true);
    let proofUrl = "";
    if (proofFile) {
      try {
        const { file_url } = await uploadSchoolFileToR2({
          file: proofFile,
          schoolId,
          category: "billing-proofs",
        });
        proofUrl = file_url;
      } catch (err) {
        toast.error(err?.message || "Could not upload payment proof.");
        setSubmitting(false);
        return;
      }
    }
    const today = new Date().toISOString().split("T")[0];
    let subId = subscription?.id;
    if (subscription) {
      await base44.entities.Subscription.update(subscription.id, {
        requested_plan: selectedPlan,
        subscription_status: "pending_payment",
        payment_reference: reference,
        payment_proof_url: proofUrl,
        billing_mode: billingMode,
      });
    } else {
      const created = await base44.entities.Subscription.create({
        school_id: schoolId,
        current_plan: "basic",
        requested_plan: selectedPlan,
        subscription_status: "pending_payment",
        start_date: today,
        billing_mode: billingMode,
        payment_reference: reference,
        payment_proof_url: proofUrl,
      });
      subId = created?.id;
    }

    // Notify platform owner in background
    if (subId) {
      base44.functions.invoke("notifyPaymentSubmitted", { subscription_id: subId }).catch(() => {});
    }

    toast.success("Payment submitted for verification! Your subscription will unlock shortly.", { duration: 6000 });
    setSubmitting(false);
    onSubmitted?.();
  };

  return (
    <div className="max-w-lg mx-auto">
      <Button variant="ghost" onClick={onBack} className="mb-4 rounded-xl text-muted-foreground">
        <ArrowLeft className="h-4 w-4 mr-2" /> Back to plans
      </Button>

      <Card className="border-0 shadow-lg p-6 space-y-6">
        <div>
          <Badge className="bg-primary-tint text-primary-deep text-xs mb-2 capitalize">{plan?.name} Plan</Badge>
          <h2 className="text-xl font-bold">Payment Instructions</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Transfer <strong>{plan?.currency}{price?.toLocaleString()}</strong> to the account below and submit your payment proof.
          </p>
        </div>

        {/* Bank details */}
        <div className="rounded-xl bg-muted/50 border border-border p-4 space-y-3">
          {[
            { icon: Building2, label: "Bank Name", value: PAYMENT_INFO.bankName },
            { icon: Hash, label: "Account Number", value: PAYMENT_INFO.accountNumber },
            { icon: CreditCard, label: "Account Name", value: PAYMENT_INFO.accountName },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="text-sm font-semibold">{value}</p>
                </div>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copy(value)}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div>
              <p className="text-[11px] text-muted-foreground">Amount</p>
              <p className="text-lg font-bold text-primary-deep">{plan?.currency}{price?.toLocaleString()}</p>
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copy(String(price))}>
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Reference */}
        <div>
          <Label>Payment Reference / Transaction ID</Label>
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. TXN-20250512-001"
            className="mt-1.5 h-10 rounded-xl"
          />
        </div>

        {/* Upload proof */}
        <div>
          <Label>Upload Payment Proof</Label>
          <p className="text-xs text-muted-foreground mb-2">Screenshot or receipt (optional, max 5MB)</p>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={handleFileSelect} />
          {proofPreview ? (
            <div className="flex items-center gap-3 p-3 rounded-xl border border-border bg-muted/30">
              <img src={proofPreview} alt="Proof" className="h-14 w-14 object-cover rounded-lg border" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{proofFile?.name}</p>
                <p className="text-xs text-muted-foreground">{(proofFile?.size / 1024).toFixed(0)}KB</p>
              </div>
              <Button variant="outline" size="sm" className="rounded-lg" onClick={() => fileRef.current?.click()}>Change</Button>
            </div>
          ) : (
            <Button variant="outline" className="rounded-xl" onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4 mr-2" /> Select File
            </Button>
          )}
        </div>

        {/* Submit */}
        <Button
          onClick={handleSubmit}
          loading={submitting}
          disabled={!reference.trim()}
          className="w-full h-11 rounded-xl font-semibold"
        >
          <Send className="h-4 w-4" />
          {submitting ? "Submitting..." : "Submit for Verification"}
        </Button>
      </Card>
    </div>
  );
}