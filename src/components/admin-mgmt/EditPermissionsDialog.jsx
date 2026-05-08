import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import PermissionToggle, { PERMISSIONS } from "./PermissionToggle";

export default function EditPermissionsDialog({ open, onOpenChange, admin, onSave, saving }) {
  const [perms, setPerms] = useState({});

  useEffect(() => {
    if (admin) {
      const p = {};
      PERMISSIONS.forEach(({ key }) => { p[key] = !!admin[key]; });
      setPerms(p);
    }
  }, [admin]);

  if (!admin) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Permissions — {admin.full_name}</DialogTitle>
        </DialogHeader>
        <div className="py-2">
          <div className="flex items-center gap-2 mb-4">
            <Badge variant="secondary">{admin.email}</Badge>
            {admin.status === "suspended" && <Badge className="bg-red-100 text-red-700">Suspended</Badge>}
          </div>
          <PermissionToggle
            permissions={perms}
            onChange={(key, val) => setPerms((p) => ({ ...p, [key]: val }))}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
          <Button onClick={() => onSave(perms)} disabled={saving} className="rounded-xl">
            {saving ? "Saving..." : "Save Permissions"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}