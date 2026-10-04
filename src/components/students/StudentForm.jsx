import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DialogFooter } from "@/components/ui/dialog";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function StudentForm({ classes, onSubmit, onCancel, isPending, initial = {}, submitLabel, existingAdmissionNumbers = [] }) {
  const existingParts = (initial.full_name || "").trim().split(/\s+/);
  const [form, setForm] = useState({
    full_name: "",
    first_name: existingParts[0] || "",
    surname: existingParts.slice(1).join(" ") || "",
    admission_number: "", admission_date: "", date_of_birth: "",
    gender: "male", address: "", blood_group: "", medical_notes: "", special_needs: false,
    student_id: "", class_id: "", previous_school: "",
    parent_name: "", parent_email: "", parent_phone: "",
    guardian2_name: "", guardian2_email: "", guardian2_phone: "",
    religion: "",
    ...initial,
  });

  const set = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const trimmedAdm = (form.admission_number || "").trim();
  const isDuplicateAdm = !!trimmedAdm && existingAdmissionNumbers.includes(trimmedAdm);

  const handleSubmit = () => {
    const fullName = `${form.first_name} ${form.surname}`.trim();
    onSubmit({ ...form, full_name: fullName });
  };

  return (
    <div className="space-y-6 py-2">
      {/* Personal Info */}
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Personal Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><Label>First Name *</Label><Input value={form.first_name} onChange={(e) => set("first_name", e.target.value)} placeholder="Chukwu" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Surname *</Label><Input value={form.surname} onChange={(e) => set("surname", e.target.value)} placeholder="Eze" className="mt-1.5 h-10 rounded-xl" /></div>
          <div>
            <Label>Gender</Label>
            <Select value={form.gender} onValueChange={(v) => set("gender", v)}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent>
            </Select>
          </div>
          <div>
            <Label>Religion</Label>
            <Select value={form.religion} onValueChange={(v) => set("religion", v)}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent><SelectItem value="muslim">Muslim</SelectItem><SelectItem value="christian">Christian</SelectItem></SelectContent>
            </Select>
          </div>
          <div><Label>Date of Birth</Label><Input type="date" value={form.date_of_birth} onChange={(e) => set("date_of_birth", e.target.value)} className="mt-1.5 h-10 rounded-xl" /></div>
          <div>
            <Label>Blood Group</Label>
            <Select value={form.blood_group} onValueChange={(v) => set("blood_group", v)}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{BLOOD_GROUPS.map((bg) => <SelectItem key={bg} value={bg}>{bg}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Address</Label><Input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Home address" className="mt-1.5 h-10 rounded-xl" /></div>
          <div className="sm:col-span-2"><Label>Medical Notes</Label><Textarea value={form.medical_notes} onChange={(e) => set("medical_notes", e.target.value)} placeholder="Any medical conditions or accommodations..." className="mt-1.5 rounded-xl resize-none" rows={2} /></div>
        </div>
      </section>

      {/* Admission */}
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Admission Details</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Admission Number</Label>
            <Input value={form.admission_number} onChange={(e) => set("admission_number", e.target.value)} placeholder="e.g. ADM-2025-001" className={`mt-1.5 h-10 rounded-xl ${isDuplicateAdm ? "border-destructive focus-visible:ring-destructive" : ""}`} />
            {isDuplicateAdm && <p className="text-xs text-destructive mt-1">This admission number is already in use.</p>}
          </div>
          <div><Label>Admission Date</Label><Input type="date" value={form.admission_date} onChange={(e) => set("admission_date", e.target.value)} className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Student ID</Label><Input value={form.student_id} onChange={(e) => set("student_id", e.target.value)} placeholder="Optional ID number" className="mt-1.5 h-10 rounded-xl" /></div>
          <div>
            <Label>Class *</Label>
            <Select value={form.class_id} onValueChange={(v) => set("class_id", v)}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
              <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2"><Label>Previous School</Label><Input value={form.previous_school} onChange={(e) => set("previous_school", e.target.value)} placeholder="Name of previous school" className="mt-1.5 h-10 rounded-xl" /></div>
        </div>
      </section>

      {/* Parent / Guardian 1 */}
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Parent / Guardian 1</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div><Label>Name</Label><Input value={form.parent_name} onChange={(e) => set("parent_name", e.target.value)} placeholder="Parent name" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Email</Label><Input value={form.parent_email} onChange={(e) => set("parent_email", e.target.value)} placeholder="parent@email.com" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Phone</Label><Input value={form.parent_phone} onChange={(e) => set("parent_phone", e.target.value)} placeholder="+234..." className="mt-1.5 h-10 rounded-xl" /></div>
        </div>
      </section>

      {/* Guardian 2 */}
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Guardian 2 (Optional)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div><Label>Name</Label><Input value={form.guardian2_name} onChange={(e) => set("guardian2_name", e.target.value)} placeholder="Guardian name" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Email</Label><Input value={form.guardian2_email} onChange={(e) => set("guardian2_email", e.target.value)} placeholder="guardian@email.com" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Phone</Label><Input value={form.guardian2_phone} onChange={(e) => set("guardian2_phone", e.target.value)} placeholder="+234..." className="mt-1.5 h-10 rounded-xl" /></div>
        </div>
      </section>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel} className="rounded-xl">Cancel</Button>
        <Button onClick={handleSubmit} loading={isPending} disabled={!form.first_name || !form.surname || !form.class_id || isDuplicateAdm} className="rounded-xl">
          {isPending ? "Saving..." : submitLabel || "Enroll student"}
        </Button>
      </DialogFooter>
    </div>
  );
}