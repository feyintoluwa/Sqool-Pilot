import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { Lock, RefreshCw, Search } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PlatformPage from "@/components/platform/PlatformPage";
import DirectoryPagination from "@/components/platform/DirectoryPagination";
import { usePlatformAudit } from "@/hooks/usePlatformAudit";

const CATEGORIES = [
  { value: "all", label: "All actions" },
  { value: "school", label: "School status" },
  { value: "subscription", label: "Subscriptions" },
  { value: "inspection", label: "Troubleshooting" },
];

const PAGE_SIZE = 25;

// The platform audit trail: append-only records written by the server.
export default function PlatformAuditLog() {
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [cursors, setCursors] = useState([null]);

  // Typing waits for a pause; either filter change starts a fresh page.
  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedSearch(search.trim());
      setCursors([null]);
      setPage(0);
    }, 320);
    return () => clearTimeout(timer);
  }, [search]);

  const changeCategory = (value) => {
    setCategory(value);
    setCursors([null]);
    setPage(0);
  };

  const { data, isLoading, isError, error, refetch, isFetching } = usePlatformAudit({
    category,
    search: appliedSearch,
    limit: PAGE_SIZE,
    cursor: cursors[page] || null,
  });

  const handleNext = () => {
    if (!data?.next_cursor) return;
    setCursors((prev) => [...prev.slice(0, page + 1), data.next_cursor]);
    setPage((prev) => prev + 1);
  };

  return (
    <PlatformPage
      label="System"
      title="Activity & audit logs"
      description="Every platform action, written by the server with the administrator, target and timestamp."
      actions={
        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      }
    >
      <div className="border border-border bg-card">
        <div className="flex flex-col gap-2 border-b border-border p-3.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search administrator, school or action"
              className="h-9 rounded-none pl-9 text-[13px]"
            />
          </div>
          <Select value={category} onValueChange={changeCategory}>
            <SelectTrigger className="h-9 rounded-none text-xs sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((option) => (
                <SelectItem key={option.value} value={option.value} className="text-xs">
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isError ? (
          <div className="px-4 py-12 text-center">
            <p className="text-[13px] font-medium text-destructive">The audit trail could not be loaded.</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{error?.message}</p>
          </div>
        ) : isLoading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse bg-muted/40" />
            ))}
          </div>
        ) : !data?.items?.length ? (
          <div className="px-4 py-12 text-center">
            <p className="text-[13px] font-medium text-ink">No platform actions recorded yet</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Suspending a school, changing a plan or opening a troubleshooting view will appear here.
            </p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border lg:hidden">
              {data.items.map((entry) => (
                <li key={entry.id} className="px-3.5 py-2.5">
                  <p className="text-[12.5px] font-medium text-ink">{entry.action_label || entry.action}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {entry.actor_name || entry.actor_email || "Platform admin"}
                  </p>
                  <p className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
                    {format(new Date(entry.created_date), "d MMM yyyy, HH:mm")}
                    {entry.school_name ? ` · ${entry.school_name}` : ""}
                  </p>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[820px] text-left text-[12.5px]">
                <thead className="border-b border-border bg-muted/50">
                  <tr className="label-mono text-muted-foreground">
                    <th className="px-3 py-2 font-medium">When</th>
                    <th className="px-3 py-2 font-medium">Administrator</th>
                    <th className="px-3 py-2 font-medium">Action</th>
                    <th className="px-3 py-2 font-medium">School</th>
                    <th className="px-3 py-2 font-medium">Detail</th>
                    <th className="px-3 py-2 font-medium">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.items.map((entry) => (
                    <tr key={entry.id} className="hover:bg-muted/30">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                        {format(new Date(entry.created_date), "d MMM yy, HH:mm")}
                      </td>
                      <td className="px-3 py-2">
                        <p className="text-ink">{entry.actor_name || "Platform admin"}</p>
                        <p className="font-mono text-[10.5px] text-muted-foreground">{entry.actor_email || "—"}</p>
                      </td>
                      <td className="px-3 py-2 text-ink">{entry.action_label || entry.action}</td>
                      <td className="px-3 py-2">
                        {entry.school_id ? (
                          <Link to={`/platform/schools/${entry.school_id}`} className="text-primary hover:underline">
                            {entry.school_name || entry.target_name || "View school"}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="max-w-[260px] truncate px-3 py-2 text-muted-foreground">{entry.details || "—"}</td>
                      <td className="px-3 py-2 font-mono text-[10.5px] text-muted-foreground">{entry.ip_address || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <DirectoryPagination
              page={page}
              pageSize={PAGE_SIZE}
              shown={data.items.length}
              total={data.total || 0}
              hasMore={!!data.has_more}
              onPrev={() => setPage((prev) => Math.max(0, prev - 1))}
              onNext={handleNext}
              disabled={isFetching}
            />
          </>
        )}
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Lock className="h-3 w-3" />
        Audit records are written by the server only and cannot be edited or deleted from any dashboard.
      </p>
    </PlatformPage>
  );
}