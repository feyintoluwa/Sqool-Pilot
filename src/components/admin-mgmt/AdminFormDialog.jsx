import { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PermissionToggle, { PERMISSIONS } from "./PermissionToggle";
import EmailInput from "@/components/shared/EmailInput";
import { SUBADMIN_ROLE_OPTIONS, defaultPermissionsForRole } from "@/lib/authorization/model";
import { upperName } from "@/lib/nameCase";

const emptyForm = (role = "custom_subadmin") => {
  const option = SUBADMIN_ROLE_OPTIONS.find((item) => item.value === role);
  const permissions = defaultPermissionsForRole(role);
  return {
    first_name: "",
    surname: "",
    email: "",
    user_id: "",
    level: "all",
    school_role: role,
    title: option?.title || "",
    ...Object.fromEntries(PERMISSIONS.map(({ key }) => [key, permissions.includes(key)])),
  };
};

function splitFullName(fullName = "") {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first_name: "", surname: "" };
  if (parts.length === 1) return { first_name: parts[0], surname: parts[0] };
  return {
    first_name: parts.slice(0, -1).join(" "),
    surname: parts[parts.length - 1],
  };
}

export default function AdminFormDialog({
  open,
  onOpenChange,
  onSubmit,
  saving,
  teachers = [],
  existingAdminEmails = [],
  isMultiLevel = false,
}) {
  const [form, setForm] = useState(emptyForm());
  const [selectedTeacherId, setSelectedTeacherId] = useState("__manual__");

  const eligibleTeachers = useMemo(() => {
    const taken = new Set(existingAdminEmails.map((e) => String(e || "").trim().toLowerCase()));
    return (teachers || [])
      .filter((t) => {
        if (t?.is_archived || t?.status === "inactive") return false;
        const email = String(t?.email || "").trim().toLowerCase();
        return !!email && !taken.has(email);
      })
      .sort((a, b) => String(a.full_name || "").localeCompare(String(b.full_name || "")));
  }, [teachers, existingAdminEmails]);

  const reset = () => {
    setForm(emptyForm());
    setSelectedTeacherId("__manual__");
  };

  const handleSelectTeacher = (teacherId) => {
    setSelectedTeacherId(teacherId);
    if (teacherId === "__manual__") {
      setForm((f) => ({
        ...f,
        first_name: "",
        surname: "",
        email: "",
        user_id: "",
      }));
      return;
    }
    const teacher = eligibleTeachers.find((t) => t.id === teacherId);
    if (!teacher) return;
    const { first_name, surname } = splitFullName(teacher.full_name);
    setForm((f) => ({
      ...f,
      first_name: upperName(first_name),
      surname: upperName(surname),
      email: String(teacher.email || "").trim().toLowerCase(),
      user_id: teacher.user_id || "",
    }));
  };

  // Choosing a position only prefills its usual permissions — the owner can
  // still adjust every toggle before saving.
  const applyRole = (role) => {
    const option = SUBADMIN_ROLE_OPTIONS.find((item) => item.value === role);
    const permissions = defaultPermissionsForRole(role);
    setForm((f) => ({
      ...f,
      school_role: role,
      title: option?.title || "",
      ...Object.fromEntries(PERMISSIONS.map(({ key }) => [key, permissions.includes(key)])),
    }));
  };

  const isStaffSelected = selectedTeacherId !== "__manual__";
  const canSubmit = form.first_name.trim() && form.surname.trim() && form.email.trim();

  const handleSubmit = () => {
    if (!canSubmit) return;
    onSubmit({
      ...form,
      full_name: upperName(`${form.first_name} ${form.surname}`.trim()),
      user_id: form.user_id || "",
      level: isMultiLevel ? form.level || "all" : "all",
    });
    reset();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Sub-Admin</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {eligibleTeachers.length > 0 && (
            <div>
              <Label>Promote Existing Staff (Optional)</Label>
              <Select value={selectedTeacherId} onValueChange={handleSelectTeacher}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl">
                  <SelectValue placeholder="Select a teacher or add new person" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__manual__">— Enter a new person manually —</SelectItem>
                  {eligibleTeachers.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.full_name} ({t.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isStaffSelected && (
                <p className="text-xs text-muted-foreground mt-1">
                  This staff member will be promoted directly and keep their teaching account.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>First Name</Label>
              <Input className="mt-1.5 h-10 rounded-xl" value={form.first_name} onChange={(e) => setForm((f) => ({ ...f, first_name: upperName(e.target.value) }))} placeholder="JOHN" />
            </div>
            <div>
              <Label>Surname</Label>
              <Input className="mt-1.5 h-10 rounded-xl" value={form.surname} onChange={(e) => setForm((f) => ({ ...f, surname: upperName(e.target.value) }))} placeholder="DOE" />
            </div>
          </div>
          <div>
            <Label>Email Address</Label>
            <EmailInput
              className="mt-1.5 h-10 rounded-xl"
              value={form.email}
              onChange={(v) => setForm((f) => ({ ...f, email: v }))}
              placeholder="chukwu@school.com"
              disabled={isStaffSelected}
            />
          </div>
          <div>
            <Label>Position</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-1.5">
              Sub-admins share one management dashboard. The position sets the usual permissions.
            </p>
            <Select value={form.school_role} onValueChange={applyRole}>
              <SelectTrigger className="h-10 rounded-xl">
                <SelectValue placeholder="Choose a position" />
              </SelectTrigger>
              <SelectContent>
                {SUBADMIN_ROLE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isMultiLevel && (
            <div>
              <Label>Level Scope</Label>
              <p className="text-xs text-muted-foreground mt-1 mb-1.5">Which section can this admin manage?</p>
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
          )}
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
          <Button onClick={handleSubmit} disabled={saving || !canSubmit} className="rounded-xl">
            {saving ? "Adding..." : isStaffSelected ? "Promote Staff" : "Add & Send Invite"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
