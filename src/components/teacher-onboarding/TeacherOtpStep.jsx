import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import OnboardingShell from "@/components/onboarding/OnboardingShell";
import ResendCodeButton from "@/components/shared/ResendCodeButton";

export default function TeacherOtpStep({ email, onVerify, onBack, loading, error }) {
  const [otp, setOtp] = useState("");

  return (
    <OnboardingShell title="Verify your email" subtitle={`We sent a 6-digit code to ${email}`} onBack={onBack}>
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        <div>
          <Label>Verification code</Label>
          <Input
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            placeholder="123456"
            className="mt-1.5 h-11 text-center text-lg tracking-widest font-mono"
            inputMode="numeric"
            maxLength={6}
            autoFocus
          />
        </div>
        <Button onClick={() => onVerify(otp)} disabled={loading || otp.length < 6} loading={loading} className="w-full h-11">
          Verify and continue
        </Button>
        <ResendCodeButton email={email} />
      </div>
    </OnboardingShell>
  );
}