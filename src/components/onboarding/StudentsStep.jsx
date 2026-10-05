import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Upload } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";
import SetupProgress from "./SetupProgress";

export default function StudentsStep({ onNext, onBack, loading, error }) {
  const [students, setStudents] = useState([]);

  const add = () => setStudents([...students, { full_name: "", parent_name: "", parent_email: "", parent_phone: "" }]);
  const remove = (i) => setStudents(students.filter((_, idx) => idx !== i));
  const update = (i, field, val) => setStudents(students.map((s, idx) => (idx === i ? { ...s, [field]: val } : s)));

  return (
    <OnboardingShell title="Add your students" subtitle="Add students individually or upload them in bulk." onBack={onBack}>
      <SetupProgress current="students" />
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        {students.map((s, i) => (
          <div key={i} className="border border-border rounded-lg p-3 space-y-3 relative">
            <button onClick={() => remove(i)} className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            <div>
              <Label className="text-xs">Student name</Label>
              <Input value={s.full_name} onChange={(e) => update(i, "full_name", e.target.value)} placeholder="Student name" className="mt-1 h-10" />
            </div>
            <div>
              <Label className="text-xs">Parent / Guardian name</Label>
              <Input value={s.parent_name} onChange={(e) => update(i, "parent_name", e.target.value)} placeholder="Parent name" className="mt-1 h-10" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Parent email</Label>
                <Input value={s.parent_email} onChange={(e) => update(i, "parent_email", e.target.value)} placeholder="Email" className="mt-1 h-10" type="email" />
              </div>
              <div>
                <Label className="text-xs">Parent phone</Label>
                <Input value={s.parent_phone} onChange={(e) => update(i, "parent_phone", e.target.value)} placeholder="Phone" className="mt-1 h-10" />
              </div>
            </div>
          </div>
        ))}
        <Button variant="outline" onClick={add} className="w-full h-11"><Plus className="h-4 w-4 mr-2" /> Add student</Button>
        <Button variant="outline" disabled className="w-full h-11 opacity-50"><Upload className="h-4 w-4 mr-2" /> Import students (coming soon)</Button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => onNext([])} className="flex-1 h-11">I'll do this later</Button>
          <Button onClick={() => onNext(students)} disabled={students.length > 0 && students.some((s) => !s.full_name)} loading={loading} className="flex-1 h-11">Continue</Button>
        </div>
      </div>
    </OnboardingShell>
  );
}