import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Search, CheckCircle } from "@/lib/icons";
import { PLANS } from "@/lib/subscriptionConfig";
import { toast } from "sonner";

export default function ManualSubscriptionDialog({ open, onOpenChange }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedSchool, setSelectedSchool] = useState(null);
  const [plan, setPlan] = useState("basic");
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [durationMonths, setDurationMonths] = useState(1);
  const [notes, setNotes] = useState("");

  // Load all schools for selection
  const { data: schools } = useQuery({
    queryKey: ["all-schools"],
    queryFn: async () => {
      const res = await base44.entities.School.list("-created_date", 200);
      return res.items || res || [];
    },
    enabled: open,
  });

  const activateMutation = useMutation({
    mutationFn: (payload) => base44.functions.invoke("manageSubscription", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-subscriptions"] });
      toast.success("Subscription activated successfully");
      reset();
      onOpenChange(false);
    },
    onError: (err) => toast.error(err.message || "Could not activate subscription"),
  });

  const reset = () => {
    setSearch("");
    setSelectedSchool(null);
    setPlan("basic");
    setStartDate(new Date().toISOString().split("T")[0]);
    setDurationMonths(1);
    setNotes("");
  };

  const filteredSchools = (schools || []).filter((s) => {
    if (!search) return true;
    return (
      s.name?.toLowerCase().includes(search.toLowerCase()) ||
      s.username?.toLowerCase().includes(search.toLowerCase()) ||
      s.admin_email?.toLowerCase().includes(search.toLowerCase())
    );
  });

  const handleActivate = () => {
    if (!selectedSchool) {
      toast.error("Please select a school");
      return;
    }
    activateMutation.mutate({
      action: "activate",
      school_id: selectedSchool.id,
      plan,
      start_date: startDate,
      duration_months: parseInt(durationMonths, 10) || 1,
      notes,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Activate Subscription</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {/* School selection */}
          <div>
            <Label className="text-xs">School</Label>
            {!selectedSchool ? (
              <div className="relative mt-1.5">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search schools..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 rounded-lg"
                  autoFocus
                />
                <div className="mt-2 max-h-48 overflow-y-auto border border-border rounded-lg">
                  {filteredSchools.length === 0 ? (
                    <p className="text-center text-sm text-muted-foreground py-4">No schools found</p>
                  ) : (
                    filteredSchools.slice(0, 50).map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setSelectedSchool(s)}
                        className="w-full text-left px-3 py-2 hover:bg-muted/50 transition-colors border-b last:border-0"
                      >
                        <div className="font-medium text-sm">{s.name}</div>
                        <div className="text-xs text-muted-foreground">@{s.username} · {s.admin_email}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-1.5 flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
                <div>
                  <div className="font-medium text-sm">{selectedSchool.name}</div>
                  <div className="text-xs text-muted-foreground">@{selectedSchool.username}</div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedSchool(null)}>Change</Button>
              </div>
            )}
          </div>

          {/* Plan selection */}
          <div>
            <Label className="text-xs">Plan</Label>
            <div className="grid grid-cols-3 gap-2 mt-1.5">
              {Object.values(PLANS).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlan(p.id)}
                  className={`rounded-lg border p-2.5 text-left transition-all ${
                    plan === p.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/30"
                  }`}
                >
                  <div className="font-semibold text-sm">{p.name}</div>
                  <div className="text-[11px] text-muted-foreground">{p.currency}{p.price.monthly.toLocaleString()}/mo</div>
                </button>
              ))}
            </div>
          </div>

          {/* Start date and duration */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 h-9 rounded-lg"
              />
            </div>
            <div>
              <Label className="text-xs">Duration (months)</Label>
              <Input
                type="number"
                min="1"
                value={durationMonths}
                onChange={(e) => setDurationMonths(e.target.value)}
                className="mt-1.5 h-9 rounded-lg"
              />
            </div>
          </div>

          {/* Expiry preview */}
          {startDate && durationMonths && (
            <div className="rounded-lg bg-muted/30 p-2.5 text-xs text-muted-foreground">
              <span>Expires on: </span>
              <span className="font-medium text-foreground">
                {(() => {
                  const d = new Date(startDate);
                  d.setMonth(d.getMonth() + (parseInt(durationMonths, 10) || 1));
                  return d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
                })()}
              </span>
            </div>
          )}

          {/* Notes */}
          <div>
            <Label className="text-xs">Notes (optional)</Label>
            <Textarea
              placeholder="Add a note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 rounded-lg text-sm resize-none h-16"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              onClick={handleActivate}
              disabled={!selectedSchool || activateMutation.isPending}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              <CheckCircle className="h-4 w-4" />
              {activateMutation.isPending ? "Activating…" : "Activate Subscription"}
            </Button>
            <Button variant="ghost" className="rounded-lg" onClick={() => onOpenChange(false)}>Cancel</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}