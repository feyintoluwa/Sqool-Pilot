import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { CalendarDays, ArrowRight, CheckCircle2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "@/lib/toastCompat";
import AppLoader from "@/components/shared/AppLoader";

const DEFAULT_TERMS = [
  { name: "First Term", start_date: "", end_date: "", is_active: false },
  { name: "Second Term", start_date: "", end_date: "", is_active: false },
  { name: "Third Term", start_date: "", end_date: "", is_active: false },
];

export default function AcademicYearSetupGate({ children }) {
  const { school, loading } = useSchoolContext();
  const qc = useQueryClient();
  const now = new Date();
  const [name, setName] = useState(`${now.getFullYear()}/${now.getFullYear() + 1}`);
  const [terms, setTerms] = useState(DEFAULT_TERMS.map((t) => ({ ...t })));
  const [saving, setSaving] = useState(false);

  const { data: years = [], isLoading } = useQuery({
    queryKey: ["academic-years-gate", school?.id],
    queryFn: () => (school ? base44.entities.AcademicYear.filter({ school_id: school.id }) : []),
    enabled: !!school,
  });

  if (loading || isLoading) return <AppLoader />;

  const hasCurrent = years.some((y) => y.is_current);
  if (hasCurrent) return children;

  const updateTerm = (i, field, value) =>
    setTerms((ts) => ts.map((t, idx) => (idx === i ? { ...t, [field]: value } : t)));

  const setExistingCurrent = async (yearId) => {
    setSaving(true);
    try {
      await Promise.all(
        years.map((y) => base44.entities.AcademicYear.update(y.id, { is_current: y.id === yearId }))
      );
      qc.invalidateQueries({ queryKey: ["academic-years-gate"] });
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      toast.success("Academic year set as current");
    } catch {
      toast.error("Could not update current year");
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.error("Enter a name for the academic year");
      return;
    }
    setSaving(true);
    try {
      await base44.entities.AcademicYear.create({
        name: name.trim(),
        school_id: school.id,
        is_current: true,
        terms,
      });
      qc.invalidateQueries({ queryKey: ["academic-years-gate"] });
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      toast.success("Academic year created — you're all set!");
    } catch {
      toast.error("Could not create academic year");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-start justify-center py-6">
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <div className="inline-flex h-12 w-12 rounded-xl bg-primary/10 items-center justify-center mb-3">
            <CalendarDays className="h-6 w-6 text-primary" />
          </div>
          <h1 className="text-xl font-bold">Set your academic year</h1>
          <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto">
            Attendance, fees, grades and report cards are all organized by academic year. Set one before continuing.
          </p>
        </div>

        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-warning/10 border border-warning/20 mb-5">
          <Info className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <p className="text-xs text-warning">You need a current academic year before you can manage students, attendance, fees or results.</p>
        </div>

        {years.length > 0 && (
          <div className="mb-5 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Existing years</p>
            {years.map((y) => (
              <Card key={y.id} className="p-3 flex items-center justify-between border shadow-none">
                <span className="font-medium text-sm">{y.name}</span>
                <Button size="sm" variant="outline" className="rounded-lg" disabled={saving} onClick={() => setExistingCurrent(y.id)}>
                  <CheckCircle2 className="h-4 w-4 mr-1" /> Set as Current
                </Button>
              </Card>
            ))}
          </div>
        )}

        <Card className="p-5 border shadow-sm space-y-4">
          <div>
            <Label>Academic Year Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 2026/2027" className="mt-1.5 h-10 rounded-xl" />
          </div>

          <div>
            <p className="text-sm font-medium mb-2">Terms <span className="text-muted-foreground text-xs">(dates optional — you can set them later)</span></p>
            <div className="space-y-3">
              {terms.map((t, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <span className="text-sm font-medium truncate">{t.name}</span>
                  <span className="text-muted-foreground text-xs px-1">to</span>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" value={t.start_date} onChange={(e) => updateTerm(i, "start_date", e.target.value)} className="h-9 rounded-lg text-xs" />
                    <Input type="date" value={t.end_date} onChange={(e) => updateTerm(i, "end_date", e.target.value)} className="h-9 rounded-lg text-xs" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Button onClick={handleCreate} disabled={saving} className="w-full h-11 rounded-xl">
            {saving ? "Creating..." : "Create & Set as Current"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Card>
      </div>
    </div>
  );
}