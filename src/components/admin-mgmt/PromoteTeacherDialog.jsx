import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PermissionToggle, { PERMISSIONS } from "@/components/admin-mgmt/PermissionToggle";

const TITLE_SUGGESTIONS = [
  "Principal", "Vice Principal", "Head Mistress", "Head Master",
  "Bursar", "Dean of Studies", "Academic Coordinator", "Disciplinary Officer",
];

const DEFAULT_PERMS = Object.fromEntries(PERMISSIONS.map((p) => [p.key, false]));

export default function PromoteTeacherDialog({ open, onOpenChange, teacher, onSave, saving }) {
  const [form, setForm] = useState({ title: "", level: "all", ...DEFAULT_PERMS });

  useEffect(() => {
    if (open) {
      setForm({ title: "", level: "all", ...DEFAULT_PERMS });
    }
  }, [open, teacher]);

  const handleSubmit = () => {
    if (!form.title.trim()) return;
    onSave(form);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Promote to Admin</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/30 border border-border">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
              {teacher?.full_name?.charAt(0)}
            </div>
            <div>
              <p className="font-medium text-sm">{teacher?.full_name}</p>
              <p className="text-xs text-muted-foreground">{teacher?.email}</p>
            </div>
          </div>
          <div>
            <Label>Post / Title</Label>
            <Input
              className="mt-1.5 h-10 rounded-xl"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Principal, Vice Principal"
              list="title-suggestions"
            />
            <datalist id="title-suggestions">
              {TITLE_SUGGESTIONS.map((t) => <option key={t} value={t} />)}
            </datalist>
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
                  onClick={() => setForm((f) => ({ ...f, level: value }))}
                  className={`flex-1 px-3 py-2 rounded-xl text-sm font-medium border transition-colors ${
                    form.level === value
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
              permissions={form}
              onChange={(key, val) => setForm((f) => ({ ...f, [key]: val }))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !form.title.trim()} className="rounded-xl">
            {saving ? "Promoting..." : "Promote to Admin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}