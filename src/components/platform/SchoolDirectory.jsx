import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ChevronRight } from "@/lib/icons";
import StatusPill from "./StatusPill";

const dash = "—";

const PLAN_LABEL = { basic: "Basic", pro: "Pro", max: "Max" };

const expiryLabel = (date) => (date ? format(new Date(date), "d MMM yyyy") : dash);
const changeLabel = (date) => (date ? format(new Date(date), "d MMM yy") : dash);

function StatusCell({ school }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <StatusPill status={school.platform_status || "active"} kind="school" />
      {school.subscription?.status && <StatusPill status={school.subscription.status} />}
    </div>
  );
}

// Desktop table + mobile card list for the school directory.
export default function SchoolDirectory({ schools, isLoading }) {
  if (isLoading) {
    return (
      <div className="divide-y divide-border">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-14 animate-pulse bg-muted/40" />
        ))}
      </div>
    );
  }

  if (!schools?.length) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-[13px] font-medium text-ink">No schools match these filters</p>
        <p className="mt-1 text-[11px] text-muted-foreground">Try a different search term or reset the filters.</p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile: one card per school */}
      <ul className="divide-y divide-border lg:hidden">
        {schools.map((school) => (
          <li key={school.id}>
            <Link to={`/platform/schools/${school.id}`} className="block px-3.5 py-3 hover:bg-muted/40 transition-colors">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink">{school.name}</p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">{school.username}</p>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <StatusCell school={school} />
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10.5px] text-muted-foreground">
                <div className="truncate">
                  PLAN <span className="text-ink">{PLAN_LABEL[school.subscription?.plan] || dash}</span>
                </div>
                <div className="truncate">
                  EXPIRES <span className="text-ink">{expiryLabel(school.subscription?.expiry_date)}</span>
                </div>
                <div className="col-span-2 truncate">{school.admin_email || school.admin_phone || dash}</div>
              </dl>
            </Link>
          </li>
        ))}
      </ul>

      {/* Desktop: dense table */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[900px] text-left text-[12.5px]">
          <thead className="border-b border-border bg-muted/50">
            <tr className="label-mono text-muted-foreground">
              <th className="px-3 py-2 font-medium">School</th>
              <th className="px-3 py-2 font-medium">Owner / contact</th>
              <th className="px-3 py-2 font-medium">Plan</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Expires</th>
              <th className="px-3 py-2 font-medium">Registered</th>
              <th className="px-3 py-2 font-medium">Last change</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {schools.map((school) => (
              <tr key={school.id} className="hover:bg-muted/30 transition-colors">
                <td className="px-3 py-2.5">
                  <p className="font-medium text-ink">{school.name}</p>
                  <p className="font-mono text-[10.5px] text-muted-foreground">{school.username}</p>
                </td>
                <td className="px-3 py-2.5">
                  <p className="truncate text-ink">{school.owner_name || school.admin_email || dash}</p>
                  <p className="truncate font-mono text-[10.5px] text-muted-foreground">
                    {school.admin_email || school.admin_phone || dash}
                  </p>
                </td>
                <td className="px-3 py-2.5">
                  <span className="capitalize text-ink">{PLAN_LABEL[school.subscription?.plan] || dash}</span>
                  {school.subscription?.billing_mode && (
                    <span className="ml-1 text-[10.5px] text-muted-foreground">/ {school.subscription.billing_mode}</span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <StatusCell school={school} />
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-ink">
                  {expiryLabel(school.subscription?.expiry_date)}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                  {changeLabel(school.created_date)}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                  {changeLabel(school.last_activity)}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Link
                    to={`/platform/schools/${school.id}`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                  >
                    Open <ChevronRight className="h-3 w-3" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}