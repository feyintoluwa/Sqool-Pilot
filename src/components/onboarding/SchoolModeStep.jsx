import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sun, Moon, Check } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";
import SetupProgress from "./SetupProgress";

const MODES = [
  { value: "day", label: "Day school", hint: "Students go home at the end of each school day", Icon: Sun },
  { value: "boarding", label: "Boarding school", hint: "Students live on campus during the term", Icon: Moon },
];

export default function SchoolModeStep({ data, onChange, onNext, onBack, loading, error, notice }) {
  const set = (patch) => onChange({ ...data, ...patch });

  return (
    <OnboardingShell
      title="How does your school run?"
      subtitle="Tell us how your school operates and what it stands for."
      onBack={onBack}
      notice={notice}
    >
      <SetupProgress current="mode" />
      <div className="space-y-5">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}

        <div>
          <Label>Type of school</Label>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {MODES.map(({ value, label, hint, Icon }) => {
              const active = data.school_mode === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => set({ school_mode: value })}
                  aria-pressed={active}
                  className={`border p-4 text-left transition-colors ${
                    active
                      ? "border-primary bg-primary-tint"
                      : "border-border bg-card hover:border-border-strong"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Icon className={`h-5 w-5 ${active ? "text-primary" : "text-muted-foreground"}`} />
                    {active && <Check className="h-4 w-4 text-primary" />}
                  </div>
                  <p className="mt-3 text-sm font-semibold text-foreground">{label}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{hint}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label htmlFor="school-motto">School motto</Label>
          <Input
            id="school-motto"
            value={data.motto || ""}
            onChange={(e) => set({ motto: e.target.value })}
            placeholder="e.g. Knowledge, Integrity, Service"
            maxLength={120}
            className="mt-1.5 h-11"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Optional. It appears on report cards and school documents.
          </p>
        </div>

        <Button
          onClick={() => onNext({ school_mode: data.school_mode, motto: (data.motto || "").trim() })}
          disabled={!data.school_mode}
          loading={loading}
          className="w-full h-11"
        >
          Continue
        </Button>
      </div>
    </OnboardingShell>
  );
}