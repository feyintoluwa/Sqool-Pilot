import { useState, useMemo } from "react";
import { Check, Search, X } from "@/lib/icons";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export default function MultiClassPicker({ classes = [], selected = [], onChange, placeholder = "Select classes" }) {
  const [search, setSearch] = useState("");

  const toggle = (id) => {
    if (selected.includes(id)) {
      onChange(selected.filter((s) => s !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  const selectedNames = selected
    .map((id) => classes.find((c) => c.id === id))
    .filter(Boolean);

  const filtered = useMemo(() => {
    if (!search.trim()) return classes;
    const q = search.toLowerCase();
    return classes.filter((c) => c.name?.toLowerCase().includes(q));
  }, [classes, search]);

  return (
    <div className="space-y-2">
      {/* Search input */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search classes..."
          className="pl-9 h-10 rounded-lg"
        />
      </div>

      {/* Scrollable class list — inline, not portaled, so it scrolls naturally within the dialog */}
      <div className="max-h-[200px] overflow-y-auto overscroll-contain rounded-lg border border-border">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No class found.</p>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((c) => {
              const isSelected = selected.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggle(c.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm transition-colors",
                    isSelected ? "bg-primary/5" : "hover:bg-muted/50"
                  )}
                >
                  <div className={cn(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                    isSelected ? "bg-primary border-primary" : "border-input"
                  )}>
                    {isSelected && <Check className="h-3 w-3 text-primary-foreground" />}
                  </div>
                  <span className="flex-1 truncate">{c.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected badges */}
      {selectedNames.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedNames.map((c) => (
            <Badge key={c.id} variant="secondary" className="rounded-lg gap-1 pr-1">
              {c.name}
              <button
                type="button"
                onClick={() => toggle(c.id)}
                className="ml-0.5 rounded-full hover:bg-muted-foreground/20 p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}