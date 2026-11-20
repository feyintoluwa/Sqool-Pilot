import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check } from "@/lib/icons";
import OnboardingShell from "./OnboardingShell";
import SetupProgress from "./SetupProgress";

const CLASS_GROUPS = [
  { section: "Nursery", classes: ["Nursery 1", "Nursery 2", "Nursery 3"], level: "primary" },
  { section: "Primary", classes: ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"], level: "primary" },
  { section: "Secondary", classes: ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3"], level: "secondary" },
];

function defaultSelection(schoolType) {
  const nursery = CLASS_GROUPS[0].classes.map((c) => ({ name: c, level: "primary" }));
  const primary = CLASS_GROUPS[1].classes.map((c) => ({ name: c, level: "primary" }));
  const secondary = CLASS_GROUPS[2].classes.map((c) => ({ name: c, level: "secondary" }));
  if (schoolType === "nursery_primary") return [...nursery, ...primary];
  if (schoolType === "secondary") return secondary;
  if (schoolType === "nursery_primary_secondary") return [...nursery, ...primary, ...secondary];
  return [];
}

export default function ClassesStep({ schoolType, onNext, onBack, loading, error, notice }) {
  const [classes, setClasses] = useState(defaultSelection(schoolType));

  const toggle = (cls) => {
    const exists = classes.find((c) => c.name === cls.name);
    setClasses(exists ? classes.filter((c) => c.name !== cls.name) : [...classes, cls]);
  };

  return (
    <OnboardingShell title="Set up your classes" subtitle="We've prepared a basic class structure for you. You can change it anytime." onBack={onBack} notice={notice}>
      <SetupProgress current="classes" />
      <div className="space-y-5">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        {CLASS_GROUPS.map((group) => (
          <div key={group.section}>
            <p className="text-sm font-semibold text-muted-foreground mb-2">{group.section}</p>
            <div className="space-y-1.5">
              {group.classes.map((cls) => {
                const isSelected = classes.find((c) => c.name === cls);
                return (
                  <button key={cls} onClick={() => toggle({ name: cls, level: group.level })} className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-all text-left ${isSelected ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"}`}>
                    <div className={`h-5 w-5 rounded border flex items-center justify-center shrink-0 ${isSelected ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <span className="text-sm font-medium">{cls}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <Button onClick={() => onNext(classes)} loading={loading} className="w-full h-11">Create selected classes ({classes.length})</Button>
      </div>
    </OnboardingShell>
  );
}