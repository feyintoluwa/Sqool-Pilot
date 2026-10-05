import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight } from "@/lib/icons";
import OnboardingShell from "@/components/onboarding/OnboardingShell";

export default function TeacherAccountStep({ account, onChange, onNext, onBack }) {
  return (
    <OnboardingShell title="Create your teacher account" subtitle="Your account lets you securely access your school information from any device." onBack={onBack}>
      <div className="space-y-4">
        <div>
          <Label>Full name</Label>
          <Input
            value={account.full_name}
            onChange={(e) => onChange({ ...account, full_name: e.target.value })}
            placeholder="Enter your full name"
            className="mt-1.5 h-11"
            autoFocus
          />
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
          disabled={!account.full_name.trim() || !account.email.trim()}
          className="w-full h-11"
        >
          Continue <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </OnboardingShell>
  );
}