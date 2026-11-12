import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Ban, CheckCircle } from "@/lib/icons";

/**
 * Suspending a school blocks every one of its accounts, so the operator has to
 * retype the school's username before the action is accepted.
 */
export default function SchoolStatusDialog({ open, onOpenChange, school, mode = "suspend", onSubmit, isPending }) {
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) {
      setTyped("");
      setReason("");
    }
  }, [open]);

  const isSuspend = mode === "suspend";
  const confirmed = !isSuspend || typed.trim().toLowerCase() === (school?.username || "").toLowerCase();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-none">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {isSuspend ? <Ban className="h-4 w-4 text-destructive" /> : <CheckCircle className="h-4 w-4 text-emerald-600" />}
            {isSuspend ? "Suspend school" : "Reactivate school"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isSuspend
              ? "Every administrator, teacher, parent and student at this school will lose access immediately. Records are kept."
              : "All accounts at this school will be able to sign in again."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="border border-border bg-muted/40 px-3 py-2">
            <p className="text-[13px] font-medium text-ink">{school?.name}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{school?.username}</p>
          </div>

          {isSuspend && (
            <div>
              <Label className="text-[11px]">
                Type <span className="font-mono">{school?.username}</span> to confirm
              </Label>
              <Input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                className="mt-1 h-9 rounded-none font-mono text-xs"
                placeholder={school?.username}
                autoComplete="off"
              />
            </div>
          )}

          <div>
            <Label className="text-[11px]">Reason (recorded in the audit trail)</Label>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="mt-1 h-16 resize-none rounded-none text-xs"
              placeholder={isSuspend ? "Outstanding payment, policy breach, requested closure…" : "Payment received, issue resolved…"}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-none" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className={`rounded-none ${isSuspend ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}`}
            disabled={!confirmed || isPending}
            loading={isPending}
            onClick={() => onSubmit({ action: mode, reason: reason.trim() })}
          >
            {isSuspend ? "Suspend access" : "Reactivate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}