import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, DollarSign, Edit } from "lucide-react";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { toast } from "sonner";

const TERM_LABELS = { term_1: "Term 1", term_2: "Term 2", term_3: "Term 3", all_terms: "All Terms" };

export default function FeeStructure() {
  const { schoolId } = useSchoolContext();
  const qc = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState({
    name: "", term: "term_1", amount_type: "flat", flat_amount: "",
    grace_period_days: 14, overdue_days: 30, description: ""
  });

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["fee_categories", schoolId],
    queryFn: () => base44.entities.FeeCategory.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic_years", schoolId],
    queryFn: () => base44.entities.AcademicYear.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const currentYear = academicYears.find(y => y.is_current);

  const saveMutation = useMutation({
    mutationFn: (data) => editItem
      ? base44.entities.FeeCategory.update(editItem.id, data)
      : base44.entities.FeeCategory.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fee_categories"] });
      setShowDialog(false);
      toast.success(editItem ? "Fee category updated" : "Fee category created");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.FeeCategory.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fee_categories"] });
      toast.success("Fee category deleted");
    },
  });

  const openCreate = () => {
    setEditItem(null);
    setForm({ name: "", term: "term_1", amount_type: "flat", flat_amount: "", grace_period_days: 14, overdue_days: 30, description: "" });
    setShowDialog(true);
  };

  const openEdit = (cat) => {
    setEditItem(cat);
    setForm({
      name: cat.name, term: cat.term, amount_type: cat.amount_type || "flat",
      flat_amount: cat.flat_amount || "", grace_period_days: cat.grace_period_days || 14,
      overdue_days: cat.overdue_days || 30, description: cat.description || ""
    });
    setShowDialog(true);
  };

  const handleSave = () => {
    if (!form.name || !form.term) return toast.error("Name and term are required");
    if (form.amount_type === "flat" && !form.flat_amount) return toast.error("Amount is required");
    saveMutation.mutate({
      ...form,
      school_id: schoolId,
      academic_year_id: currentYear?.id || "",
      flat_amount: parseFloat(form.flat_amount) || 0,
      grace_period_days: parseInt(form.grace_period_days),
      overdue_days: parseInt(form.overdue_days),
    });
  };

  const grouped = TERM_LABELS;

  return (
    <div>
      <PageHeader
        title="Fee Structure"
        description="Define fee categories, amounts, and automation rules"
        actions={<Button onClick={openCreate}><Plus className="h-4 w-4 mr-1.5" /> Add Fee Category</Button>}
      />

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Loading...</div>
      ) : categories.length === 0 ? (
        <Card className="border-0 shadow-sm p-12 text-center">
          <DollarSign className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
          <h3 className="font-semibold text-lg mb-1">No fee categories yet</h3>
          <p className="text-muted-foreground text-sm mb-4">Create your first fee category to get started.</p>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1.5" /> Add Fee Category</Button>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Card key={cat.id} className="border-0 shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{cat.name}</CardTitle>
                    <div className="flex gap-2 mt-1.5 flex-wrap">
                      <Badge variant="outline" className="text-xs">{TERM_LABELS[cat.term]}</Badge>
                      <Badge variant="secondary" className="text-xs capitalize">{cat.amount_type}</Badge>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(cat)}>
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setConfirmDelete(cat.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0 space-y-1.5 text-sm">
                {cat.amount_type === "flat" && (
                  <p className="text-2xl font-bold text-primary">₦{cat.flat_amount?.toLocaleString()}</p>
                )}
                {cat.description && <p className="text-muted-foreground">{cat.description}</p>}
                <div className="flex gap-4 text-xs text-muted-foreground pt-1">
                  <span>Grace: {cat.grace_period_days}d</span>
                  <span>Overdue: {cat.overdue_days}d</span>
                </div>
              </CardContent>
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

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editItem ? "Edit" : "New"} Fee Category</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Category Name</Label>
              <Input className="mt-1.5" placeholder="e.g. Tuition Fee" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Term</Label>
                <Select value={form.term} onValueChange={v => setForm(f => ({ ...f, term: v }))}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="term_1">Term 1</SelectItem>
                    <SelectItem value="term_2">Term 2</SelectItem>
                    <SelectItem value="term_3">Term 3</SelectItem>
                    <SelectItem value="all_terms">All Terms</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Amount Type</Label>
                <Select value={form.amount_type} onValueChange={v => setForm(f => ({ ...f, amount_type: v }))}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="flat">Flat (same for all)</SelectItem>
                    <SelectItem value="per_class">Per Class</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {form.amount_type === "flat" && (
              <div>
                <Label>Amount (₦)</Label>
                <Input className="mt-1.5" type="number" placeholder="0.00" value={form.flat_amount} onChange={e => setForm(f => ({ ...f, flat_amount: e.target.value }))} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Grace Period (days)</Label>
                <Input className="mt-1.5" type="number" value={form.grace_period_days} onChange={e => setForm(f => ({ ...f, grace_period_days: e.target.value }))} />
              </div>
              <div>
                <Label>Overdue After (days)</Label>
                <Input className="mt-1.5" type="number" value={form.overdue_days} onChange={e => setForm(f => ({ ...f, overdue_days: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label>Description (optional)</Label>
              <Textarea className="mt-1.5" rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}