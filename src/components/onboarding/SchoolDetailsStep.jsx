import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import OnboardingShell from "./OnboardingShell";
import { NIGERIA_STATES, getLgasForState } from "@/lib/nigeriaLgas";
import { upperName } from "@/lib/nameCase";

export default function SchoolDetailsStep({ data, onChange, onNext, onBack, notice }) {
  const lgas = getLgasForState(data.state);
  // Keep a previously saved value visible if it isn't an official LGA
  const legacyCity = data.city && !lgas.includes(data.city) ? data.city : null;

  return (
    <OnboardingShell title="Let's get to know your school" subtitle="This information will be used to personalize your school's Sqool Pilot workspace." onBack={onBack} notice={notice}>
      <div className="space-y-4">
        <div>
          <Label>School name</Label>
          <Input value={data.name} onChange={(e) => onChange({ ...data, name: upperName(e.target.value) })} placeholder="e.g. BRIGHT FUTURE ACADEMY" className="mt-1.5 h-11" />
        </div>
        <div>
          <Label>School type</Label>
          <Select value={data.school_type} onValueChange={(v) => onChange({ ...data, school_type: v })}>
            <SelectTrigger className="mt-1.5 h-11"><SelectValue placeholder="Select school type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="nursery_primary">Nursery &amp; Primary</SelectItem>
              <SelectItem value="secondary">Secondary</SelectItem>
              <SelectItem value="nursery_primary_secondary">Nursery, Primary &amp; Secondary</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>State</Label>
            <Select value={data.state} onValueChange={(v) => onChange({ ...data, state: v, city: "" })}>
              <SelectTrigger className="mt-1.5 h-11"><SelectValue placeholder="Select state" /></SelectTrigger>
              <SelectContent>
                {NIGERIA_STATES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>LGA</Label>
            <Select
              value={data.city || ""}
              onValueChange={(v) => onChange({ ...data, city: v })}
              disabled={!data.state}
            >
              <SelectTrigger className="mt-1.5 h-11"><SelectValue placeholder={data.state ? "Select LGA" : "Select state first"} /></SelectTrigger>
              <SelectContent>
                {legacyCity && <SelectItem value={legacyCity}>{legacyCity}</SelectItem>}
                {lgas.map((lga) => <SelectItem key={lga} value={lga}>{lga}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Referral code (optional)</Label>
          <Input
            value={data.referral_code || ""}
            onChange={(e) => onChange({ ...data, referral_code: e.target.value.toUpperCase() })}
            placeholder="e.g. SQP-7K4M2"
            maxLength={12}
            className="mt-1.5 h-11 font-mono uppercase tracking-wider"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Have an invite code from another school? Enter it here.
          </p>
        </div>
        <Button onClick={onNext} disabled={!data.name || !data.school_type || !data.state || !data.city} className="w-full h-11">Continue</Button>
      </div>
    </OnboardingShell>
  );
}