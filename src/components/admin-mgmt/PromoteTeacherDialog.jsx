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
          <div className="flex items-center gap-3 p-3 rounded-none bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654]">
            <div className="h-10 w-10 rounded-none border border-[#0A52D4]/20 bg-[#DBE1FF] dark:bg-[#334477] flex items-center justify-center text-sm font-semibold text-[#0A52D4] dark:text-[#DBE1FF]">
              {teacher?.full_name?.charAt(0)}
            </div>
            <div>
              <p className="font-semibold text-sm text-[#191B23] dark:text-[#E1E2ED]">{teacher?.full_name}</p>
              <p className="text-xs text-[#434654] dark:text-[#C3C6D7]">{teacher?.email}</p>
            </div>
          </div>
          <div>
            <Label>Post / Title</Label>
            <Input
              className="mt-1.5 h-10 rounded-none"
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
            <p className="text-xs text-[#434654] dark:text-[#C3C6D7] mt-1 mb-1.5">Which campus can this admin manage?</p>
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
                  className={`flex-1 px-3 py-2 rounded-none text-sm font-semibold border transition-colors duration-100 ease-out ${
                    form.level === value
                      ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                      : "border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7] mb-2">Permissions</p>
            <PermissionToggle
              permissions={form}
              onChange={(key, val) => setForm((f) => ({ ...f, [key]: val }))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-none">Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !form.title.trim()} className="rounded-none">
            {saving ? "Promoting..." : "Promote to Admin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
