import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight } from "@/lib/icons";
import OnboardingShell from "@/components/onboarding/OnboardingShell";

export default function TeacherAccountStep({ account, onChange, onNext, onBack }) {
  return (
    <OnboardingShell title="Create your teacher account" subtitle="Your account lets you securely access your school information from any device." onBack={onBack}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>First name</Label>
            <Input
              value={account.first_name}
              onChange={(e) => onChange({ ...account, first_name: e.target.value })}
              placeholder="First name"
              className="mt-1.5 h-11"
              autoFocus
            />
          </div>
          <div>
            <Label>Surname</Label>
            <Input
              value={account.last_name}
              onChange={(e) => onChange({ ...account, last_name: e.target.value })}
              placeholder="Surname"
              className="mt-1.5 h-11"
            />
          </div>
        </div>
        <div>
          <Label>Email address</Label>
          <Input
            type="email"
            value={account.email}
            onChange={(e) => onChange({ ...account, email: e.target.value })}
            placeholder="teacher@example.com"
            className="mt-1.5 h-11"
          />
        </div>
        <div>
          <Label>Phone number</Label>
          <Input
            type="tel"
            value={account.phone}
            onChange={(e) => onChange({ ...account, phone: e.target.value })}
            placeholder="080..."
            className="mt-1.5 h-11"
          />
        </div>
        <Button
          onClick={onNext}
          disabled={!account.first_name.trim() || !account.last_name.trim() || !account.email.trim()}
          className="w-full h-11"
        >
          Continue <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </OnboardingShell>
  );
}