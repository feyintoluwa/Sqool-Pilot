import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import OnboardingShell from "./OnboardingShell";

const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
  "FCT (Abuja)", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina",
  "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo",
  "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

export default function SchoolDetailsStep({ data, onChange, onNext, onBack }) {
  return (
    <OnboardingShell title="Let's get to know your school" subtitle="This information will be used to personalize your school's Sqool Pilot workspace." onBack={onBack}>
      <div className="space-y-4">
        <div>
          <Label>School name</Label>
          <Input value={data.name} onChange={(e) => onChange({ ...data, name: e.target.value })} placeholder="e.g. Bright Future Academy" className="mt-1.5 h-11" />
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
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>State</Label>
            <Select value={data.state} onValueChange={(v) => onChange({ ...data, state: v })}>
              <SelectTrigger className="mt-1.5 h-11"><SelectValue placeholder="Select state" /></SelectTrigger>
              <SelectContent>
                {NIGERIAN_STATES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>City / Town</Label>
            <Input value={data.city} onChange={(e) => onChange({ ...data, city: e.target.value })} placeholder="Enter city" className="mt-1.5 h-11" />
          </div>
        </div>
        <Button onClick={onNext} disabled={!data.name || !data.school_type || !data.state} className="w-full h-11">Continue</Button>
      </div>
    </OnboardingShell>
  );
}