import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, X, Loader2 } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";

export default function UsernameStep({ username, onChange, onNext, onBack }) {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!username || username.length < 5) { setStatus(null); return; }
    setStatus("checking");
    const timer = setTimeout(async () => {
      try {
        const existing = await base44.entities.School.filter({ username });
        setStatus(existing.length > 0 ? "taken" : "available");
      } catch { setStatus(null); }
    }, 500);
    return () => clearTimeout(timer);
  }, [username]);

  const handleChange = (val) => {
    onChange(val.toLowerCase().replace(/[^a-z0-9]/g, ""));
  };

  return (
    <OnboardingShell title="Create your school username" subtitle="This is your school's unique identity on Sqool Pilot. We'll use it to keep your school's data separate and make your school easy to identify." onBack={onBack}>
      <div className="space-y-4">
        <div>
          <Label>School username</Label>
          <Input value={username} onChange={(e) => handleChange(e.target.value)} placeholder="brightfutureacademy" className="mt-1.5 h-11 font-mono" />
          <p className="text-xs text-muted-foreground mt-1.5">Use lowercase letters and numbers. No spaces.</p>
          <p className="text-xs text-muted-foreground mt-1">Your Sqool Pilot school link will be based on this username.</p>
        </div>
        {status === "checking" && <p className="text-sm text-muted-foreground flex items-center gap-1.5"><Loader2 className="h-4 w-4 animate-spin" /> Checking availability…</p>}
        {status === "available" && <p className="text-sm text-success flex items-center gap-1.5"><Check className="h-4 w-4" /> Available</p>}
        {status === "taken" && <p className="text-sm text-destructive flex items-center gap-1.5"><X className="h-4 w-4" /> This username is already taken</p>}
        <Button onClick={onNext} disabled={status !== "available"} className="w-full h-11">Continue</Button>
      </div>
    </OnboardingShell>
  );
}