import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Upload } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";
import { formatNigerianPhone } from "@/lib/phone";
import EmailInput from "@/components/shared/EmailInput";
import SetupProgress from "./SetupProgress";

export default function StudentsStep({ onNext, onBack, loading, error }) {
  const [students, setStudents] = useState([]);

  const add = () => setStudents([...students, { first_name: "", surname: "", parent_first_name: "", parent_surname: "", parent_email: "", parent_phone: "" }]);
  const remove = (i) => setStudents(students.filter((_, idx) => idx !== i));
  const update = (i, field, val) => setStudents(students.map((s, idx) => (idx === i ? { ...s, [field]: val } : s)));

  const handleContinue = () => {
    const composed = students.map((s) => ({
      full_name: `${s.first_name} ${s.surname}`.trim(),
      parent_name: `${s.parent_first_name} ${s.parent_surname}`.trim(),
      parent_email: s.parent_email,
      parent_phone: s.parent_phone,
    }));
    onNext(composed);
  };

  return (
    <OnboardingShell title="Add your students" subtitle="Add students individually or upload them in bulk." onBack={onBack}>
      <SetupProgress current="students" />
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        {students.map((s, i) => (
          <div key={i} className="border border-border rounded-lg p-3 space-y-3 relative">
            <button onClick={() => remove(i)} className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Student first name</Label>
                <Input value={s.first_name} onChange={(e) => update(i, "first_name", e.target.value)} placeholder="First name" className="mt-1 h-10" />
              </div>
              <div>
                <Label className="text-xs">Surname</Label>
                <Input value={s.surname} onChange={(e) => update(i, "surname", e.target.value)} placeholder="Surname" className="mt-1 h-10" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Parent / Guardian first name</Label>
                <Input value={s.parent_first_name} onChange={(e) => update(i, "parent_first_name", e.target.value)} placeholder="First name" className="mt-1 h-10" />
              </div>
              <div>
                <Label className="text-xs">Parent surname</Label>
                <Input value={s.parent_surname} onChange={(e) => update(i, "parent_surname", e.target.value)} placeholder="Surname" className="mt-1 h-10" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Parent email</Label>
                <EmailInput value={s.parent_email} onChange={(v) => update(i, "parent_email", v)} placeholder="Email" className="mt-1 h-10" />
              </div>
              <div>
                <Label className="text-xs">Parent phone</Label>
                <Input value={s.parent_phone} onChange={(e) => update(i, "parent_phone", formatNigerianPhone(e.target.value))} placeholder="+2348012345678" inputMode="tel" className="mt-1 h-10" />
              </div>
            </div>
          </div>
        ))}
        <Button variant="outline" onClick={add} className="w-full h-11"><Plus className="h-4 w-4 mr-2" /> Add student</Button>
        <Button variant="outline" disabled className="w-full h-11 opacity-50"><Upload className="h-4 w-4 mr-2" /> Import students (coming soon)</Button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => onNext([])} className="flex-1 h-11">I'll do this later</Button>
          <Button onClick={handleContinue} disabled={students.length > 0 && students.some((s) => !s.first_name || !s.surname)} loading={loading} className="flex-1 h-11">Continue</Button>
        </div>
      </div>
    </OnboardingShell>
  );
}