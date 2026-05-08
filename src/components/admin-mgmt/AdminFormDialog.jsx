import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PermissionToggle, { PERMISSIONS } from "./PermissionToggle";

const DEFAULT_PERMS = Object.fromEntries(PERMISSIONS.map((p) => [p.key, false]));

export default function AdminFormDialog({ open, onOpenChange, onSubmit, saving }) {
  const [form, setForm] = useState({ full_name: "", email: "", ...DEFAULT_PERMS });

  const reset = () => setForm({ full_name: "", email: "", ...DEFAULT_PERMS });

  const handleSubmit = () => {
    if (!form.full_name.trim() || !form.email.trim()) return;
    onSubmit(form);
    reset();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Sub-Admin</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label>Full Name</Label>
            <Input className="mt-1.5 h-10 rounded-xl" value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} placeholder="John Doe" />
          </div>
          <div>
            <Label>Email Address</Label>
            <Input className="mt-1.5 h-10 rounded-xl" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="john@school.com" />
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Permissions</p>
            <PermissionToggle
              permissions={form}
              onChange={(key, val) => setForm((f) => ({ ...f, [key]: val }))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { reset(); onOpenChange(false); }} className="rounded-xl">Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !form.full_name.trim() || !form.email.trim()} className="rounded-xl">
            {saving ? "Adding..." : "Add Admin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}