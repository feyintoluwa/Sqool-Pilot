import { Search, X } from "@/lib/icons";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active schools" },
  { value: "suspended", label: "Suspended schools" },
  { value: "trial", label: "On trial" },
  { value: "active_plan", label: "Paying" },
  { value: "pending_payment", label: "Pending payment" },
  { value: "expired", label: "Expired plan" },
];

const PLAN_OPTIONS = [
  { value: "all", label: "All plans" },
  { value: "basic", label: "Basic" },
  { value: "pro", label: "Pro" },
  { value: "max", label: "Max" },
];

const SORT_OPTIONS = [
  { value: "recent", label: "Newest first" },
  { value: "name", label: "Name A–Z" },
  { value: "expiry", label: "Expiring soonest" },
];

// Directory controls. Every change runs a new server query — nothing is
// filtered or sorted in the browser.
export default function SchoolFilters({ value, onChange, resultCount }) {
  const update = (patch) => onChange({ ...value, ...patch });
  const isFiltered = value.search || value.status !== "all" || value.plan !== "all";

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={value.search}
          onChange={(event) => update({ search: event.target.value })}
          placeholder="Search school name, username, email or phone"
          className="h-9 pl-9 text-[13px] rounded-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Select value={value.status} onValueChange={(status) => update({ status })}>
          <SelectTrigger className="h-9 rounded-none text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value} className="text-xs">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={value.plan} onValueChange={(plan) => update({ plan })}>
          <SelectTrigger className="h-9 rounded-none text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLAN_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value} className="text-xs">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={value.sort} onValueChange={(sort) => update({ sort })}>
          <SelectTrigger className="h-9 rounded-none text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value} className="text-xs">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center justify-between gap-2 lg:justify-end">
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {typeof resultCount === "number" ? `${resultCount} school${resultCount === 1 ? "" : "s"}` : "—"}
          </span>
          {isFiltered && (
            <button
              type="button"
              onClick={() => onChange({ search: "", status: "all", plan: "all", sort: value.sort })}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}