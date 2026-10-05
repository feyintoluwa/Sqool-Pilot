import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Loader2 } from "@/lib/icons";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

export default function DeleteAccountDialog({ open, onOpenChange }) {
  const [step, setStep] = useState(1); // 1 = confirm, 2 = verify email typed
  const [inputEmail, setInputEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleClose = () => {
    setStep(1);
    setInputEmail("");
    onOpenChange(false);
  };

  const handleDelete = async () => {
    setLoading(true);
    try {
      const user = await base44.auth.me();
      if (inputEmail.toLowerCase().trim() !== user.email.toLowerCase().trim()) {
        toast.error("Email does not match. Please try again.");
        setLoading(false);
        return;
      }
      // Permanently delete the account and all associated data
      const res = await base44.functions.invoke("deleteUserAccount", {});
      if (res.data?.error) throw new Error(res.data.error);
      toast.success("Your account has been permanently deleted. You will be logged out.");
      setTimeout(() => base44.auth.logout("/register"), 1500);
    } catch (err) {
      toast.error("Failed to delete account: " + (err?.message || "Unknown error"));
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Delete My Account
          </DialogTitle>
        </DialogHeader>

        {step === 1 ? (
          <>
            <div className="py-2 space-y-3">
              <p className="text-sm text-muted-foreground">
                This will permanently remove your account profile and role from Sqool Pilot. This action <strong className="text-foreground">cannot be undone</strong>.
              </p>
              <div className="rounded-xl bg-destructive/5 border border-destructive/20 p-3 text-sm text-destructive">
                Your account, school data, and login credentials will be permanently removed. You can register again with the same email afterwards.
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={handleClose} className="rounded-xl">Cancel</Button>
              <Button variant="destructive" onClick={() => setStep(2)} className="rounded-xl">
                Continue
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="py-2 space-y-4">
              <p className="text-sm text-muted-foreground">
                To confirm, please type your email address below:
              </p>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Your email address</Label>
                <Input
                  value={inputEmail}
                  onChange={(e) => setInputEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="rounded-xl h-10"
                  autoFocus
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setStep(1)} className="rounded-xl">Back</Button>
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={loading || !inputEmail}
                className="rounded-xl"
              >
                {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Deleting...</> : "Delete My Account"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}