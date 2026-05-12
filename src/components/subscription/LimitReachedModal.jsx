import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

/**
 * LimitReachedModal — shown when a usage limit is hit (students, staff, sub-admins).
 * Props: open, onClose, message
 */
export default function LimitReachedModal({ open, onClose, message }) {
  const navigate = useNavigate();

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-w-sm p-6 border-0 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <div className="h-14 w-14 rounded-2xl bg-amber-100 flex items-center justify-center mb-4">
            <AlertTriangle className="h-7 w-7 text-amber-600" />
          </div>
          <h2 className="text-lg font-bold mb-2">Limit Reached</h2>
          <p className="text-sm text-muted-foreground mb-6">{message}</p>
          <div className="space-y-2 w-full">
            <Button
              onClick={() => { onClose?.(); navigate("/admin/subscription"); }}
              className="w-full h-10 rounded-xl bg-violet-600 hover:bg-violet-700 font-semibold"
            >
              Upgrade Plan <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
            <button
              onClick={onClose}
              className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors py-1"
            >
              Close
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}