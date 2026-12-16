import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useParentContext } from "@/hooks/useParentContext";
import { User, School, Sun, Moon } from "@/lib/icons";
import PageHeader from "@/components/shared/PageHeader";
import ProfileCard, { SCHOOL_TYPE_LABELS } from "@/components/settings/ProfileCard";
import PushNotificationCard from "@/components/shared/PushNotificationCard";
import AccountSessionCard from "@/components/settings/AccountSessionCard";
import { Card } from "@/components/ui/card";
import { useTheme } from "@/lib/ThemeContext";
import { cn } from "@/lib/utils";
import { upperName } from "@/lib/nameCase";

export default function ParentSettings() {
  const { user: authUser } = useAuth();
  const { user: parentUser, schoolId } = useParentContext();
  const { theme, setTheme } = useTheme();
  const [school, setSchool] = useState(null);

  useEffect(() => {
    if (schoolId) {
      base44.entities.School.filter({ id: schoolId }).then((r) => {
        setSchool(r?.[0] || r?.items?.[0] || null);
      }).catch(() => {});
    }
  }, [schoolId]);

  const me = parentUser || authUser;
  const fullName =
    me?.full_name ||
    `${me?.first_name || ""} ${me?.last_name || ""}`.trim() ||
    "";

  const personalFields = [
    { label: "Full Name", value: upperName(fullName) },
    { label: "Email", value: me?.email || "" },
  ];

  const schoolFields = school
    ? [
        { label: "School Name", value: school.name },
        { label: "Username", value: school.username },
        { label: "School Type", value: SCHOOL_TYPE_LABELS[school.school_type] || school.school_type || "" },
        { label: "State", value: school.state },
        { label: "City", value: school.city },
      ]
    : [];

  return (
    <div>
      <PageHeader title="Settings" description="View your profile information" />
      <div className="space-y-5 max-w-lg">
        <ProfileCard
          title="My Profile"
          description="Your account details from registration"
          icon={User}
          fields={personalFields}
        />

        <PushNotificationCard schoolId={schoolId} />

        {school && (
          <ProfileCard
            title="School Profile"
            description="School information from registration"
            icon={School}
            fields={schoolFields}
          />
        )}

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

        <AccountSessionCard />
      </div>
    </div>
  );
}