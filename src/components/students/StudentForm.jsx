import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DialogFooter } from "@/components/ui/dialog";
import { formatNigerianPhone } from "@/lib/phone";
import EmailInput from "@/components/shared/EmailInput";
import { findSimilarStudents } from "@/lib/smartChecks";
import { upperName } from "@/lib/nameCase";
import { DEPARTMENTS, useSchoolDepartments } from "@/lib/departments";
import { isSeniorSecondaryClass } from "@/lib/subjectEnrollment";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import SmartConfirmDialog from "@/components/shared/SmartConfirmDialog";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function StudentForm({ classes, onSubmit, onCancel, isPending, initial = {}, submitLabel, existingAdmissionNumbers = [], existingStudents = [] }) {
  const { school } = useSchoolContext();
  const { departments: schoolDepartments } = useSchoolDepartments(school?.id);
  const availableDepartments = schoolDepartments?.length ? schoolDepartments : DEPARTMENTS;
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
    department: "",
    ...initial,
  });

  const set = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const trimmedAdm = (form.admission_number || "").trim();
  const isDuplicateAdm = !!trimmedAdm && existingAdmissionNumbers.includes(trimmedAdm);

  const [reviewMatches, setReviewMatches] = useState(null);
  const [pendingData, setPendingData] = useState(null);

  const getClassName = (classId) => classes.find((c) => c.id === classId)?.name || "Unassigned";
  const selectedCls = classes.find((c) => c.id === form.class_id) || null;
  const showDepartmentField = Boolean(!selectedCls || isSeniorSecondaryClass(selectedCls));

  const handleSubmit = () => {
    const fullName = upperName(`${form.first_name} ${form.surname}`.trim());
    const cleanedDept = selectedCls && !isSeniorSecondaryClass(selectedCls) ? "" : (form.department || "");
    // first_name and surname are form helpers only — the record stores full_name
    const matches = findSimilarStudents(form, existingStudents, initial?.id);
    const { first_name: _firstName, surname: _surname, ...recordFields } = form;
    const data = { ...recordFields, full_name: fullName, department: cleanedDept };
    if (matches.length > 0) {
      setPendingData(data);
      setReviewMatches(matches);
    } else {
      onSubmit(data);
    }
  };

  const handleConfirmContinue = () => {
    if (pendingData) onSubmit(pendingData);
    setReviewMatches(null);
    setPendingData(null);
  };

  const handleConfirmBack = () => {
    setReviewMatches(null);
    setPendingData(null);
  };

  return (
    <div className="space-y-6 py-2">
      {/* Personal Info */}
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Personal Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><Label>First Name *</Label><Input value={form.first_name} onChange={(e) => set("first_name", upperName(e.target.value))} placeholder="CHUKWU" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Surname *</Label><Input value={form.surname} onChange={(e) => set("surname", upperName(e.target.value))} placeholder="EZE" className="mt-1.5 h-10 rounded-xl" /></div>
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
          {showDepartmentField ? (
            <div>
              <Label>Academic Department {selectedCls ? "(Senior Secondary)" : "(Senior Secondary only)"}</Label>
              <Select value={form.department || "__none__"} onValueChange={(v) => set("department", v === "__none__" ? "" : v)}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select department" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned (flag for review)</SelectItem>
                  {availableDepartments.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div>
              <Label>Academic Department</Label>
              <div className="mt-1.5 h-10 px-3 border border-input bg-muted/40 flex items-center text-xs text-muted-foreground">
                Not required for {selectedCls?.name || "this class"}
              </div>
            </div>
          )}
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
          <div><Label>LIN Number</Label><Input value={form.student_id} onChange={(e) => set("student_id", e.target.value)} placeholder="Optional LIN number" className="mt-1.5 h-10 rounded-xl" /></div>
          <div>
            <Label>Class *</Label>
            <Select value={form.class_id} onValueChange={(v) => set("class_id", v)}>
              <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
              <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2"><Label>Previous School</Label><Input value={form.previous_school} onChange={(e) => set("previous_school", upperName(e.target.value))} placeholder="NAME OF PREVIOUS SCHOOL" className="mt-1.5 h-10 rounded-xl" /></div>
        </div>
      </section>

      {/* Parent / Guardian 1 */}
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Parent / Guardian 1</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div><Label>Name</Label><Input value={form.parent_name} onChange={(e) => set("parent_name", upperName(e.target.value))} placeholder="PARENT NAME" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Email</Label><EmailInput value={form.parent_email} onChange={(v) => set("parent_email", v)} placeholder="parent@email.com" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Phone</Label><Input value={form.parent_phone} onChange={(e) => set("parent_phone", formatNigerianPhone(e.target.value))} placeholder="+234..." inputMode="tel" className="mt-1.5 h-10 rounded-xl" /></div>
        </div>
      </section>

      {/* Guardian 2 */}
      <section>
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">Guardian 2 (Optional)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div><Label>Name</Label><Input value={form.guardian2_name} onChange={(e) => set("guardian2_name", upperName(e.target.value))} placeholder="GUARDIAN NAME" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Email</Label><EmailInput value={form.guardian2_email} onChange={(v) => set("guardian2_email", v)} placeholder="guardian@email.com" className="mt-1.5 h-10 rounded-xl" /></div>
          <div><Label>Phone</Label><Input value={form.guardian2_phone} onChange={(e) => set("guardian2_phone", formatNigerianPhone(e.target.value))} placeholder="+234..." inputMode="tel" className="mt-1.5 h-10 rounded-xl" /></div>
        </div>
      </section>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel} className="rounded-xl">Cancel</Button>
        <Button onClick={handleSubmit} loading={isPending} disabled={!form.first_name || !form.surname || isDuplicateAdm} className="rounded-xl">
          {isPending ? "Saving..." : submitLabel || "Enroll student"}
        </Button>
      </DialogFooter>

      <SmartConfirmDialog
        open={!!reviewMatches}
        title="Possible existing student found"
        description="A student with similar details may already be enrolled. Review before continuing."
        onContinue={handleConfirmContinue}
        onBack={handleConfirmBack}
        continueLabel="Continue and save"
      >
        {reviewMatches?.map(({ student, reasons }) => (
          <div key={student.id} className="border rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-sm">{student.full_name}</p>
              <Badge variant="secondary" className="text-xs shrink-0">{getClassName(student.class_id)}</Badge>
            </div>
            <div className="flex flex-wrap gap-1">
              {reasons.map((r) => (
                <span key={r} className="text-xs px-2 py-0.5 rounded-md bg-warning/10 text-warning border border-warning/20">{r}</span>
              ))}
            </div>
            {(student.admission_number || student.parent_name || student.parent_email) && (
              <div className="text-xs text-muted-foreground space-y-0.5 pt-1 border-t">
                {student.admission_number && <p>Adm No: <span className="font-mono">{student.admission_number}</span></p>}
                {student.parent_name && <p>Parent: {student.parent_name}</p>}
                {student.parent_email && <p>{student.parent_email}</p>}
              </div>
            )}
          </div>
        ))}
      </SmartConfirmDialog>
    </div>
  );
}