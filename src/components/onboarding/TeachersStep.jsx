import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2 } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";
import SetupProgress from "./SetupProgress";

export default function TeachersStep({ onNext, onBack, loading, error }) {
  const [teachers, setTeachers] = useState([]);

  const add = () => setTeachers([...teachers, { full_name: "", email: "", phone: "" }]);
  const remove = (i) => setTeachers(teachers.filter((_, idx) => idx !== i));
  const update = (i, field, val) => setTeachers(teachers.map((t, idx) => (idx === i ? { ...t, [field]: val } : t)));

  return (
    <OnboardingShell title="Add your teachers" subtitle="You can invite teachers now or do this later." onBack={onBack}>
      <SetupProgress current="staff" />
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        {teachers.map((t, i) => (
          <div key={i} className="border border-border rounded-lg p-3 space-y-3 relative">
            <button onClick={() => remove(i)} className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            <div>
              <Label className="text-xs">Full name</Label>
              <Input value={t.full_name} onChange={(e) => update(i, "full_name", e.target.value)} placeholder="Teacher name" className="mt-1 h-10" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Email</Label>
                <Input value={t.email} onChange={(e) => update(i, "email", e.target.value)} placeholder="Email" className="mt-1 h-10" type="email" />
              </div>
              <div>
                <Label className="text-xs">Phone</Label>
                <Input value={t.phone} onChange={(e) => update(i, "phone", e.target.value)} placeholder="Phone" className="mt-1 h-10" />
              </div>
            </div>
          </div>
        ))}
        <Button variant="outline" onClick={add} className="w-full h-11"><Plus className="h-4 w-4 mr-2" /> Add teacher</Button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => onNext([])} className="flex-1 h-11">Do this later</Button>
          <Button onClick={() => onNext(teachers)} disabled={teachers.length > 0 && teachers.some((t) => !t.full_name || !t.email)} loading={loading} className="flex-1 h-11">Continue</Button>
        </div>
      </div>
    </OnboardingShell>
  );
}