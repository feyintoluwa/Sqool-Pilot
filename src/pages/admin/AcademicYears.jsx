import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, CalendarDays, Trash2, CheckCircle, ChevronDown, ChevronUp } from "lucide-react";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { toast } from "sonner";

const TERM_TEMPLATE = { name: "", start_date: "", end_date: "", is_active: false };

export default function AcademicYears() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [form, setForm] = useState({ name: "", terms: [{ ...TERM_TEMPLATE, name: "First Term" }, { ...TERM_TEMPLATE, name: "Second Term" }, { ...TERM_TEMPLATE, name: "Third Term" }] });

  const { data: years = [], isLoading } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () => school ? base44.entities.AcademicYear.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.AcademicYear.create({ ...data, school_id: school.id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["academic-years"] }); setOpen(false); toast.success("Academic year created"); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.AcademicYear.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["academic-years"] }); toast.success("Deleted"); },
  });

  const setCurrentMutation = useMutation({
    mutationFn: async (yearId) => {
      // Unset all, then set selected
      await Promise.all(years.map((y) => base44.entities.AcademicYear.update(y.id, { is_current: y.id === yearId })));
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["academic-years"] }); toast.success("Current year updated"); },
  });

  const updateTermMutation = useMutation({
    mutationFn: ({ yearId, terms }) => base44.entities.AcademicYear.update(yearId, { terms }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["academic-years"] }); toast.success("Terms updated"); },
  });

  const updateTerm = (idx, field, value) => {
    setForm((f) => {
      const terms = [...f.terms];
      terms[idx] = { ...terms[idx], [field]: value };
      return { ...f, terms };
    });
  };

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader
        title="Academic Years & Terms"
        description="Manage school years, terms, and their dates"
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />New Academic Year</Button>}
      />

      {years.length === 0 && !isLoading ? (
        <EmptyState icon={CalendarDays} title="No academic years yet" description="Create your first academic year to get started" actionLabel="New Academic Year" onAction={() => setOpen(true)} />
      ) : (
        <div className="space-y-4">
          {years.map((year) => (
            <Card key={year.id} className="border-0 shadow-sm overflow-hidden">
              <div className="p-5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <CalendarDays className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-lg">{year.name}</h3>
                      {year.is_current && <Badge className="bg-emerald-50 text-emerald-600 border-emerald-200">Current</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">{year.terms?.length || 0} terms configured</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!year.is_current && (
                    <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setCurrentMutation.mutate(year.id)}>
                      <CheckCircle className="h-4 w-4 mr-1" />Set Current
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" onClick={() => setExpandedId(expandedId === year.id ? null : year.id)}>
                    {expandedId === year.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </Button>
                  <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(year.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {expandedId === year.id && (
                <div className="border-t border-border px-5 py-4 bg-muted/30">
                  <h4 className="font-medium mb-3 text-sm">Terms</h4>
                  <TermEditor
                    terms={year.terms || []}
                    onSave={(terms) => updateTermMutation.mutate({ yearId: year.id, terms })}
                  />
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Create Academic Year</DialogTitle></DialogHeader>
          <div className="space-y-5 py-2">
            <div>
              <Label>Year Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. 2025/2026" className="mt-1.5 h-10 rounded-xl" />
            </div>
            <div className="space-y-4">
              <Label>Terms</Label>
              {form.terms.map((term, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-muted/50 space-y-3">
                  <Input value={term.name} onChange={(e) => updateTerm(idx, "name", e.target.value)} placeholder="Term name" className="h-9 rounded-lg" />
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label className="text-xs">Start Date</Label><Input type="date" value={term.start_date} onChange={(e) => updateTerm(idx, "start_date", e.target.value)} className="h-9 rounded-lg mt-1" /></div>
                    <div><Label className="text-xs">End Date</Label><Input type="date" value={term.end_date} onChange={(e) => updateTerm(idx, "end_date", e.target.value)} className="h-9 rounded-lg mt-1" /></div>
                  </div>
                </div>
              ))}
              <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setForm((f) => ({ ...f, terms: [...f.terms, { ...TERM_TEMPLATE }] }))}>
                <Plus className="h-3.5 w-3.5 mr-1" />Add Term
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.name || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Creating..." : "Create Year"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TermEditor({ terms, onSave }) {
  const [localTerms, setLocalTerms] = useState(terms);
  const update = (idx, field, value) => {
    setLocalTerms((prev) => { const t = [...prev]; t[idx] = { ...t[idx], [field]: value }; return t; });
  };
  return (
    <div className="space-y-3">
      {localTerms.map((term, idx) => (
        <div key={idx} className="p-3 rounded-xl bg-card border border-border space-y-2">
          <div className="flex items-center justify-between">
            <Input value={term.name} onChange={(e) => update(idx, "name", e.target.value)} className="h-8 rounded-lg text-sm font-medium w-40" />
            <Badge className={term.is_active ? "bg-emerald-50 text-emerald-600" : "bg-secondary text-secondary-foreground"}>
              {term.is_active ? "Active" : "Inactive"}
            </Badge>
            <Button variant="outline" size="sm" className="rounded-lg text-xs h-7" onClick={() => update(idx, "is_active", !term.is_active)}>
              Toggle Active
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div><Label className="text-xs">Start</Label><Input type="date" value={term.start_date} onChange={(e) => update(idx, "start_date", e.target.value)} className="h-8 rounded-lg mt-1" /></div>
            <div><Label className="text-xs">End</Label><Input type="date" value={term.end_date} onChange={(e) => update(idx, "end_date", e.target.value)} className="h-8 rounded-lg mt-1" /></div>
          </div>
        </div>
      ))}
      <Button size="sm" className="rounded-lg" onClick={() => onSave(localTerms)}>Save Terms</Button>
    </div>
  );
}