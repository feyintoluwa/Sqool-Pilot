import { useState } from "react";
import { useParams } from "react-router-dom";
import BackLink from "@/components/shared/BackLink";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Ban, CheckCircle, RefreshCw, ShieldCheck } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import PlatformPanel from "@/components/platform/PlatformPanel";
import StatusPill from "@/components/platform/StatusPill";
import SchoolStatusDialog from "@/components/platform/SchoolStatusDialog";
import SubscriptionActionDialog from "@/components/platform/SubscriptionActionDialog";
import { usePlatformSchool, usePlatformSchoolAction } from "@/hooks/usePlatformSchool";

const dash = "—";
const rowClass = "flex items-baseline justify-between gap-3 py-1.5 border-b border-border last:border-0";

function Field({ label, value, mono = false }) {
  return (
    <div className={rowClass}>
      <span className="label-mono text-muted-foreground">{label}</span>
      <span className={`text-right text-[12.5px] text-ink ${mono ? "font-mono text-[11.5px]" : ""}`}>{value || dash}</span>
    </div>
  );
}

const ACTION_LABELS = {
  SCHOOL_SUSPENDED: "School suspended",
  SCHOOL_ACTIVATED: "School reactivated",
  SCHOOL_INSPECTED: "Troubleshooting view opened",
  SUBSCRIPTION_PLAN_CHANGED: "Plan changed",
  SUBSCRIPTION_EXTENDED: "Subscription extended",
  SUBSCRIPTION_GRANTED: "Free access granted",
};

/** Read-only troubleshooting view of one school. */
export default function PlatformSchoolDetail() {
  const { id } = useParams();
  const { data, isLoading, isError, error, refetch } = usePlatformSchool(id, { logView: true });
  const { mutateAsync, isPending } = usePlatformSchoolAction();
  const [dialog, setDialog] = useState(null);

  const school = data?.school;
  const subscription = data?.subscription;
  const isSuspended = school?.platform_status === "suspended";

  const runAction = async (payload) => {
    try {
      await mutateAsync({ school_id: id, ...payload });
      toast.success("School updated and the change was recorded.");
      setDialog(null);
      refetch();
    } catch (actionError) {
      toast.error(actionError?.message || "That action could not be completed.");
    }
  };

  if (isError) {
    return (
      <div className="space-y-3">
        <BackLink to="/platform/schools" className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
          <ArrowLeft className="h-3 w-3" /> Back
        </BackLink>
        <div className="border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm font-medium text-destructive">This school could not be loaded.</p>
          <p className="mt-1 text-[12px] text-muted-foreground">{error?.message}</p>
          <Button size="sm" variant="outline" className="mt-3 gap-1.5 rounded-none" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading || !school) {
    return (
      <div className="space-y-3">
        <div className="h-5 w-24 animate-pulse bg-muted" />
        <div className="h-24 animate-pulse border border-border bg-muted/40" />
        <div className="grid gap-3 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-44 animate-pulse border border-border bg-muted/40" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <BackLink to="/platform/schools" className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
        <ArrowLeft className="h-3 w-3" /> Back
      </BackLink>

      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-border">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight text-ink sm:text-xl">{school.name}</h1>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            {school.username} · {school.id}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusPill status={school.platform_status || "active"} kind="school" />
            {subscription?.subscription_status && <StatusPill status={subscription.subscription_status} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 rounded-none text-[11px]"
            onClick={() => setDialog("subscription")}
          >
            Manage subscription
          </Button>
          <Button
            size="sm"
            className={`h-8 gap-1.5 rounded-none text-[11px] ${
              isSuspended ? "" : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            }`}
            onClick={() => setDialog(isSuspended ? "activate" : "suspend")}
          >
            {isSuspended ? <CheckCircle className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
            {isSuspended ? "Reactivate" : "Suspend"}
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2 border border-border bg-muted/40 px-3 py-2">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Troubleshooting view — read only. Opening this page is recorded in the platform audit trail. Changes to the
          school are made only through the audited actions above.
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <PlatformPanel title="Account" bodyClassName="px-3.5 py-1.5">
          <Field label="Owner" value={school.owner_name} />
          <Field label="Email" value={school.admin_email} mono />
          <Field label="Phone" value={school.admin_phone} mono />
          <Field label="Type" value={school.school_type ? school.school_type.replace(/_/g, " ") : dash} />
          <Field label="Location" value={[school.city, school.state].filter(Boolean).join(", ")} />
          <Field
            label="Registered"
            value={school.created_date ? format(new Date(school.created_date), "d MMM yyyy") : dash}
            mono
          />
        </PlatformPanel>

        <PlatformPanel title="Subscription" bodyClassName="px-3.5 py-1.5">
          <Field label="Plan" value={subscription?.current_plan} />
          <Field label="Status" value={subscription?.subscription_status} />
          <Field
            label="Expires"
            value={subscription?.expiry_date ? format(new Date(subscription.expiry_date), "d MMM yyyy") : dash}
            mono
          />
          <Field label="Billing" value={subscription?.billing_mode} />
          <Field label="Method" value={subscription?.payment_method?.replace("_", " ")} />
          <Field label="Approved by" value={subscription?.approved_by} mono />
        </PlatformPanel>

        <PlatformPanel title="Usage" bodyClassName="px-3.5 py-1.5">
          <Field label="Students" value={data?.stats?.students ?? 0} mono />
          <Field label="Teachers" value={data?.stats?.teachers ?? 0} mono />
          <Field label="Administrators" value={data?.stats?.admins ?? 0} mono />
          <Field label="Classes" value={data?.stats?.classes ?? 0} mono />
          <Field label="Attendance · 7d" value={data?.engagement?.attendance_7d ?? 0} mono />
          <Field label="Teacher clock-ins · 7d" value={data?.engagement?.teacher_attendance_7d ?? 0} mono />
        </PlatformPanel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <PlatformPanel title="Administrators" meta={`${data?.admins?.length || 0} on record`}>
          {data?.admins?.length ? (
            <ul className="divide-y divide-border -my-1">
              {data.admins.map((admin) => (
                <li key={admin.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] text-ink">{admin.full_name}</p>
                    <p className="truncate font-mono text-[10.5px] text-muted-foreground">{admin.email}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] capitalize text-muted-foreground">{admin.role_label}</p>
                    {admin.status && admin.status !== "active" && (
                      <p className="text-[10px] font-semibold uppercase text-destructive">{admin.status}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-[11px] text-muted-foreground">No administrator records found.</p>
          )}
        </PlatformPanel>

        <PlatformPanel title="Recent platform actions">
          {data?.audit?.length ? (
            <ul className="divide-y divide-border -my-1">
              {data.audit.map((entry) => (
                <li key={entry.id} className="py-2">
                  <p className="text-[12.5px] text-ink">{ACTION_LABELS[entry.action] || entry.action}</p>
                  <p className="truncate text-[10.5px] text-muted-foreground">
                    {entry.actor_name || entry.actor_email || "Platform admin"} ·{" "}
                    {format(new Date(entry.created_date), "d MMM yyyy, HH:mm")}
                    {entry.details ? ` · ${entry.details}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-[11px] text-muted-foreground">No platform actions recorded for this school.</p>
          )}
        </PlatformPanel>
      </div>

      <SchoolStatusDialog
        open={dialog === "suspend" || dialog === "activate"}
        onOpenChange={(value) => !value && setDialog(null)}
        school={school}
        mode={dialog === "activate" ? "activate" : "suspend"}
        isPending={isPending}
        onSubmit={runAction}
      />

      <SubscriptionActionDialog
        open={dialog === "subscription"}
        onOpenChange={(value) => !value && setDialog(null)}
        school={{ ...school, subscription }}
        isPending={isPending}
        onSubmit={runAction}
      />
    </div>
  );
}