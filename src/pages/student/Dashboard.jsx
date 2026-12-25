import { useAuthorizationContext } from "@/lib/authorization/AuthorizationContext";
import { SCHOOL_ROLE_LABELS } from "@/lib/authorization/model";
import { Card } from "@/components/ui/card";
import PageHeader from "@/components/shared/PageHeader";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

export default function StudentDashboard() {
  const context = useAuthorizationContext();

  const rows = [
    { label: "Account", value: context?.display_name || context?.email || "Student" },
    { label: "Email", value: context?.email || "—" },
    { label: "School", value: context?.school_name || "—" },
    { label: "Role", value: SCHOOL_ROLE_LABELS[context?.role] || "Student" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="My account" description="Your student account with this school." />
      <Card className="p-5">
        <dl className="divide-y divide-border">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-sm text-muted-foreground">{row.label}</dt>
              <dd className="text-sm font-medium text-right break-all">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className="text-sm text-muted-foreground">
        Your results, fees and attendance are published by your school. Contact the school office if
        anything here is wrong.
      </p>
      <Button variant="outline" className="rounded-xl" onClick={() => base44.auth.logout("/signin")}>
        Sign out
      </Button>
    </div>
  );
}