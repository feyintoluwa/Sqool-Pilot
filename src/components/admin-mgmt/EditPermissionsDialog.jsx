import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PermissionToggle, { PERMISSIONS } from "./PermissionToggle";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SUBADMIN_ROLE_OPTIONS } from "@/lib/authorization/model";

export default function EditPermissionsDialog({ open, onOpenChange, admin, onSave, saving }) {
  const [perms, setPerms] = useState({});
  const [title, setTitle] = useState("");
  const [level, setLevel] = useState("all");
  const [schoolRole, setSchoolRole] = useState("custom_subadmin");

  useEffect(() => {
    if (admin) {
      const p = {};
      PERMISSIONS.forEach(({ key }) => { p[key] = !!admin[key]; });
      setPerms(p);
      setTitle(admin.title || "");
      setLevel(admin.level || "all");
      setSchoolRole(admin.school_role || "custom_subadmin");
    }
  }, [admin]);

  if (!admin) return null;

  const handleSave = () => {
    onSave({ ...perms, title, level, school_role: schoolRole });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Admin — {admin.full_name}</DialogTitle>
        </DialogHeader>
        <div className="py-2 space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{admin.email}</Badge>
            {admin.status === "suspended" && <Badge className="bg-red-100 text-red-700">Suspended</Badge>}
          </div>
          <div>
            <Label>Position</Label>
            <Select value={schoolRole} onValueChange={setSchoolRole}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl">
                <SelectValue placeholder="Choose a position" />
              </SelectTrigger>
              <SelectContent>
                {SUBADMIN_ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Post / Title</Label>
            <Input
              className="mt-1.5 h-10 rounded-xl"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Principal, Vice Principal"
            />
          </div>
          <div>
            <Label>Level Scope</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-1.5">Which campus can this admin manage?</p>
            <div className="flex gap-2">
              {[
                { value: "all", label: "All" },
                { value: "primary", label: "Primary" },
                { value: "secondary", label: "Secondary" },
              ].map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setLevel(value)}
                  className={`flex-1 px-3 py-2 rounded-xl text-sm font-medium border transition-colors ${
                    level === value
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-input bg-background hover:bg-accent"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Permissions</p>
            <PermissionToggle
              permissions={perms}
              onChange={(key, val) => setPerms((p) => ({ ...p, [key]: val }))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
          <Button onClick={handleSave} disabled={saving} className="rounded-xl">
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}