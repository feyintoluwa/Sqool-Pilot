import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Award, BookOpen, DollarSign, FileText, Plus, Trash2 } from "@/lib/icons";
import { format, isAfter, isBefore, isWithinInterval, parseISO } from "date-fns";

function getTermStatus(term) {
  if (!term.start_date || !term.end_date) return "draft";
  const today = new Date();
  const start = parseISO(term.start_date);
  const end = parseISO(term.end_date);
  if (isBefore(today, start)) return "upcoming";
  if (isAfter(today, end)) return "ended";
  return "ongoing";
}

const statusStyles = {
  draft:    { label: "Draft",    cls: "bg-muted text-muted-foreground" },
  upcoming: { label: "Upcoming", cls: "bg-primary-tint text-primary border-primary-tint-strong" },
  ongoing:  { label: "Ongoing",  cls: "bg-emerald-50 text-emerald-600 border-emerald-200" },
  ended:    { label: "Ended",    cls: "bg-gray-100 text-gray-500 border-gray-200" },
};

const FEATURES = [
  { icon: BookOpen,  label: "Grade Entry" },
  { icon: DollarSign, label: "Fee Generation" },
  { icon: FileText,  label: "Report Cards" },
  { icon: Award,     label: "Assessments" },
];

export default function TermEditorCard({ terms: initialTerms, onSave, saving }) {
  const [terms, setTerms] = useState(initialTerms);

  const update = (idx, field, value) => {
    setTerms((prev) => { const t = [...prev]; t[idx] = { ...t[idx], [field]: value }; return t; });
  };

  const remove = (idx) => setTerms((prev) => prev.filter((_, i) => i !== idx));

  const addTerm = () => setTerms((prev) => [...prev, { name: `Term ${prev.length + 1}`, start_date: "", end_date: "", is_active: false }]);

  return (
    <div className="space-y-4">
      {/* Feature legend */}
      <div className="flex flex-wrap gap-3 p-3 rounded-xl bg-primary/5 border border-primary/10">
        <p className="text-xs text-muted-foreground w-full">Active terms unlock these school features:</p>
        {FEATURES.map(({ icon: Icon, label }) => (
          <div key={label} className="flex items-center gap-1.5 text-xs text-foreground">
            <Icon className="h-3.5 w-3.5 text-primary" />{label}
          </div>
        ))}
      </div>

      {terms.map((term, idx) => {
        const status = getTermStatus(term);
        const { label: statusLabel, cls } = statusStyles[status];
        return (
          <div key={idx} className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            {/* Term header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
              <Input
                value={term.name}
                onChange={(e) => update(idx, "name", e.target.value)}
                className="h-8 rounded-lg text-sm font-semibold w-36 border-0 bg-transparent px-1 focus-visible:ring-1"
              />
              <div className="flex items-center gap-3">
                <Badge className={cls}>{statusLabel}</Badge>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch
                    checked={!!term.is_active}
                    onCheckedChange={(v) => update(idx, "is_active", v)}
                  />
                  <span>{term.is_active ? "Active" : "Inactive"}</span>
                </div>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => remove(idx)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-3 px-4 py-3">
              <div>
                <Label className="text-xs text-muted-foreground">Start Date</Label>
                <Input type="date" value={term.start_date || ""} onChange={(e) => update(idx, "start_date", e.target.value)} className="h-9 rounded-lg mt-1 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">End Date</Label>
                <Input type="date" value={term.end_date || ""} onChange={(e) => update(idx, "end_date", e.target.value)} className="h-9 rounded-lg mt-1 text-sm" />
              </div>
            </div>

            {/* Date summary */}
            {term.start_date && term.end_date && (
              <div className="px-4 pb-3 text-xs text-muted-foreground">
                {format(parseISO(term.start_date), "dd MMM yyyy")} → {format(parseISO(term.end_date), "dd MMM yyyy")}
              </div>
            )}
          </div>
        );
      })}

      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" className="rounded-lg" onClick={addTerm}>
          <Plus className="h-3.5 w-3.5 mr-1" />Add Term
        </Button>
        <Button size="sm" className="rounded-lg" onClick={() => onSave(terms)} disabled={saving}>
          {saving ? "Saving..." : "Save Terms"}
        </Button>
      </div>
    </div>
  );
}