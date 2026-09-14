import { useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export default function MultiTeacherPicker({ teachers = [], selected = [], onChange, placeholder = "Select teachers" }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const toggle = (id) => {
    if (selected.includes(id)) {
      onChange(selected.filter((s) => s !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  const selectedNames = selected
    .map((id) => teachers.find((t) => t.id === id))
    .filter(Boolean);

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full h-10 rounded-xl justify-between font-normal"
          >
            <span className={cn("truncate", selected.length === 0 && "text-muted-foreground")}>
              {selected.length === 0
                ? placeholder
                : selected.length === 1
                ? selectedNames[0]?.full_name
                : `${selected.length} teachers selected`}
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[260px] max-w-[90vw] p-0" align="start" sideOffset={4}>
          <Command shouldFilter={true}>
            <CommandInput placeholder="Search teachers..." value={search} onValueChange={setSearch} />
            <CommandList className="max-h-[240px]">
              <CommandEmpty>No teacher found.</CommandEmpty>
              <CommandGroup>
                {teachers.map((t) => {
                  const isSelected = selected.includes(t.id);
                  return (
                    <CommandItem
                      key={t.id}
                      value={t.full_name}
                      onSelect={() => toggle(t.id)}
                      className="gap-2"
                    >
                      <div className={cn("flex h-4 w-4 items-center justify-center rounded border", isSelected ? "bg-primary border-primary" : "border-input")}>
                        {isSelected && <Check className="h-3 w-3 text-primary-foreground" />}
                      </div>
                      <span className="flex-1">{t.full_name}</span>
                      {t.subject && <span className="text-xs text-muted-foreground">{t.subject}</span>}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selectedNames.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedNames.map((t) => (
            <Badge key={t.id} variant="secondary" className="rounded-lg gap-1 pr-1">
              {t.full_name}
              <button
                type="button"
                onClick={() => toggle(t.id)}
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