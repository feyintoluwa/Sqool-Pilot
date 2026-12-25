import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
    level: "primary",
    status: "active",
    staff_id: "",
    employment_type: "Full-time",
    department: "",
    date_joined: "",
    address: "",
    emergency_contact: "",
    description: "",
    ...initial,
  });

  const set = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const handleSubmit = () => {
    const fullName = upperName(`${form.first_name} ${form.surname}`.trim());
    const { first_name, surname, id, created_date, updated_date, created_by, ...rest } = form;
    onSubmit({ ...rest, level: rest.level || "primary", full_name: fullName });
  };

  return (
    <div className="space-y-6 py-2">
      <section>
        <h3 className="font-semibold text-xs text-muted-foreground uppercase tracking-wider mb-3">
          Personal &amp; Contact Information
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>First Name *</Label>
            <Input
              value={form.first_name}
              onChange={(e) => set("first_name", upperName(e.target.value))}
              placeholder="CHUKWU"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Surname *</Label>
            <Input
              value={form.surname}
              onChange={(e) => set("surname", upperName(e.target.value))}
              placeholder="EZE"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Email</Label>
            <EmailInput
              value={form.email || ""}
              onChange={(v) => set("email", v)}
              placeholder="chukwu@school.com"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Phone</Label>
            <Input
              value={form.phone || ""}
              onChange={(e) => set("phone", formatNigerianPhone(e.target.value))}
              placeholder="+2348012345678"
              inputMode="tel"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Residential Address</Label>
            <Input
              value={form.address || ""}
              onChange={(e) => set("address", e.target.value)}
              placeholder="12 Unity Road, Lagos"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Emergency Contact</Label>
            <Input
              value={form.emergency_contact || ""}
              onChange={(e) => set("emergency_contact", e.target.value)}
              placeholder="Name & phone number"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
        </div>
      </section>

      <section>
        <h3 className="font-semibold text-xs text-muted-foreground uppercase tracking-wider mb-3">
          Employment &amp; Role
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Staff ID</Label>
            <Input
              value={form.staff_id || ""}
              onChange={(e) => set("staff_id", e.target.value)}
              placeholder="STAFF-0412"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Primary Subject / Role</Label>
            <Input
              value={form.subject || ""}
              onChange={(e) => set("subject", e.target.value)}
              placeholder="Science Teacher"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Department</Label>
            <Input
              value={form.department || ""}
              onChange={(e) => set("department", e.target.value)}
              placeholder="Science Department"
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Employment Type</Label>
            <Select
              value={form.employment_type || "Full-time"}
              onValueChange={(v) => set("employment_type", v)}
            >
              <SelectTrigger className="mt-1.5 h-10 rounded-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Full-time">Full-time</SelectItem>
                <SelectItem value="Part-time">Part-time</SelectItem>
                <SelectItem value="Contract">Contract</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Date Joined</Label>
            <Input
              type="date"
              value={form.date_joined || ""}
              onChange={(e) => set("date_joined", e.target.value)}
              className="mt-1.5 h-10 rounded-none"
            />
          </div>
          <div>
            <Label>Status</Label>
            <Select value={form.status || "active"} onValueChange={(v) => set("status", v)}>
              <SelectTrigger className="mt-1.5 h-10 rounded-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">On Leave / Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>Campus</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-1.5">
              Select the campus used for geo-fenced clock-in and staff filtering.
            </p>
            <div className="flex gap-2">
              {["primary", "secondary", "both"].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => set("level", lvl)}
                  className={`flex-1 px-3 py-2 rounded-none text-sm font-semibold border transition-colors duration-100 ease-out ${
                    (form.level || "primary") === lvl
                      ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                      : "border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4]"
                  }`}
                >
                  {lvl === "both" ? "Both" : lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <Label>Notes</Label>
            <Textarea
              value={form.description || ""}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Optional notes about this staff member..."
              className="mt-1.5 rounded-none resize-none"
              rows={2}
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end gap-3 pt-2">
        <Button variant="outline" onClick={onCancel} className="rounded-none">
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          loading={isPending}
          disabled={!form.first_name || !form.surname}
          className="rounded-none"
        >
          {isPending ? "Saving..." : submitLabel || "Save changes"}
        </Button>
      </div>
    </div>
  );
}
