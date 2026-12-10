import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAuth } from "@/lib/AuthContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Save, School, Upload, X, AlertTriangle, Trash2, Sun, Moon, User, MapPin } from "@/lib/icons";
import PageHeader from "@/components/shared/PageHeader";
import ProfileCard, { SCHOOL_TYPE_LABELS } from "@/components/settings/ProfileCard";
import { toast } from "sonner";
import DeleteSchoolDialog from "@/components/settings/DeleteSchoolDialog";
import { useTheme } from "@/lib/ThemeContext";
import { cn } from "@/lib/utils";
import { upperName } from "@/lib/nameCase";

export default function AdminSettings() {
  const { school, loading } = useSchoolContext();
  const { user: authUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const qc = useQueryClient();
  const [me, setMe] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [signatureUrl, setSignatureUrl] = useState("");
  const [savedAddress, setSavedAddress] = useState("");
  const [addressInput, setAddressInput] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);
  const fileInputRef = useRef(null);
  const signatureInputRef = useRef(null);

  useEffect(() => {
    base44.auth.me().then(setMe).catch(() => {});
  }, []);

  useEffect(() => {
    if (school) {
      setLogoUrl(school.logo_url || "");
      setSignatureUrl(school.principal_signature_url || "");
      setSavedAddress(school.address || "");
      setAddressInput(school.address || "");
    }
  }, [school]);

  // Owner = the account the platform recorded as creating the school
  const isOwner = !!school?.created_by_id && school.created_by_id === (me?.id || authUser?.id);

  const fullName =
    `${me?.first_name || ""} ${me?.last_name || ""}`.trim() ||
    me?.full_name ||
    authUser?.full_name ||
    "";

  const personalFields = [
    { label: "Full Name", value: upperName(fullName) },
    { label: "Email", value: me?.email || authUser?.email || school?.admin_email || "" },
    ...(school?.admin_phone ? [{ label: "Phone", value: school.admin_phone }] : []),
    { label: "Role", value: isOwner ? "School Owner" : "Admin" },
  ];

  const schoolFields = school
    ? [
        { label: "School Name", value: school.name },
        { label: "Username", value: school.username },
        { label: "School Type", value: SCHOOL_TYPE_LABELS[school.school_type] || school.school_type || "" },
        { label: "State", value: school.state },
        { label: "LGA", value: school.city },
        { label: "Address", value: savedAddress },
        ...(school.admin_email ? [{ label: "Admin Email", value: school.admin_email }] : []),
        ...(school.admin_phone ? [{ label: "Admin Phone", value: school.admin_phone }] : []),
      ]
    : [];

  const [pendingLogoFile, setPendingLogoFile] = useState(null);
  const [pendingLogoPreview, setPendingLogoPreview] = useState("");
  const [savingLogo, setSavingLogo] = useState(false);
  const [logoError, setLogoError] = useState("");

  const [pendingSignatureFile, setPendingSignatureFile] = useState(null);
  const [pendingSignaturePreview, setPendingSignaturePreview] = useState("");
  const [savingSignature, setSavingSignature] = useState(false);
  const [signatureError, setSignatureError] = useState("");

  const addressDirty = addressInput.trim() !== savedAddress.trim();

  const handleSaveAddress = async () => {
    if (!school?.id) return;
    const next = addressInput.trim();
    setSavingAddress(true);
    try {
      await base44.entities.School.update(school.id, { address: next });
      setSavedAddress(next);
      setAddressInput(next);
      qc.invalidateQueries({ queryKey: ["school"] });
      toast.success("School address saved");
    } catch (err) {
      toast.error("Could not save the address. Please try again.");
    } finally {
      setSavingAddress(false);
    }
  };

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
    if (!pendingLogoFile || !school?.id) return;
    setSavingLogo(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file: pendingLogoFile });
    await base44.entities.School.update(school.id, { logo_url: file_url });
    setLogoUrl(file_url);
    setPendingLogoFile(null);
    setPendingLogoPreview("");
    qc.invalidateQueries({ queryKey: ["school"] });
    setSavingLogo(false);
    toast.success("Logo saved");
  };

  const handleCancelLogo = () => {
    setPendingLogoFile(null);
    setPendingLogoPreview("");
    setLogoError("");
  };

  const handleRemoveLogo = async () => {
    if (!school?.id) return;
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
    if (!pendingSignatureFile || !school?.id) return;
    setSavingSignature(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file: pendingSignatureFile });
    await base44.entities.School.update(school.id, { principal_signature_url: file_url });
    setSignatureUrl(file_url);
    setPendingSignatureFile(null);
    setPendingSignaturePreview("");
    qc.invalidateQueries({ queryKey: ["school"] });
    setSavingSignature(false);
    toast.success("Signature saved");
  };

  const handleCancelSignature = () => {
    setPendingSignatureFile(null);
    setPendingSignaturePreview("");
    setSignatureError("");
  };

  const handleRemoveSignature = async () => {
    if (!school?.id) return;
    await base44.entities.School.update(school.id, { principal_signature_url: "" });
    setSignatureUrl("");
    qc.invalidateQueries({ queryKey: ["school"] });
    toast.success("Signature removed");
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Settings" description="View your profiles and manage school settings" />
      <div className="space-y-5 max-w-lg">
        {/* My Profile — view only */}
        <ProfileCard
          title="My Profile"
          description="Your account details from registration"
          icon={User}
          fields={personalFields}
        />

        {/* School Profile — view only */}
        {school && (
          <ProfileCard
            title="School Profile"
            description="School information from registration"
            icon={School}
            fields={schoolFields}
          />
        )}

        {/* School Address — any admin can edit */}
        {school && (
        <Card className="border shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">School Address</h3>
              <p className="text-sm text-muted-foreground">Street address of your school</p>
            </div>
          </div>
          <div className="space-y-3">
            <Textarea
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder="e.g. 12 Unity Road, Ikeja, Lagos"
              rows={3}
              maxLength={300}
              className="rounded-xl resize-none"
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">{addressInput.length}/300</p>
              <Button
                className="rounded-xl"
                onClick={handleSaveAddress}
                disabled={savingAddress || !addressDirty}
              >
                <Save className="h-4 w-4 mr-2" />{savingAddress ? "Saving..." : "Save address"}
              </Button>
            </div>
          </div>
        </Card>
        )}

        {/* School Logo — owner only */}
        {isOwner && (
        <Card className="border shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center">
              <Upload className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">School Logo</h3>
              <p className="text-sm text-muted-foreground">PNG or JPEG, max 1MB</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-4">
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
                  {pendingLogoFile ? "Change selection" : logoUrl ? "Change logo" : "Select logo"}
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
                  <Save className="h-3.5 w-3.5 mr-1.5" />{savingLogo ? "Saving..." : "Save logo"}
                </Button>
                <Button size="sm" variant="ghost" className="rounded-lg" onClick={handleCancelLogo}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </Card>
        )}

        {/* Principal Signature — owner only */}
        {isOwner && (
        <Card className="border shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center">
              <Upload className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h3 className="font-semibold">Principal's Signature</h3>
              <p className="text-sm text-muted-foreground">PNG or JPEG, max 1MB — used on report cards</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-4">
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
                  {pendingSignatureFile ? "Change selection" : signatureUrl ? "Change signature" : "Select signature"}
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
                  <Save className="h-3.5 w-3.5 mr-1.5" />{savingSignature ? "Saving..." : "Save signature"}
                </Button>
                <Button size="sm" variant="ghost" className="rounded-lg" onClick={handleCancelSignature}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </Card>
        )}

        {/* Appearance */}
        <Card className="border shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center">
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

        {/* Danger Zone — owner only */}
        {isOwner && (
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
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />Delete data
              </Button>
            </div>
            <div className="flex items-center justify-between p-4 rounded-xl border border-destructive/20 bg-destructive/5">
              <div>
                <p className="font-medium text-sm">Delete School Account</p>
                <p className="text-xs text-muted-foreground mt-0.5">Permanently delete the school account and all associated data. This cannot be undone.</p>
              </div>
              <Button variant="destructive" size="sm" className="rounded-xl shrink-0 ml-4" onClick={() => setDeleteDialog("account")}>
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />Delete account
              </Button>
            </div>
          </div>
        </Card>
        )}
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