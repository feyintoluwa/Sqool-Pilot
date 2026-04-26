import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Save, School } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";

export default function AdminSettings() {
  const [schoolName, setSchoolName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      setSchoolName(user?.school_name || "");
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    await base44.auth.updateMe({ school_name: schoolName });
    setSaving(false);
    toast.success("Settings saved");
  };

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
        </div>
        <Button onClick={handleSave} disabled={saving} className="mt-6 rounded-xl">
          <Save className="h-4 w-4 mr-2" />{saving ? "Saving..." : "Save Changes"}
        </Button>
      </Card>
    </div>
  );
}