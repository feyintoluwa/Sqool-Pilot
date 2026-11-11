import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PermissionToggle, { PERMISSIONS } from "./PermissionToggle";
import EmailInput from "@/components/shared/EmailInput";

const DEFAULT_PERMS = Object.fromEntries(PERMISSIONS.map((p) => [p.key, false]));

export default function AdminFormDialog({ open, onOpenChange, onSubmit, saving }) {
  const [form, setForm] = useState({ first_name: "", surname: "", email: "", ...DEFAULT_PERMS });

  const reset = () => setForm({ first_name: "", surname: "", email: "", ...DEFAULT_PERMS });

  const handleSubmit = () => {
    if (!form.first_name.trim() || !form.surname.trim() || !form.email.trim()) return;
    onSubmit({ ...form, full_name: `${form.first_name} ${form.surname}`.trim() });
    reset();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Sub-Admin</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>First Name</Label>
              <Input className="mt-1.5 h-10 rounded-xl" value={form.first_name} onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} placeholder="John" />
            </div>
            <div>
              <Label>Surname</Label>
              <Input className="mt-1.5 h-10 rounded-xl" value={form.surname} onChange={(e) => setForm((f) => ({ ...f, surname: e.target.value }))} placeholder="Doe" />
            </div>
          </div>
          <div>
            <Label>Email Address</Label>
            <EmailInput className="mt-1.5 h-10 rounded-xl" value={form.email} onChange={(v) => setForm((f) => ({ ...f, email: v }))} placeholder="chukwu@school.com" />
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
          <Button onClick={handleSubmit} disabled={saving || !form.first_name.trim() || !form.surname.trim() || !form.email.trim()} className="rounded-xl">
            {saving ? "Adding..." : "Add Admin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}