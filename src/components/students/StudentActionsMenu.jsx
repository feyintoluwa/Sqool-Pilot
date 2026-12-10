import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MoreHorizontal, ArrowRightLeft, TrendingUp, UserX, UserCheck, Trash2 } from "@/lib/icons";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";

export default function StudentActionsMenu({ student, classes, onTransfer, onPromote, onDeactivate, onDelete, trigger }) {
  const [transferOpen, setTransferOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [newClassId, setNewClassId] = useState(student.class_id || "");

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {trigger || (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setTransferOpen(true); }}>
            <ArrowRightLeft className="h-4 w-4 mr-2" />Transfer Class
          </DropdownMenuItem>
          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onPromote(); }}>
            <TrendingUp className="h-4 w-4 mr-2" />Mark Graduated
          </DropdownMenuItem>
          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onDeactivate(); }}>
            {student.status === "active" ? <><UserX className="h-4 w-4 mr-2" />Deactivate</> : <><UserCheck className="h-4 w-4 mr-2" />Reactivate</>}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); setConfirmOpen(true); }}>
            <Trash2 className="h-4 w-4 mr-2" />Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDeleteDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => { onDelete(); setConfirmOpen(false); }}
        title={`Delete ${student.full_name}?`}
        description="This permanently removes the student record and unlinks associated attendance, grades, and fee records. This can't be undone."
        confirmLabel="Delete student"
      />

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Transfer Student</DialogTitle></DialogHeader>
          <div className="py-3">
            <Label>Select New Class</Label>
            <Select value={newClassId} onValueChange={setNewClassId}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
              <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => { onTransfer(newClassId); setTransferOpen(false); }} disabled={!newClassId} className="rounded-xl">Transfer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}