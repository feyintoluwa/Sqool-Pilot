import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertTriangle, Loader2 } from "@/lib/icons";

export default function ConfirmDeleteDialog({
  open, onOpenChange, onConfirm, loading,
  title = "Delete this record?",
  description = "This can't be undone.",
  confirmLabel = "Delete",
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-3">
            <span className="flex items-center justify-center h-9 w-9 rounded-none border border-[#BA1A1A]/30 bg-[#FFDAD6] dark:bg-[#93000A] text-[#93000A] dark:text-[#FFDAD6] shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <span>{title}</span>
          </AlertDialogTitle>
          <AlertDialogDescription>
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={loading}
            className="bg-[#BA1A1A] text-white hover:bg-[#93000A] border border-[#BA1A1A]"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Deleting..." : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
