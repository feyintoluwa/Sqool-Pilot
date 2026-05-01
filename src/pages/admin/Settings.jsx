import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Save, School } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";

export default function AdminSettings() {
  const { school, loading } = useSchoolContext();
  const [schoolName, setSchoolName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (school) setSchoolName(school.name || "");
  }, [school]);

  const handleSave = async () => {
    if (!school?.id) return;
    setSaving(true);
    await base44.entities.School.update(school.id, { name: schoolName });
    setSaving(false);
    toast.success("School name updated");
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Settings" description="Manage your school settings" />
      <Card className="border-0 shadow-sm p-6 max-w-lg">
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
        <Button onClick={handleSave} disabled={saving || !schoolName.trim()} className="mt-6 rounded-xl">
          <Save className="h-4 w-4 mr-2" />{saving ? "Saving..." : "Save Changes"}
        </Button>
      </Card>
    </div>
  );
}