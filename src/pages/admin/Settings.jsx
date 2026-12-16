import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAuth } from "@/lib/AuthContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  School,
  AlertTriangle,
  Trash2,
  Sun,
  Moon,
  User,
  FileText,
  ChevronRight,
} from "@/lib/icons";
import PageHeader from "@/components/shared/PageHeader";
import OnboardingChecklistSettingsCard from "@/components/hr/OnboardingChecklistSettingsCard";
import ProfileCard, { SCHOOL_TYPE_LABELS } from "@/components/settings/ProfileCard";
import DeleteSchoolDialog from "@/components/settings/DeleteSchoolDialog";
import AccountSessionCard from "@/components/settings/AccountSessionCard";
import { useTheme } from "@/lib/ThemeContext";
import { cn } from "@/lib/utils";
import { upperName } from "@/lib/nameCase";

export default function AdminSettings() {
  const { school, loading } = useSchoolContext();
  const { user: authUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const [me, setMe] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setMe).catch(() => {});
  }, []);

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
        {
          label: "School Type",
          value: SCHOOL_TYPE_LABELS[school.school_type] || school.school_type || "",
        },
        { label: "State", value: school.state },
        { label: "LGA", value: school.city },
        ...(school.address ? [{ label: "Address", value: school.address }] : []),
        ...(school.admin_email ? [{ label: "Admin Email", value: school.admin_email }] : []),
        ...(school.admin_phone ? [{ label: "Admin Phone", value: school.admin_phone }] : []),
      ]
    : [];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Settings" description="View your profiles and manage school settings" />
      <div className="space-y-5 max-w-lg">
        {/* Direct link to School Report Card Settings */}
        <Link
          to="/admin/report-card-settings"
          className="block border border-[#C3C6D7] dark:border-[#434654] bg-card hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] p-5 transition-colors duration-100 rounded-none"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 bg-[#DBE1FF] text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold text-foreground">School Report Card Settings</h3>
                <p className="text-sm text-muted-foreground">
                  Manage school logo, principal&#39;s signature, address, telephone, email &amp; grading key
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#0A52D4] shrink-0" />
          </div>
        </Link>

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

        {/* Default Staff Onboarding Checklist */}
        {school && <OnboardingChecklistSettingsCard school={school} />}

        {/* Appearance */}
        <Card className="border shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-none bg-muted flex items-center justify-center">
              {theme === "dark" ? (
                <Moon className="h-5 w-5 text-indigo-500" />
              ) : (
                <Sun className="h-5 w-5 text-indigo-600" />
              )}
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
                  "flex flex-col items-center gap-2 p-4 rounded-none border-2 transition-all",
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

        {/* Account & Session (Logout & Delete My Account) */}
        <AccountSessionCard />

        {/* Danger Zone — owner only */}
        {isOwner && (
          <Card className="border border-destructive/40 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-none bg-destructive/10 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <h3 className="font-semibold text-destructive">Danger Zone</h3>
                <p className="text-sm text-muted-foreground">
                  Irreversible actions — proceed with caution
                </p>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 rounded-none border border-destructive/20 bg-destructive/5">
                <div>
                  <p className="font-medium text-sm">Delete School Data</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Permanently delete all students, teachers, grades, attendance and fees. School
                    account remains.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-none border-destructive text-destructive hover:bg-destructive hover:text-white shrink-0 ml-4"
                  onClick={() => setDeleteDialog("data")}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  Delete data
                </Button>
              </div>
              <div className="flex items-center justify-between p-4 rounded-none border border-destructive/20 bg-destructive/5">
                <div>
                  <p className="font-medium text-sm">Delete School Account</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Permanently delete the school account and all associated data. This cannot be
                    undone.
                  </p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  className="rounded-none shrink-0 ml-4"
                  onClick={() => setDeleteDialog("account")}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  Delete account
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>

      <DeleteSchoolDialog
        open={!!deleteDialog}
        onOpenChange={(open) => {
          if (!open) setDeleteDialog(null);
        }}
        school={school}
        deleteType={deleteDialog}
      />
    </div>
  );
}
