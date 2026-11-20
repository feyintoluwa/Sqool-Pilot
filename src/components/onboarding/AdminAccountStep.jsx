import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2 } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";
import { formatNigerianPhone } from "@/lib/phone";
import { isValidEmail } from "@/lib/email";
import EmailInput from "@/components/shared/EmailInput";
import { upperName } from "@/lib/nameCase";

export default function AdminAccountStep({ data, onChange, onNext, onBack, isAuthed, loading, error }) {
  return (
    <OnboardingShell
      title={isAuthed ? "Confirm your administrator details" : "Create your administrator account"}
      subtitle="This account will have full control of your school's Sqool Pilot workspace."
      onBack={onBack}
    >
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        {isAuthed && (
          <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
            <p>Your name and email are already verified. Add your phone number to continue.</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>First name</Label>
            <Input value={data.first_name} onChange={(e) => onChange({ ...data, first_name: upperName(e.target.value) })} placeholder="Enter first name" className="mt-1.5 h-11" />
          </div>
          <div>
            <Label>Surname</Label>
            <Input value={data.surname} onChange={(e) => onChange({ ...data, surname: upperName(e.target.value) })} placeholder="Enter surname" className="mt-1.5 h-11" />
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