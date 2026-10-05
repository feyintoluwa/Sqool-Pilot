import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import OnboardingShell from "./OnboardingShell";

export default function AdminAccountStep({ data, onChange, onNext, onBack, isAuthed, loading, error }) {
  return (
    <OnboardingShell title="Create your administrator account" subtitle="This account will have full control of your school's Sqool Pilot workspace." onBack={onBack}>
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        <div>
          <Label>Full name</Label>
          <Input value={data.full_name} onChange={(e) => onChange({ ...data, full_name: e.target.value })} placeholder="e.g. Ibrahim Showunmi" disabled={isAuthed} className="mt-1.5 h-11" />
        </div>
        <div>
          <Label>Phone number</Label>
          <Input value={data.phone} onChange={(e) => onChange({ ...data, phone: e.target.value })} placeholder="080…" className="mt-1.5 h-11" inputMode="tel" />
        </div>
        <div>
          <Label>Email address</Label>
          <Input value={data.email} onChange={(e) => onChange({ ...data, email: e.target.value })} placeholder="school@example.com" disabled={isAuthed} className="mt-1.5 h-11" type="email" />
        </div>
        <Button onClick={onNext} disabled={!data.full_name || !data.phone || !data.email} loading={loading} className="w-full h-11">Continue</Button>
      </div>
    </OnboardingShell>
  );
}