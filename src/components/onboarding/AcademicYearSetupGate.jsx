import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowRight, Info, X, ChevronDown, ChevronUp } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Link } from "react-router-dom";
import { toast } from "@/lib/toastCompat";
import AppLoader from "@/components/shared/AppLoader";

export default function AcademicYearSetupGate({ children }) {
  const qc = useQueryClient();
  const [schoolId, setSchoolId] = useState(null);
  const [loading, setLoading] = useState(true);
  const now = new Date();
  const [name, setName] = useState(`${now.getFullYear()}/${now.getFullYear() + 1}`);
  const [saving, setSaving] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    base44.auth.me().then((user) => {
      setSchoolId(user?.school_id || user?.data?.school_id || null);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const { data: currentYear, isLoading: yearLoading } = useQuery({
    queryKey: ["current-academic-year", schoolId],
    queryFn: () =>
      base44.entities.AcademicYear
        .filter({ school_id: schoolId, is_current: true })
        .then((r) => r[0] || null),
    enabled: !!schoolId,
  });

  if (loading || (schoolId && yearLoading)) return <AppLoader />;
  if (currentYear || dismissed) return children;

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.error("Enter a name for the academic year");
      return;
    }
    setSaving(true);
    try {
      await base44.entities.AcademicYear.create({
        name: name.trim(),
        school_id: schoolId,
        is_current: true,
        terms: [
          { name: "First Term", start_date: "", end_date: "", is_active: false },
          { name: "Second Term", start_date: "", end_date: "", is_active: false },
          { name: "Third Term", start_date: "", end_date: "", is_active: false },
        ],
      });
      qc.invalidateQueries({ queryKey: ["current-academic-year"] });
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      toast.success("Academic year created — you're all set!");
    } catch {
      toast.error("Could not create academic year");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4 rounded-xl bg-warning/10 border border-warning/20 p-3 sm:p-4">
        <div className="flex items-start gap-2.5">
          <Info className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground">Set your academic year to continue</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Attendance, fees, grades and report cards are organized by academic year. Set one before recording data.
            </p>
            <div className="flex items-center gap-2 mt-2.5 flex-wrap">
              <Button size="sm" variant="default" className="rounded-lg h-8" onClick={() => setShowForm((s) => !s)}>
                {showForm ? (
                  <><ChevronUp className="h-3.5 w-3.5 mr-1" />Hide</>
                ) : (
                  <><ChevronDown className="h-3.5 w-3.5 mr-1" />Set up now</>
                )}
              </Button>
              <Link to="/admin/academic-years" className="text-xs text-primary font-medium hover:underline">
                Go to Academic Years
              </Link>
              <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground" onClick={() => setDismissed(true)}>
                Dismiss
              </Button>
            </div>
            {showForm && (
              <Card className="mt-3 p-3 border shadow-none space-y-3">
                <div>
                  <Label className="text-xs">Academic Year Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. 2026/2027"
                    className="mt-1 h-9 rounded-lg"
                  />
                </div>
                <Button size="sm" onClick={handleCreate} disabled={saving} className="rounded-lg h-9">
                  {saving ? "Creating..." : "Create & Set as Current"} <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </Card>
            )}
          </div>
          <button onClick={() => setDismissed(true)} className="text-muted-foreground hover:text-foreground shrink-0" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}