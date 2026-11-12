import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, RefreshCw } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import PlatformPage from "@/components/platform/PlatformPage";
import PlatformPanel from "@/components/platform/PlatformPanel";
import StatTile from "@/components/platform/StatTile";
import TrendChart from "@/components/platform/TrendChart";
import ActivityFeed from "@/components/platform/ActivityFeed";
import { usePlatformOverview } from "@/hooks/usePlatformOverview";
import { format } from "date-fns";

const PRIMARY = "hsl(230 87% 56%)";
const SUCCESS = "hsl(142 60% 38%)";
const WARNING = "hsl(38 88% 48%)";
const SLATE = "hsl(215 16% 52%)";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;
const count = (value) => Number(value || 0).toLocaleString("en-NG");

export default function PlatformOverview() {
  const { data, isLoading, isError, error, refetch, isFetching } = usePlatformOverview();

  const stats = data?.stats || {};
  const series = data?.series || {};

  const tiles = useMemo(
    () => [
      { label: "Schools", value: count(stats.schools_total), hint: `${count(stats.schools_active)} active` },
      { label: "Suspended", value: count(stats.schools_suspended), hint: "Access blocked", tone: "danger" },
      { label: "Users", value: count(stats.users_total), hint: `${count(stats.admins_total)} administrators` },
      {
        label: "MRR",
        value: stats.mrr_available === false ? null : naira(stats.mrr_naira),
        hint: stats.mrr_available === false ? "Not derivable" : "Active plans, monthly equivalent",
        unavailable: stats.mrr_available === false,
      },
      { label: "Students", value: count(stats.students_total), hint: "Across all schools" },
      { label: "Teachers", value: count(stats.teachers_total), hint: "Across all schools" },
      { label: "Parents", value: count(stats.parents_total), hint: "Linked parent accounts" },
      { label: "On trial", value: count(stats.schools_trial), hint: `${count(stats.subscriptions_active)} paying` },
      {
        label: "Expiring ≤30d",
        value: count(stats.expiring_30d),
        hint: "Subscriptions to renew",
        tone: stats.expiring_30d > 0 ? "warning" : "default",
      },
      {
        label: "Pending activation",
        value: count(stats.pending_activations),
        hint: "Awaiting payment approval",
        tone: stats.pending_activations > 0 ? "warning" : "default",
      },
    ],
    [stats]
  );

  if (isError) {
    return (
      <PlatformPage label="Platform" title="Overview">
        <div className="border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm font-medium text-destructive">Platform metrics could not be loaded.</p>
          <p className="mt-1 text-[12px] text-muted-foreground">{error?.message || "Try again in a moment."}</p>
          <Button size="sm" variant="outline" className="mt-3 gap-1.5" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      </PlatformPage>
    );
  }

  return (
    <PlatformPage
      label="Platform"
      title="Overview"
      description="Every school, account and subscription on Sqool Pilot, calculated from live records."
      actions={
        <Button size="sm" variant="outline" className="gap-1.5 h-8 text-xs" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      }
    >
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
          {Array.from({ length: 10 }).map((_, index) => (
            <div key={index} className="h-[92px] animate-pulse border border-border bg-muted/40" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
            {tiles.map((tile) => (
              <StatTile key={tile.label} {...tile} />
            ))}
          </div>

          {data?.generated_at && (
            <p className="text-[11px] text-muted-foreground -mt-1">
              Generated {format(new Date(data.generated_at), "d MMM yyyy, HH:mm")} · counts read live from the database
            </p>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <PlatformPanel title="School registrations" meta="New schools per month" bodyClassName="px-2 pt-4 pb-2">
              <TrendChart data={series.schools || []} series={[{ key: "count", label: "Schools", color: PRIMARY }]} />
            </PlatformPanel>
            <PlatformPanel title="User growth" meta="New accounts per month" bodyClassName="px-2 pt-4 pb-2">
              <TrendChart data={series.users || []} series={[{ key: "count", label: "Users", color: SUCCESS }]} />
            </PlatformPanel>
            <PlatformPanel title="Subscription records" meta="Subscription records created per month" bodyClassName="px-2 pt-4 pb-2">
              <TrendChart
                data={series.subscriptions || []}
                type="bar"
                series={[{ key: "count", label: "Subscriptions", color: PRIMARY }]}
              />
            </PlatformPanel>
            <PlatformPanel title="Revenue" meta="Confirmed subscription payments per month" bodyClassName="px-2 pt-4 pb-2">
              <TrendChart
                data={series.revenue || []}
                type="bar"
                currency
                series={[{ key: "amount", label: "Revenue", color: WARNING }]}
              />
            </PlatformPanel>
            <PlatformPanel
              title="Daily activity"
              meta="Registrations, payments and platform actions (14 days)"
              className="lg:col-span-2"
              bodyClassName="px-2 pt-4 pb-2"
            >
              <TrendChart
                data={series.activity || []}
                type="bar"
                series={[
                  { key: "registrations", label: "Registrations", color: PRIMARY },
                  { key: "payments", label: "Payments", color: SUCCESS },
                  { key: "platform_actions", label: "Admin actions", color: SLATE },
                ]}
                height={196}
              />
            </PlatformPanel>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <PlatformPanel
              title="Recent activity"
              className="lg:col-span-2"
              action={
                <Link to="/platform/audit" className="text-[11px] font-medium text-primary hover:underline">
                  Full audit trail
                </Link>
              }
            >
              <ActivityFeed items={data?.activity} />
            </PlatformPanel>

            <PlatformPanel title="Not tracked yet" meta="Shown as unavailable rather than estimated">
              {data?.unavailable?.length ? (
                <ul className="space-y-2.5">
                  {data.unavailable.map((item) => (
                    <li key={item.key} className="flex items-start gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-500" />
                      <div>
                        <p className="text-[12px] font-medium text-ink leading-snug">{item.label}</p>
                        <p className="text-[11px] text-muted-foreground leading-snug">{item.reason}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-muted-foreground">All overview metrics are available.</p>
              )}
            </PlatformPanel>
          </div>
        </>
      )}
    </PlatformPage>
  );
}