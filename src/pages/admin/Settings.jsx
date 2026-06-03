import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Save, School, Clock, Upload, X, AlertTriangle, Trash2, Sun, Moon, Monitor } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";
import DeleteSchoolDialog from "@/components/settings/DeleteSchoolDialog";
import { useTheme } from "@/lib/ThemeContext";
import { cn } from "@/lib/utils";

export default function AdminSettings() {
  const { school, loading } = useSchoolContext();
  const { theme, setTheme } = useTheme();
  const qc = useQueryClient();
  const [schoolName, setSchoolName] = useState("");
  const [deleteDialog, setDeleteDialog] = useState(null); // null | "data" | "account"
  const [saving, setSaving] = useState(false);
  const [windowEnd, setWindowEnd] = useState("10:00");
  const [savingWindow, setSavingWindow] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [signatureUrl, setSignatureUrl] = useState("");
  const fileInputRef = useRef(null);
  const signatureInputRef = useRef(null);

  const { data: configs = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () => base44.entities.GradingConfig.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const gradingConfig = configs[0];

  useEffect(() => {
    if (school) {
      setSchoolName(school.name || "");
      setLogoUrl(school.logo_url || "");
      setSignatureUrl(school.principal_signature_url || "");
    }
  }, [school]);

  const [pendingLogoFile, setPendingLogoFile] = useState(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState("");
  const [savingLogo, setSavingLogo] = useState(false);
  const [logoError, setLogoError] = useState("");

  const [pendingSignatureFile, setPendingSignatureFile] = useState(null);
  const [pendingSignaturePreview, setPendingSignaturePreview] = useState("");
  const [savingSignature, setSavingSignature] = useState(false);
  const [signatureError, setSignatureError] = useState("");

  const handleLogoSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    setLogoError("");

    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setLogoError("Invalid file type. Only PNG or JPEG images are accepted.");
      return;
    }
    if (file.size > 1 * 1024 * 1024) {
      setLogoError(`File is too large (${(file.size / 1024 / 1024).toFixed(2)}MB). Logo must be under 1MB.`);
      return;
    }
    setPendingLogoFile(file);
    setPendingLogoPreview(URL.createObjectURL(file));
  };

  const handleSaveLogo = async () => {
    if (!pendingLogoFile) return;
    setSavingLogo(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file: pendingLogoFile });
    await base44.entities.School.update(school.id, { logo_url: file_url });
    setLogoUrl(file_url);
    setPendingLogoFile(null);
    setPendingLogoPreview("");
    qc.invalidateQueries({ queryKey: ["school"] });
    setSavingLogo(false);
    toast.success("Logo saved successfully");
  };

  const handleCancelLogo = () => {
    setPendingLogoFile(null);
    setPendingLogoPreview("");
    setLogoError("");
  };

  const handleRemoveLogo = async () => {
    await base44.entities.School.update(school.id, { logo_url: "" });
    setLogoUrl("");
    qc.invalidateQueries({ queryKey: ["school"] });
    toast.success("Logo removed");
  };

  const handleSignatureSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    setSignatureError("");

    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setSignatureError("Invalid file type. Only PNG or JPEG images are accepted.");
      return;
    }
    if (file.size > 1 * 1024 * 1024) {
      setSignatureError(`File is too large (${(file.size / 1024 / 1024).toFixed(2)}MB). Signature must be under 1MB.`);
      return;
    }
    setPendingSignatureFile(file);
    setPendingSignaturePreview(URL.createObjectURL(file));
  };

  const handleSaveSignature = async () => {
    if (!pendingSignatureFile) return;
    setSavingSignature(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file: pendingSignatureFile });
    await base44.entities.School.update(school.id, { principal_signature_url: file_url });
    setSignatureUrl(file_url);
    setPendingSignatureFile(null);
    setPendingSignaturePreview("");
    qc.invalidateQueries({ queryKey: ["school"] });
    setSavingSignature(false);
    toast.success("Signature saved successfully");
  };

  const handleCancelSignature = () => {
    setPendingSignatureFile(null);
    setPendingSignaturePreview("");
    setSignatureError("");
  };

  const handleRemoveSignature = async () => {
    await base44.entities.School.update(school.id, { principal_signature_url: "" });
    setSignatureUrl("");
    qc.invalidateQueries({ queryKey: ["school"] });
    toast.success("Signature removed");
  };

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

  if (loading || !school) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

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

        {/* School Logo */}
        <Card className="border-0 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-violet-100 dark:bg-violet-950 flex items-center justify-center">
              <Upload className="h-5 w-5 text-violet-600" />
            </div>
            <div>
              <h3 className="font-semibold">School Logo</h3>
              <p className="text-sm text-muted-foreground">PNG or JPEG, max 1MB</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              {/* Preview: show pending preview first, else saved logo */}
              {pendingLogoPreview ? (
                <img src={pendingLogoPreview} alt="Preview" className="h-20 w-20 object-contain rounded-xl border border-border bg-muted" />
              ) : logoUrl ? (
                <div className="relative">
                  <img src={logoUrl} alt="School logo" className="h-20 w-20 object-contain rounded-xl border border-border bg-muted" />
                  <button
                    onClick={handleRemoveLogo}
                    className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-destructive text-white flex items-center justify-center hover:bg-destructive/90"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="h-20 w-20 rounded-xl border-2 border-dashed border-border flex items-center justify-center bg-muted/50 text-muted-foreground text-xs text-center px-1">
                  No logo
                </div>
              )}
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={handleLogoSelect}
                />
                <Button variant="outline" className="rounded-xl w-full" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-2" />
                  {pendingLogoFile ? "Change Selection" : logoUrl ? "Change Logo" : "Select Logo"}
                </Button>
                <p className="text-xs text-muted-foreground">PNG or JPEG · Max 1MB</p>
              </div>
            </div>

            {logoError && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <p className="text-sm font-medium">{logoError}</p>
              </div>
            )}

            {pendingLogoFile && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/50 border border-border">
                <span className="text-sm flex-1 truncate text-muted-foreground">{pendingLogoFile.name} ({(pendingLogoFile.size / 1024).toFixed(0)}KB)</span>
                <Button size="sm" className="rounded-lg" onClick={handleSaveLogo} disabled={savingLogo}>
                  <Save className="h-3.5 w-3.5 mr-1.5" />{savingLogo ? "Saving..." : "Save Logo"}
                </Button>
                <Button size="sm" variant="ghost" className="rounded-lg" onClick={handleCancelLogo}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </Card>

        {/* Principal Signature */}
        <Card className="border-0 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center">
              <Upload className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h3 className="font-semibold">Principal's Signature</h3>
              <p className="text-sm text-muted-foreground">PNG or JPEG, max 1MB — used on report cards</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              {/* Preview: show pending preview first, else saved signature */}
              {pendingSignaturePreview ? (
                <img src={pendingSignaturePreview} alt="Preview" className="h-16 w-32 object-contain rounded-xl border border-border bg-muted" />
              ) : signatureUrl ? (
                <div className="relative">
                  <img src={signatureUrl} alt="Principal signature" className="h-16 w-32 object-contain rounded-xl border border-border bg-muted" />
                  <button
                    onClick={handleRemoveSignature}
                    className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-destructive text-white flex items-center justify-center hover:bg-destructive/90"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="h-16 w-32 rounded-xl border-2 border-dashed border-border flex items-center justify-center bg-muted/50 text-muted-foreground text-xs text-center px-1">
                  No signature
                </div>
              )}
              <div className="space-y-2">
                <input
                  ref={signatureInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={handleSignatureSelect}
                />
                <Button variant="outline" className="rounded-xl w-full" onClick={() => signatureInputRef.current?.click()}>
                  <Upload className="h-4 w-4 mr-2" />
                  {pendingSignatureFile ? "Change Selection" : signatureUrl ? "Change Signature" : "Select Signature"}
                </Button>
                <p className="text-xs text-muted-foreground">PNG or JPEG · Max 1MB</p>
              </div>
            </div>

            {signatureError && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <p className="text-sm font-medium">{signatureError}</p>
              </div>
            )}

            {pendingSignatureFile && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/50 border border-border">
                <span className="text-sm flex-1 truncate text-muted-foreground">{pendingSignatureFile.name} ({(pendingSignatureFile.size / 1024).toFixed(0)}KB)</span>
                <Button size="sm" className="rounded-lg" onClick={handleSaveSignature} disabled={savingSignature}>
                  <Save className="h-3.5 w-3.5 mr-1.5" />{savingSignature ? "Saving..." : "Save Signature"}
                </Button>
                <Button size="sm" variant="ghost" className="rounded-lg" onClick={handleCancelSignature}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </Card>

        {/* Attendance Window */}
        <Card className="border-0 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-950 flex items-center justify-center">
              <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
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
        {/* Appearance */}
        <Card className="border-0 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center">
              {theme === "dark" ? <Moon className="h-5 w-5 text-indigo-500" /> : <Sun className="h-5 w-5 text-indigo-600" />}
            </div>
            <div>
              <h3 className="font-semibold">Appearance</h3>
              <p className="text-sm text-muted-foreground">Choose your preferred display theme</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { value: "light", icon: Sun, label: "Light Mode" },
              { value: "dark", icon: Moon, label: "Dark Mode" },
            ].map(({ value, icon: Icon, label }) => (
              <button
                key={value}
                onClick={() => setTheme(value)}
                className={cn(
                  "flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all",
                  theme === value
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-muted-foreground hover:border-muted-foreground hover:bg-muted"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="text-sm font-medium">{label}</span>
              </button>
            ))}
          </div>
        </Card>

        {/* Danger Zone */}
        <Card className="border border-destructive/40 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 rounded-xl bg-destructive/10 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <h3 className="font-semibold text-destructive">Danger Zone</h3>
              <p className="text-sm text-muted-foreground">Irreversible actions — proceed with caution</p>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-4 rounded-xl border border-destructive/20 bg-destructive/5">
              <div>
                <p className="font-medium text-sm">Delete School Data</p>
                <p className="text-xs text-muted-foreground mt-0.5">Permanently delete all students, teachers, grades, attendance and fees. School account remains.</p>
              </div>
              <Button variant="outline" size="sm" className="rounded-xl border-destructive text-destructive hover:bg-destructive hover:text-white shrink-0 ml-4" onClick={() => setDeleteDialog("data")}>
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />Delete Data
              </Button>
            </div>
            <div className="flex items-center justify-between p-4 rounded-xl border border-destructive/20 bg-destructive/5">
              <div>
                <p className="font-medium text-sm">Delete School Account</p>
                <p className="text-xs text-muted-foreground mt-0.5">Permanently delete the school account and all associated data. This cannot be undone.</p>
              </div>
              <Button variant="destructive" size="sm" className="rounded-xl shrink-0 ml-4" onClick={() => setDeleteDialog("account")}>
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />Delete Account
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <DeleteSchoolDialog
        open={!!deleteDialog}
        onOpenChange={(open) => { if (!open) setDeleteDialog(null); }}
        school={school}
        deleteType={deleteDialog}
      />
    </div>
  );
}