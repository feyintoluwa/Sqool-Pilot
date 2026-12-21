import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { STATUS_LABELS, STATUS_COLORS, DAY_STATUS } from "@/lib/schoolCalendar";
import { ShieldCheck, Ban, Trash2, Calendar } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

/**
 * Dialog showing a day's calendar status and allowing the admin to
 * set or remove an operating-status override (force open / force closed).
 */
export default function CalendarDayDetail({ dateStr, classification, existingOverride, schoolId, open, onOpenChange }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [reason, setReason] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    setReason(existingOverride?.reason || "");
  }, [existingOverride, dateStr]);

  const createOverride = useMutation({
    mutationFn: async ({ operating_status, reason }) => {
      const user = await base44.auth.me();
      if (existingOverride) {
        return base44.entities.CalendarOverride.update(existingOverride.id, {
          operating_status,
          reason: reason || "",
          created_by: user?.email,
        });
      }
      return base44.entities.CalendarOverride.create({
        school_id: schoolId,
        date: dateStr,
        operating_status,
        reason: reason || "",
        created_by: user?.email,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["calendar-overrides"] });
      qc.invalidateQueries({ queryKey: ["school-calendar"] });
      onOpenChange(false);
      toast.success("Override saved");
    },
  });

  const deleteOverride = useMutation({
    mutationFn: async () => {
      await archiveAndDelete("CalendarOverride", existingOverride, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["calendar-overrides"] });
      qc.invalidateQueries({ queryKey: ["school-calendar"] });
      setConfirmRemove(false);
      onOpenChange(false);
      toast.success("Override moved to Recycle Bin");
    },
  });

  if (!dateStr) return null;
  const status = classification?.status || DAY_STATUS.SCHOOL_DAY;
  const isOverride = status === DAY_STATUS.OVERRIDE_OPEN || status === DAY_STATUS.OVERRIDE_CLOSED;

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            {dateStr}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Current status */}
          <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
            <span className="text-sm text-muted-foreground">Current status</span>
            <span className={`text-xs font-medium px-2.5 py-1 rounded-md border ${STATUS_COLORS[status]}`}>
              {STATUS_LABELS[status]}
              {classification?.label && classification.label !== STATUS_LABELS[status]
                ? ` — ${classification.label}`
                : ""}
            </span>
          </div>

          {/* Override controls */}
          {isOverride && existingOverride && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50">
              <p className="text-xs text-emerald-700 mb-2">
                This date has an admin override. Remove it to restore automatic detection.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg w-full text-destructive hover:text-destructive"
                onClick={() => setConfirmRemove(true)}
                disabled={deleteOverride.isPending}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Remove override
              </Button>
            </div>
          )}

          {/* Set new override */}
          {!isOverride && (
            <>
              <div>
                <Label>Override reason (optional)</Label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Make-up class, emergency closure"
                  className="mt-1.5 h-9 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className="rounded-lg border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                  onClick={() => createOverride.mutate({ operating_status: "open", reason })}
                  disabled={createOverride.isPending}
                >
                  <ShieldCheck className="h-4 w-4 mr-1.5" />
                  Force Open
                </Button>
                <Button
                  variant="outline"
                  className="rounded-lg border-red-300 text-red-700 hover:bg-red-50"
                  onClick={() => createOverride.mutate({ operating_status: "closed", reason })}
                  disabled={createOverride.isPending}
                >
                  <Ban className="h-4 w-4 mr-1.5" />
                  Force Closed
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Override takes priority over weekends, holidays, and automatic detection.
              </p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
    <ConfirmDeleteDialog
      open={confirmRemove}
      onOpenChange={(o) => { if (!o && !deleteOverride.isPending) setConfirmRemove(false); }}
      onConfirm={() => deleteOverride.mutate()}
      loading={deleteOverride.isPending}
      title="Remove calendar override?"
      description={`Remove the admin override for ${dateStr} and restore automatic school day detection?`}
      confirmLabel="Remove override"
    />
    </>
  );
}