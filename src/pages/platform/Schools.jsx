import { useEffect, useRef, useState } from "react";
import { RefreshCw, School as SchoolIcon } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import PlatformPage from "@/components/platform/PlatformPage";
import SchoolFilters from "@/components/platform/SchoolFilters";
import SchoolDirectory from "@/components/platform/SchoolDirectory";
import DirectoryPagination from "@/components/platform/DirectoryPagination";
import ContactsSyncDialog from "@/components/platform/ContactsSyncDialog";
import { usePlatformSchools } from "@/hooks/usePlatformSchools";

const PAGE_SIZE = 20;

const DEFAULT_FILTERS = { search: "", status: "all", plan: "all", sort: "recent" };

export default function PlatformSchools() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [contactsOpen, setContactsOpen] = useState(false);
  const cursors = useRef([null]);

  // Typing should not fire a query per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search.trim()), 320);
    return () => clearTimeout(timer);
  }, [filters.search]);

  // A new filter set always starts at the first page.
  useEffect(() => {
    cursors.current = [null];
    setPage(0);
  }, [debouncedSearch, filters.status, filters.plan, filters.sort]);

  const { data, isLoading, isError, error, refetch, isFetching } = usePlatformSchools({
    search: debouncedSearch,
    status: filters.status,
    plan: filters.plan,
    sort: filters.sort,
    limit: PAGE_SIZE,
    cursor: cursors.current[page] || null,
  });

  const handleNext = () => {
    if (!data?.next_cursor) return;
    cursors.current = cursors.current.slice(0, page + 1);
    cursors.current.push(data.next_cursor);
    setPage((prev) => prev + 1);
  };

  const handlePrev = () => setPage((prev) => Math.max(0, prev - 1));

  return (
    <PlatformPage
      label="Management"
      title="Schools"
      description="Every school registered on Sqool Pilot, with its subscription and account standing."
      actions={
        <>
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            onClick={() => setContactsOpen(true)}
          >
            <Icon name="contacts" className="h-3.5 w-3.5" /> Google Contacts
          </Button>
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </>
      }
    >
      <div className="border border-border bg-card">
        <div className="border-b border-border p-3.5">
          <SchoolFilters value={filters} onChange={setFilters} resultCount={data?.total} />
        </div>

        {isError ? (
          <div className="px-4 py-12 text-center">
            <p className="text-[13px] font-medium text-destructive">The school directory could not be loaded.</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{error?.message}</p>
            <Button size="sm" variant="outline" className="mt-3 gap-1.5 rounded-none" onClick={() => refetch()}>
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        ) : (
          <>
            <SchoolDirectory schools={data?.items} isLoading={isLoading} />
            {!isLoading && data?.items?.length > 0 && (
              <DirectoryPagination
                page={page}
                pageSize={PAGE_SIZE}
                shown={data.items.length}
                total={data.total || 0}
                hasMore={!!data.has_more}
                onPrev={handlePrev}
                onNext={handleNext}
                disabled={isFetching}
              />
            )}
          </>
        )}
      </div>

      {data?.capped && (
        <p className="text-[11px] text-amber-600">
          Showing the first 500 matches for this sort. Narrow the filters to reach the rest.
        </p>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <SchoolIcon className="h-3 w-3" />
        Opening a school shows a read-only troubleshooting view; every inspection is recorded in the audit trail.
      </p>

      <ContactsSyncDialog open={contactsOpen} onOpenChange={setContactsOpen} />
    </PlatformPage>
  );
}