import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import OnboardingShell from "./OnboardingShell";
import SetupProgress from "./SetupProgress";

function defaultYear() {
  const now = new Date();
  const y = now.getFullYear();
  return now.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
}

const YEARS = ["2025/2026", "2026/2027", "2027/2028", "2028/2029"];
const TERMS = ["First Term", "Second Term", "Third Term"];

export default function AcademicSessionStep({ onNext, onBack, loading, error, notice }) {
  const [academicYear, setAcademicYear] = useState(defaultYear());
  const [activeTerm, setActiveTerm] = useState("First Term");

  return (
    <OnboardingShell title="Set up your academic session" subtitle="Choose the current academic session and term for your school." onBack={onBack} notice={notice}>
      <SetupProgress current="session" />
      <div className="space-y-4">
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        <div>
          <Label>Academic session</Label>
          <Select value={academicYear} onValueChange={setAcademicYear}>
            <SelectTrigger className="mt-1.5 h-11"><SelectValue placeholder="Select session" /></SelectTrigger>
            <SelectContent>
              {YEARS.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Current term</Label>
          <Select value={activeTerm} onValueChange={setActiveTerm}>
            <SelectTrigger className="mt-1.5 h-11"><SelectValue placeholder="Select term" /></SelectTrigger>
            <SelectContent>
              {TERMS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground mt-1.5">We'll automatically create First Term, Second Term, and Third Term for this session.</p>
        </div>
        <Button onClick={() => onNext({ academicYear, activeTerm })} loading={loading} className="w-full h-11">Continue</Button>
      </div>
    </OnboardingShell>
  );
}