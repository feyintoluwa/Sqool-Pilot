import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Info } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";

export default function SecureAccountStep({ passwords, onChange, onNext, onBack, loading, error, emailTaken }) {
  const [localError, setLocalError] = useState("");

  const handleSubmit = () => {
    if (passwords.password !== passwords.confirm) { setLocalError("Passwords do not match."); return; }
    if (passwords.password.length < 8) { setLocalError("Password must be at least 8 characters."); return; }
    setLocalError("");
    onNext();
  };

  return (
    <OnboardingShell title="Secure your school account" onBack={onBack}>
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-primary/5 border border-primary/20 text-xs text-muted-foreground">
          <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-foreground mb-1">Password Requirements</p>
            <p>Your password must include: <strong>letters</strong>, <strong>numbers</strong>, and at least one <strong>special character</strong> (e.g. @, #, !, $).</p>
          </div>
        </div>
        {(localError || error) && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{localError || error}</div>}
        {emailTaken && (
          <a href="/login" className="block text-center text-sm font-semibold text-primary hover:underline">
            Log in and continue your school setup
          </a>
        )}
        <div>
          <Label>Password</Label>
          <PasswordInput value={passwords.password} onChange={(e) => onChange({ ...passwords, password: e.target.value })} placeholder="Create password" className="mt-1.5 h-11" />
        </div>
        <div>
          <Label>Confirm password</Label>
          <PasswordInput value={passwords.confirm} onChange={(e) => onChange({ ...passwords, confirm: e.target.value })} placeholder="Confirm password" className="mt-1.5 h-11" />
        </div>
        <Button onClick={handleSubmit} disabled={loading || !passwords.password || !passwords.confirm} loading={loading} className="w-full h-11">Create school</Button>
      </div>
    </OnboardingShell>
  );
}