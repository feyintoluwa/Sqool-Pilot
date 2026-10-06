import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Info } from "@/lib/icons";
import OnboardingShell from "@/components/onboarding/OnboardingShell";

export default function TeacherPasswordStep({ passwords, onChange, onNext, onBack, loading, error }) {
  const [localError, setLocalError] = useState("");

  const handleSubmit = () => {
    if (passwords.password !== passwords.confirm) { setLocalError("Passwords do not match."); return; }
    if (passwords.password.length < 8) { setLocalError("Password must be at least 8 characters."); return; }
    setLocalError("");
    onNext();
  };

  return (
    <OnboardingShell title="Secure your account" subtitle="Create a password you'll use to log in to Sqool Pilot." onBack={onBack}>
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-primary/5 border border-primary/20 text-xs text-muted-foreground">
          <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-foreground mb-1">Password Requirements</p>
            <p>At least <strong>8 characters</strong> with <strong>letters</strong>, <strong>numbers</strong>, and one <strong>special character</strong> (e.g. @, #, !, $).</p>
          </div>
        </div>
        {(localError || error) && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{localError || error}</div>}
        <div>
          <Label>Password</Label>
          <PasswordInput value={passwords.password} onChange={(e) => onChange({ ...passwords, password: e.target.value })} placeholder="Create password" className="mt-1.5 h-11" />
        </div>
        <div>
          <Label>Confirm password</Label>
          <PasswordInput value={passwords.confirm} onChange={(e) => onChange({ ...passwords, confirm: e.target.value })} placeholder="Confirm password" className="mt-1.5 h-11" />
        </div>
        <Button onClick={handleSubmit} disabled={loading || !passwords.password || !passwords.confirm} loading={loading} className="w-full h-11">
          Create account
        </Button>
      </div>
    </OnboardingShell>
  );
}