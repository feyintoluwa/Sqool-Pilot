import { ChevronLeft, ChevronRight } from "@/lib/icons";
import { Button } from "@/components/ui/button";

// Cursor pagination: the server decides the window, the page only moves it.
export default function DirectoryPagination({ page, pageSize, shown, total, hasMore, onPrev, onNext, disabled }) {
  const start = total === 0 ? 0 : page * pageSize + 1;
  const end = page * pageSize + (shown || 0);

  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-3.5 py-2.5">
      <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
        {total === 0 ? "No results" : `${start}–${end} of ${total}`}
      </p>
      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7 gap-1 rounded-none px-2 text-[11px]"
          onClick={onPrev}
          disabled={disabled || page === 0}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 gap-1 rounded-none px-2 text-[11px]"
          onClick={onNext}
          disabled={disabled || !hasMore}
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}