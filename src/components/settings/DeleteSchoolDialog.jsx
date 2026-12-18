import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Mail, Trash2 } from "@/lib/icons";
import { toast } from "sonner";

export default function DeleteSchoolDialog({ open, onOpenChange, school, deleteType }) {
  // deleteType: "data" | "account"
  const [step, setStep] = useState(0); // 0 = are you sure, 1 = type phrase, 2 = enter code
  const [phraseInput, setPhraseInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [sentEmail, setSentEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const expectedPhrase = deleteType === "data" ? "deletemyschooldata" : "deletemyschoolaccount";
  const actionLabel = deleteType === "data" ? "Delete School Data" : "Delete School Account";

  const handleClose = () => {
    setStep(0);
    setPhraseInput("");
    setCodeInput("");
    setSentEmail("");
    setLoading(false);
    onOpenChange(false);
  };

  const handleSendCode = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("sendDeleteVerificationCode", {
        school_id: school.id,
        delete_type: deleteType,
      });
      if (res.data?.error) throw new Error(res.data.error);
      setSentEmail(res.data.email);
      setStep(2);
      toast.success(`Verification code sent to ${res.data.email}`);
    } catch (err) {
      toast.error(err.message || "Failed to send verification code");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (codeInput.trim().length < 6) {
      toast.error("Please enter the 6-digit verification code");
      return;
    }
    setLoading(true);
    try {
      const res = await base44.functions.invoke("executeSchoolDeletion", {
        school_id: school.id,
        code: codeInput.trim(),
        delete_type: deleteType,
      });
      if (res.data?.error) throw new Error(res.data.error);
      toast.success(deleteType === "data" ? "All school data deleted successfully" : "School account deleted successfully");
      handleClose();
      // Redirect to landing after account deletion
      if (deleteType === "account") {
        setTimeout(() => { window.location.href = "/create-account"; }, 1500);
      }
    } catch (err) {
      toast.error(err.message || "Deletion failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <Trash2 className="h-5 w-5" />{actionLabel}
          </DialogTitle>
        </DialogHeader>

        {step === 0 && (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/30">
              <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-destructive text-sm">Are you absolutely sure?</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {deleteType === "data"
                    ? "This will permanently delete all students, teachers, parents, grades, attendance, fees, and every linked user account under this school. This cannot be undone."
                    : "This will permanently delete the entire school account, all its data, and all associated user accounts (teachers, admins, parents). Everyone will lose access and need to create new accounts."}
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/30">
              <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-destructive text-sm">This action is irreversible</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {deleteType === "data"
                    ? "All students, teachers, grades, attendance, fees, and related records will be permanently deleted. The school account will remain."
                    : "The entire school account and all its data will be permanently deleted. You will lose access immediately."}
                </p>
              </div>
            </div>
            <div>
              <Label className="text-sm">
                To confirm, type <span className="font-mono font-bold text-destructive">{expectedPhrase}</span> below:
              </Label>
              <Input
                className="mt-2 h-10 rounded-xl font-mono"
                placeholder={expectedPhrase}
                value={phraseInput}
                onChange={(e) => setPhraseInput(e.target.value)}
                autoComplete="off"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              A 6-digit verification code will be sent to <strong>{school?.admin_email || "your registered email address"}</strong>.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-primary-tint border border-primary-tint-strong">
              <Mail className="h-5 w-5 text-primary shrink-0" />
              <p className="text-sm text-primary-deep">
                A 6-digit code was sent to <strong>{sentEmail}</strong>. It expires in 10 minutes.
              </p>
            </div>
            <div>
              <Label>Verification Code</Label>
              <Input
                className="mt-2 h-10 rounded-xl font-mono tracking-widest text-center text-lg"
                placeholder="000000"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                maxLength={6}
                autoComplete="off"
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleClose} disabled={loading} className="rounded-xl">
            Cancel
          </Button>
          {step === 0 ? (
            <Button
              variant="destructive"
              className="rounded-xl"
              onClick={() => setStep(1)}
            >
              Yes, proceed
            </Button>
          ) : step === 1 ? (
            <Button
              variant="destructive"
              className="rounded-xl"
              disabled={phraseInput !== expectedPhrase || loading}
              onClick={handleSendCode}
            >
              {loading ? "Sending..." : "Send Verification Code"}
            </Button>
          ) : (
            <Button
              variant="destructive"
              className="rounded-xl"
              disabled={codeInput.length < 6 || loading}
              onClick={handleConfirmDelete}
            >
              {loading ? "Deleting..." : `Confirm ${actionLabel}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}