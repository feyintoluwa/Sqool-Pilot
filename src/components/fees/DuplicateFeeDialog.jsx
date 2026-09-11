import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Copy, Check } from "lucide-react";

/**
 * Dialog for duplicating a fee to one or more classes.
 * Creates a separate Fee record per selected class, each mapped to that single class.
 *
 * Props:
 *  open, onOpenChange
 *  fee       – the source fee to duplicate
 *  classes   – array of class objects
 *  onConfirm – async fn(selectedClasses[]) called with the chosen class objects
 */
export default function DuplicateFeeDialog({ open, onOpenChange, fee, classes, onConfirm }) {
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    if (open) setSelected([]);
  }, [open]);

  const toggle = (classId) => {
    setSelected((s) => (s.includes(classId) ? s.filter((id) => id !== classId) : [...s, classId]));
  };

  const selectAll = () => setSelected(classes.map((c) => c.id));
  const clearAll = () => setSelected([]);

  const handleConfirm = async () => {
    const selectedClasses = classes.filter((c) => selected.includes(c.id));
    await onConfirm(selectedClasses);
  };

  if (!fee) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-5 w-5" /> Duplicate fee
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="rounded-xl bg-muted/50 p-3 text-sm">
            <p className="font-medium">{fee.name}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              ₦{fee.amount?.toLocaleString()} · Creates a separate copy for each selected class, each editable independently.
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label>Select Classes *</Label>
              <div className="flex gap-2">
                <button onClick={selectAll} className="text-xs text-primary underline">Select all</button>
                <button onClick={clearAll} className="text-xs text-muted-foreground underline">Clear</button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1">
              {classes.map((c) => {
                const checked = selected.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggle(c.id)}
                    className={`flex items-center gap-2 p-2 rounded-lg border text-sm text-left transition-colors ${checked ? "bg-primary/10 border-primary/40 text-primary font-medium" : "border-input hover:bg-muted"}`}
                  >
                    <div className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${checked ? "bg-primary border-primary" : "border-input"}`}>
                      {checked && <Check className="h-3 w-3 text-primary-foreground" />}
                    </div>
                    {c.name}
                  </button>
                );
              })}
            </div>
            {selected.length > 0 && (
              <p className="text-xs text-muted-foreground mt-1">{selected.length} class(es) selected — {selected.length} fee records will be created</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleConfirm} disabled={selected.length === 0}>
            <Copy className="h-4 w-4 mr-1.5" /> Duplicate to {selected.length || ""} class{selected.length !== 1 ? "es" : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}