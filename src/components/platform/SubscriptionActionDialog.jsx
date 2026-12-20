import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const ACTIONS = [
  { value: "change_plan", label: "Change plan" },
  { value: "extend", label: "Extend expiry" },
  { value: "grant_free_access", label: "Grant free access" },
];

const DESCRIPTIONS = {
  change_plan: "Switches the school between Basic, Pro, and Max plans. Billing status is kept.",
  extend: "Adds months to the current expiry date and marks the subscription active.",
  grant_free_access: "Activates the plan for a set number of months without a payment record.",
};

/**
 * Subscription work an operator does on a school's behalf: plan change,
 * extension, or a complimentary period. All three are audited server-side.
 */
export default function SubscriptionActionDialog({ open, onOpenChange, school, onSubmit, isPending }) {
  const [action, setAction] = useState("change_plan");
  const [plan, setPlan] = useState("basic");
  const [months, setMonths] = useState("1");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    setAction("change_plan");
    setPlan(school?.subscription?.plan || "basic");
    setMonths("1");
    setNote("");
  }, [open, school?.subscription?.plan]);

  const needsPlan = action === "change_plan" || action === "grant_free_access";
  const needsMonths = action !== "change_plan";
  const validMonths = Number(months) > 0 && Number(months) <= 36;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-none">
        <DialogHeader>
          <DialogTitle className="text-base">Subscription — {school?.name}</DialogTitle>
          <DialogDescription className="text-xs">
            Current plan: <span className="capitalize">{school?.subscription?.plan || "none"}</span>
            {school?.subscription?.expiry_date
              ? ` · expires ${format(new Date(school.subscription.expiry_date), "d MMM yyyy")}`
              : " · no expiry set"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {ACTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setAction(option.value)}
                className={`border px-1.5 py-2 text-[11px] font-medium leading-tight transition-colors ${
                  action === option.value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">{DESCRIPTIONS[action]}</p>

          {needsPlan && (
            <div>
              <Label className="text-[11px]">Plan</Label>
              <Select value={plan} onValueChange={setPlan}>
                <SelectTrigger className="mt-1 h-9 rounded-none text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="basic" className="text-xs">
                    Basic
                  </SelectItem>
                  <SelectItem value="pro" className="text-xs">
                    Pro
                  </SelectItem>
                  <SelectItem value="max" className="text-xs">
                    Max
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {needsMonths && (
            <div>
              <Label className="text-[11px]">{action === "extend" ? "Months to add" : "Months of free access"}</Label>
              <Input
                type="number"
                min="1"
                max="36"
                value={months}
                onChange={(event) => setMonths(event.target.value)}
                className="mt-1 h-9 rounded-none font-mono text-xs"
              />
            </div>
          )}

          <div>
            <Label className="text-[11px]">Note (recorded in the audit trail)</Label>
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="mt-1 h-16 resize-none rounded-none text-xs"
              placeholder="Payment reference, referral reward, goodwill extension…"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-none" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className="rounded-none"
            disabled={(needsMonths && !validMonths) || isPending}
            loading={isPending}
            onClick={() =>
              onSubmit({
                action,
                plan: needsPlan ? plan : undefined,
                months: needsMonths ? Number(months) : undefined,
                note: note.trim(),
              })
            }
          >
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}