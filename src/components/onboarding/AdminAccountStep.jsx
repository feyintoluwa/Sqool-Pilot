import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import OnboardingShell from "./OnboardingShell";
import { formatNigerianPhone } from "@/lib/phone";
import { isValidEmail } from "@/lib/email";
import EmailInput from "@/components/shared/EmailInput";

export default function AdminAccountStep({ data, onChange, onNext, onBack, isAuthed, loading, error }) {
  return (
    <OnboardingShell title="Create your administrator account" subtitle="This account will have full control of your school's Sqool Pilot workspace." onBack={onBack}>
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>First name</Label>
            <Input value={data.first_name} onChange={(e) => onChange({ ...data, first_name: e.target.value })} placeholder="Enter first name" className="mt-1.5 h-11" />
          </div>
          <div>
            <Label>Surname</Label>
            <Input value={data.surname} onChange={(e) => onChange({ ...data, surname: e.target.value })} placeholder="Enter surname" className="mt-1.5 h-11" />
          </div>
        </div>
        <div>
          <Label>Phone number</Label>
          <Input value={data.phone} onChange={(e) => onChange({ ...data, phone: formatNigerianPhone(e.target.value) })} placeholder="+2348012345678" className="mt-1.5 h-11" inputMode="tel" />
        </div>
        <div>
          <Label>Email address</Label>
          <EmailInput value={data.email} onChange={(v) => onChange({ ...data, email: v })} placeholder="school@example.com" disabled={isAuthed} className="mt-1.5 h-11" />
        </div>
        <Button onClick={onNext} disabled={!data.first_name || !data.surname || !data.phone || !isValidEmail(data.email)} loading={loading} className="w-full h-11">Continue</Button>
      </div>
    </OnboardingShell>
  );
}