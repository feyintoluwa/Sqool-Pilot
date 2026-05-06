import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Save, School, Clock } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";

export default function AdminSettings() {
  const { school, loading } = useSchoolContext();
  const qc = useQueryClient();
  const [schoolName, setSchoolName] = useState("");
  const [saving, setSaving] = useState(false);
  const [windowEnd, setWindowEnd] = useState("10:00");
  const [savingWindow, setSavingWindow] = useState(false);

  const { data: configs = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () => base44.entities.GradingConfig.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const gradingConfig = configs[0];

  useEffect(() => {
    if (school) setSchoolName(school.name || "");
  }, [school]);

  useEffect(() => {
    if (gradingConfig) setWindowEnd(gradingConfig.attendance_window_end || "10:00");
  }, [gradingConfig]);

  const handleSaveSchool = async () => {
    if (!school?.id) return;
    setSaving(true);
    await base44.entities.School.update(school.id, { name: schoolName });
    setSaving(false);
    toast.success("School name updated");
  };

  const handleSaveWindow = async () => {
    if (!school?.id) return;
    setSavingWindow(true);
    if (gradingConfig) {
      await base44.entities.GradingConfig.update(gradingConfig.id, { attendance_window_end: windowEnd });
    } else {
      await base44.entities.GradingConfig.create({ school_id: school.id, attendance_window_end: windowEnd });
    }
    qc.invalidateQueries({ queryKey: ["grading-config"] });
    setSavingWindow(false);
    toast.success("Attendance window updated");
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Settings" description="Manage your school settings" />
      <div className="space-y-5 max-w-lg">
        {/* School Info */}
        <Card className="border-0 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <School className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">School Information</h3>
              <p className="text-sm text-muted-foreground">Update your school details</p>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <Label>School Name</Label>
              <Input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className="mt-1.5 h-10 rounded-xl" placeholder="Springfield Academy" />
            </div>
            <div>
              <Label>School Username</Label>
              <Input value={school?.username || ""} disabled className="mt-1.5 h-10 rounded-xl font-mono bg-muted" />
              <p className="text-xs text-muted-foreground mt-1">Username cannot be changed after registration</p>
            </div>
            <div>
              <Label>Admin Email</Label>
              <Input value={school?.admin_email || ""} disabled className="mt-1.5 h-10 rounded-xl bg-muted" />
            </div>
          </div>
          <Button onClick={handleSaveSchool} disabled={saving || !schoolName.trim()} className="mt-6 rounded-xl">
            <Save className="h-4 w-4 mr-2" />{saving ? "Saving..." : "Save Changes"}
          </Button>
        </Card>

        {/* Attendance Window */}
        <Card className="border-0 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-amber-50 flex items-center justify-center">
              <Clock className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <h3 className="font-semibold">Attendance Submission Window</h3>
              <p className="text-sm text-muted-foreground">Set the deadline for teachers to submit daily attendance</p>
            </div>
          </div>
          <div>
            <Label>Submission Deadline (Time)</Label>
            <Input
              type="time"
              value={windowEnd}
              onChange={(e) => setWindowEnd(e.target.value)}
              className="mt-1.5 h-10 rounded-xl w-36"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Teachers will not be able to submit attendance after this time on the same day.
            </p>
          </div>
          <Button onClick={handleSaveWindow} disabled={savingWindow} className="mt-6 rounded-xl">
            <Save className="h-4 w-4 mr-2" />{savingWindow ? "Saving..." : "Save Window"}
          </Button>
        </Card>
      </div>
    </div>
  );
}