import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "@/lib/icons";

/**
 * Reusable in-context warning dialog that lets the user review a potential
 * issue before saving. Shows a warning icon + title + description, optional
 * body content (e.g. a list of matching records), and a clear choice between
 * going back to edit or continuing with the save.
 */
export default function SmartConfirmDialog({
  open,
  title,
  description,
  children,
  onContinue,
  onBack,
  continueLabel = "Continue and save",
  backLabel = "Go back",
  isPending = false,
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onBack?.(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0" />
            {title}
          </DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children && (
          <div className="space-y-2 py-1 max-h-[40vh] overflow-y-auto scrollbar-thin">
            {children}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onBack} className="rounded-xl">
            {backLabel}
          </Button>
          <Button onClick={onContinue} loading={isPending} className="rounded-xl">
            {continueLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}