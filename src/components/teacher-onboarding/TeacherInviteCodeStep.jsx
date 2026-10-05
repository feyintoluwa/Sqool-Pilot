import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, AlertCircle } from "@/lib/icons";
import OnboardingShell from "@/components/onboarding/OnboardingShell";

export default function TeacherInviteCodeStep({ inviteCode, onChange, onVerify, onBack, loading, error }) {
  const [localError, setLocalError] = useState("");

  const handleSubmit = () => {
    if (!inviteCode.trim()) { setLocalError("Please enter your invitation code"); return; }
    setLocalError("");
    onVerify();
  };

  return (
    <OnboardingShell title="Enter your school invitation" subtitle="Your school administrator should have given you an invitation code." onBack={onBack}>
      <div className="space-y-4">
        {(localError || error) && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{localError || error}</span>
          </div>
        )}
        <div>
          <Label>School invitation code</Label>
          <Input
            value={inviteCode}
            onChange={(e) => { onChange(e.target.value.toUpperCase()); setLocalError(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") handleSubmit(); }}
            placeholder="SP-82K91"
            className="mt-1.5 h-11 font-mono tracking-widest text-center text-lg"
            autoFocus
          />
        </div>
        <Button onClick={handleSubmit} disabled={loading} loading={loading} className="w-full h-11">
          Continue <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Don't have a code? Contact your school administrator
        </p>
      </div>
    </OnboardingShell>
  );
}