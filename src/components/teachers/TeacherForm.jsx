import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatNigerianPhone } from "@/lib/phone";
import { upperName } from "@/lib/nameCase";
import EmailInput from "@/components/shared/EmailInput";

export default function TeacherForm({ initial = {}, onSubmit, onCancel, isPending, submitLabel }) {
  const existingParts = (initial.full_name || "").trim().split(/\s+/);
  const [form, setForm] = useState({
    first_name: existingParts[0] || "",
    surname: existingParts.slice(1).join(" ") || "",
    email: "",
    subject: "",
    phone: "",
    level: "",
    status: "active",
    description: "",
    ...initial,
  });

  const set = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const handleSubmit = () => {
    const fullName = upperName(`${form.first_name} ${form.surname}`.trim());
    onSubmit({ ...form, full_name: fullName });
  };

  return (
    <div className="space-y-6 py-2">
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Personal Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><Label>First Name *</Label><Input value={form.first_name} onChange={(e) => set("first_name", upperName(e.target.value))} placeholder="CHUKWU" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Surname *</Label><Input value={form.surname} onChange={(e) => set("surname", upperName(e.target.value))} placeholder="EZE" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Email</Label><EmailInput value={form.email} onChange={(v) => set("email", v)} placeholder="chukwu@school.com" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => set("phone", formatNigerianPhone(e.target.value))} placeholder="+2348012345678" inputMode="tel" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Subject</Label><Input value={form.subject} onChange={(e) => set("subject", e.target.value)} placeholder="Mathematics" className="mt-1.5 h-10 rounded-xl" /></div>
          <div>
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => set("status", v)}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>Campus</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-1.5">Used to select the correct geo-fence for clock-in. Leave blank to derive from assigned class.</p>
            <div className="flex gap-2">
              {["", "primary", "secondary"].map((lvl) => (
                <button
                  key={lvl || "auto"}
                  type="button"
                  onClick={() => set("level", lvl)}
                  className={`flex-1 px-3 py-2 rounded-xl text-sm font-medium border transition-colors ${
                    form.level === lvl ? "border-primary bg-primary/10 text-primary" : "border-input bg-background hover:bg-accent"
                  }`}
                >
                  {lvl === "" ? "Auto" : lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2"><Label>Notes</Label><Textarea value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Optional notes about this teacher..." className="mt-1.5 rounded-xl resize-none" rows={2} /></div>
        </div>
      </section>

      <div className="flex justify-end gap-3 pt-2">
        <Button variant="outline" onClick={onCancel} className="rounded-xl">Cancel</Button>
        <Button onClick={handleSubmit} loading={isPending} disabled={!form.first_name || !form.surname} className="rounded-xl">
          {isPending ? "Saving..." : submitLabel || "Save changes"}
        </Button>
      </div>
    </div>
  );
}