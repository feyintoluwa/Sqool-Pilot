import { useState, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export default function DataTable({
  title, columns, data, isLoading, actions, onRowClick,
  emptyMessage = "No records found",
  emptyAction, onEmptyAction, onResetFilters,
  paginate = false, defaultPageSize = 25, pageSizeOptions = [10, 25, 50, 100],
}) {
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const sorted = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return data;
    const accessor = col.sortAccessor || ((row) => row[sortKey]);
    return [...data].sort((a, b) => {
      const av = accessor(a), bv = accessor(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return sortDir === "asc" ? av - bv : bv - av;
      return sortDir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
  }, [data, sortKey, sortDir, columns]);

  const usePagination = paginate && sorted.length > pageSize;
  const paged = usePagination ? sorted.slice(page * pageSize, page * pageSize + pageSize) : sorted;
  const totalPages = usePagination ? Math.ceil(sorted.length / pageSize) : 1;
  const rangeStart = sorted.length > 0 ? (usePagination ? page * pageSize + 1 : 1) : 0;
  const rangeEnd = usePagination ? Math.min((page + 1) * pageSize, sorted.length) : sorted.length;

  const toggleSort = (col) => {
    if (!col.sortable) return;
    if (sortKey === col.key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir("asc");
    }
    setPage(0);
  };

  return (
    <Card className="border shadow-sm overflow-hidden">
      {title && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-6 pb-4">
          <h3 className="text-base sm:text-lg font-semibold">{title}</h3>
          {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
        </div>
      )}
      <div className="w-full overflow-x-auto -webkit-overflow-scrolling-touch">
        <Table className="min-w-[500px]">
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              {columns.map((col) => (
                <TableHead
                  key={col.key}
                  className={cn(
                    "text-xs font-semibold uppercase tracking-wider text-muted-foreground",
                    (col.numeric || col.align === "right") && "text-right",
                    col.align === "center" && "text-center",
                    col.sortable && "cursor-pointer select-none hover:text-foreground",
                    col.className
                  )}
                  onClick={() => toggleSort(col)}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    {col.sortable && sortKey === col.key && (
                      sortDir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
                    )}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array(5).fill(0).map((_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  {columns.map((col, ci) => (
                    <TableCell key={col.key}>
                      {ci === 0 ? (
                        <div className="flex items-center gap-3">
                          <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                          <div className="space-y-1.5">
                            <Skeleton className="h-3.5 w-28" />
                            <Skeleton className="h-3 w-20" />
                          </div>
                        </div>
                      ) : (
                        <Skeleton className="h-3.5 w-16" />
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : sorted.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-12">
                  <div className="flex flex-col items-center gap-3">
                    <Inbox className="h-8 w-8 text-muted-foreground/40" />
                    <p className="text-sm text-muted-foreground">{emptyMessage}</p>
                    {(onResetFilters || onEmptyAction) && (
                      <div className="flex gap-2">
                        {onResetFilters && <Button variant="outline" size="sm" onClick={onResetFilters}>Reset filters</Button>}
                        {onEmptyAction && <Button size="sm" onClick={onEmptyAction}>{emptyAction || "Add record"}</Button>}
                      </div>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paged.map((row, i) => (
                <TableRow
                  key={row.id || i}
                  className={cn("transition-colors", onRowClick && "cursor-pointer hover:bg-muted/50")}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((col) => (
                    <TableCell
                      key={col.key}
                      className={cn(
                        "py-2.5",
                        (col.numeric || col.align === "right") && "text-right font-mono",
                        col.align === "center" && "text-center",
                        col.cellClassName
                      )}
                    >
                      {col.render ? col.render(row) : row[col.key]}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {!isLoading && sorted.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-border">
          <p className="text-xs text-muted-foreground font-mono">
            {rangeStart}–{rangeEnd} of {sorted.length}
          </p>
          {usePagination && (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Rows</span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}
                  className="h-7 rounded-md border border-border bg-background text-xs px-1.5"
                >
                  {pageSizeOptions.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="text-xs text-muted-foreground font-mono px-1">{page + 1} / {totalPages}</span>
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}