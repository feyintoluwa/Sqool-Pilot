import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { Plus, CalendarDays, Trash2, CheckCircle2, ChevronDown, ChevronUp, BookOpen, Info } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import TermEditorCard from "@/components/academic/TermEditorCard";
import ArchiveRecordDialog from "@/components/admin/ArchiveRecordDialog";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

const DEFAULT_TERMS = [
  { name: "First Term",  start_date: "", end_date: "", is_active: false },
  { name: "Second Term", start_date: "", end_date: "", is_active: false },
  { name: "Third Term",  start_date: "", end_date: "", is_active: false },
];

export default function AcademicYears() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [archiveYear, setArchiveYear] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [savingTermsId, setSavingTermsId] = useState(null);
  const [form, setForm] = useState({ name: "", terms: DEFAULT_TERMS.map((t) => ({ ...t })) });

  const { data: years = [], isLoading } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AcademicYear.filter({ school_id: school.id }).then((r) =>
            (Array.isArray(r) ? r : r?.items || []).filter((y) => !y.is_archived)
          )
        : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.AcademicYear.create({ ...data, school_id: school.id }),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      setOpen(false);
      setForm({ name: "", terms: DEFAULT_TERMS.map((t) => ({ ...t })) });
      setExpandedId(created.id);
      toast.success("Academic year created. Set up term dates below.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = years.find((y) => y.id === id);
      if (!record) throw new Error("Academic year not found");
      await archiveAndDelete("AcademicYear", record, user);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["academic-years"] }); toast.success("Academic year moved to Recycle Bin"); },
  });

  const setCurrentMutation = useMutation({
    mutationFn: async (yearId) => {
      await Promise.all(years.map((y) => base44.entities.AcademicYear.update(y.id, { is_current: y.id === yearId })));
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["academic-years"] }); toast.success("Current year updated"); },
  });

  const saveTerms = async (yearId, terms) => {
    setSavingTermsId(yearId);
    await base44.entities.AcademicYear.update(yearId, { terms });
    qc.invalidateQueries({ queryKey: ["academic-years"] });
    setSavingTermsId(null);
    toast.success("Terms saved");
  };

  const activeTerms = (year) => (year.terms || []).filter((t) => t.is_active);

  if (schoolLoading)
    return <PageSkeleton variant="plain" rows={4} label="Loading academic years" />;

  return (
    <div>
      <PageHeader
        title="Academic Years & Terms"
        description="Define school years, terms, and their active date ranges"
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />New Academic Year</Button>}
      />

      {/* Info banner */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-primary-tint border border-primary-tint-strong mb-6">
        <Info className="h-4 w-4 text-primary mt-0.5 shrink-0" />
        <p className="text-sm text-primary-deep">
          The <strong>current</strong> academic year is used throughout the system for grade entry, fee generation, attendance, and report card publishing.
          Activate individual terms to unlock those features for teachers and students.
        </p>
      </div>

      {years.length === 0 && !isLoading ? (
        <EmptyState icon={CalendarDays} title="No academic years yet" description="Create your first academic year to get started" actionLabel="New academic year" onAction={() => setOpen(true)} />
      ) : (
        <div className="space-y-4">
          {[...years].sort((a, b) => (b.is_current ? 1 : 0) - (a.is_current ? 1 : 0)).map((year) => {
            const active = activeTerms(year);
            return (
              <Card key={year.id} className="border shadow-sm overflow-hidden">
                {/* Year header row */}
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${year.is_current ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"}`}>
                      <CalendarDays className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-lg">{year.name}</h3>
                        {year.is_current && <Badge className="bg-emerald-50 text-emerald-600 border border-emerald-200">Current Year</Badge>}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-sm text-muted-foreground">{(year.terms || []).length} terms</span>
                        {active.length > 0 && (
                          <span className="text-xs text-emerald-600 font-medium">· {active.map((t) => t.name).join(", ")} active</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {!year.is_current && (
                      <>
                        <Button variant="outline" size="sm" className="rounded-none" onClick={() => setCurrentMutation.mutate(year.id)} disabled={setCurrentMutation.isPending}>
                          <CheckCircle2 className="h-4 w-4 mr-1" />Set as current
                        </Button>
                        <Button variant="outline" size="sm" className="rounded-none" onClick={() => setArchiveYear(year)}>
                          Archive
                        </Button>
                      </>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => setExpandedId(expandedId === year.id ? null : year.id)}>
                      {expandedId === year.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(year.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Active term chips */}
                {active.length > 0 && expandedId !== year.id && (
                  <div className="px-5 pb-4 flex gap-2 flex-wrap">
                    {active.map((t, i) => (
                      <Badge key={i} className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs">
                        ✓ {t.name}{t.start_date && t.end_date ? ` · ${t.start_date} → ${t.end_date}` : ""}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Expanded term editor */}
                {expandedId === year.id && (
                  <div className="border-t border-border px-5 py-5 bg-muted/20">
                    <h4 className="font-semibold text-sm mb-4 flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-primary" />Set up Terms
                    </h4>
                    <TermEditorCard
                      key={year.id}
                      terms={year.terms || []}
                      onSave={(terms) => saveTerms(year.id, terms)}
                      saving={savingTermsId === year.id}
                    />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
      />

      <ArchiveRecordDialog
        open={!!archiveYear}
        onClose={() => setArchiveYear(null)}
        schoolId={school?.id}
        recordType="academic_year"
        recordIds={archiveYear ? [archiveYear.id] : []}
        recordLabel={archiveYear?.name}
        onArchived={() => {
          qc.invalidateQueries({ queryKey: ["academic-years"] });
          qc.invalidateQueries({ queryKey: ["school-archive"] });
        }}
      />

      {/* Create Year Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>New Academic Year</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Year Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. 2025/2026"
                className="mt-1.5 h-10 rounded-xl"
              />
              <p className="text-xs text-muted-foreground mt-1">You can set up term dates after creating the year.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.name.trim() || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Creating..." : "Create year"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}