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
import { Plus, Trash2, Edit, Lock, Unlock, School, BookOpen, Copy } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import FeeTargetingControls from "@/components/fees/FeeTargetingControls";
import { departmentLabel } from "@/lib/departments";
import DuplicateFeeDialog from "@/components/fees/DuplicateFeeDialog";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/lib/toastCompat";

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

const FEE_TYPES = ["Tuition", "Transport", "ICT", "Exam", "Development Levy", "PTA Fee", "Library", "Sports", "Uniform", "Other"];

export default function FeeStructure() {
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const schoolId = school?.id;
  const qc = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editFee, setEditFee] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [duplicateFee, setDuplicateFee] = useState(null);
  const [termFilter, setTermFilter] = useState("all");

  const emptyForm = { name: "", custom_name: "", academic_year_id: "", term: "", amount: "", apply_to_all_classes: true, class_ids: [], description: "", gender_filter_mode: "apply_to", gender_filter_value: "all", religion_filter_mode: "apply_to", religion_filter_value: "all", department_filter_values: [] };
  const [form, setForm] = useState(emptyForm);

  const { data: fees = [], isLoading } = useQuery({
    queryKey: ["fees", schoolId],
    queryFn: () => base44.entities.Fee.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: mappings = [] } = useQuery({
    queryKey: ["fee_class_mappings", schoolId],
    queryFn: () => base44.entities.FeeClassMapping.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic_years", schoolId],
    queryFn: () => base44.entities.AcademicYear.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const currentYear = academicYears.find(y => y.is_current);

  // Helper: get class names for a fee
  const getMappedClasses = (feeId) => {
    const feeMapping = mappings.filter(m => m.fee_id === feeId);
    return feeMapping.map(m => classes.find(c => c.id === m.class_id)?.name).filter(Boolean);
  };

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const { class_ids, ...feeData } = data;
      let feeId;

      if (editFee) {
        await base44.entities.Fee.update(editFee.id, feeData);
        feeId = editFee.id;
        // Delete old mappings and recreate
        const oldMappings = mappings.filter(m => m.fee_id === feeId);
        for (const m of oldMappings) {
          await base44.entities.FeeClassMapping.delete(m.id);
        }
      } else {
        const created = await base44.entities.Fee.create(feeData);
        feeId = created.id;
      }

      // Create class mappings if not all classes
      if (!data.apply_to_all_classes && class_ids.length > 0) {
        for (const classId of class_ids) {
          await base44.entities.FeeClassMapping.create({ fee_id: feeId, class_id: classId, school_id: schoolId });
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["fee_class_mappings"] });
      setShowDialog(false);
      toast.success(editFee ? "Fee updated" : "Fee created");
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (feeId) => {
      const record = fees.find((f) => f.id === feeId);
      if (!record) throw new Error("Fee not found");
      // Delete class mappings first
      const relatedMappings = mappings.filter(m => m.fee_id === feeId);
      for (const m of relatedMappings) {
        await base44.entities.FeeClassMapping.delete(m.id);
      }
      await archiveAndDelete("Fee", record, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["fee_class_mappings"] });
      toast.success("Fee moved to Recycle Bin");
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: async ({ fee, targetClasses }) => {
      const feeData = {
        name: fee.name,
        term: fee.term,
        amount: fee.amount,
        apply_to_all_classes: false,
        school_id: schoolId,
        academic_year_id: fee.academic_year_id,
        description: fee.description,
        gender_filter_mode: fee.gender_filter_mode || "apply_to",
        gender_filter_value: fee.gender_filter_value || "all",
        religion_filter_mode: fee.religion_filter_mode || "apply_to",
        religion_filter_value: fee.religion_filter_value || "all",
        department_filter_values: fee.department_filter_values || [],
        is_published: false,
      };
      for (const cls of targetClasses) {
        const created = await base44.entities.Fee.create(feeData);
        await base44.entities.FeeClassMapping.create({ fee_id: created.id, class_id: cls.id, school_id: schoolId });
      }
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["fee_class_mappings"] });
      setDuplicateFee(null);
      toast.success(`Duplicated to ${variables.targetClasses.length} class(es)`);
    },
    onError: (e) => toast.error(e.message),
  });

  const publishMutation = useMutation({
    mutationFn: async ({ id, is_published }) => {
      await base44.entities.Fee.update(id, { is_published });

      if (is_published) {
        const fee = fees.find(f => f.id === id);
        if (!fee) return;

        // Determine affected classes
        const affectedClassIds = fee.apply_to_all_classes
          ? classes.map(c => c.id)
          : mappings.filter(m => m.fee_id === id).map(m => m.class_id);

        if (affectedClassIds.length === 0) return;

        // Find active students in affected classes, filtered by gender/religion targeting
        const students = await base44.entities.Student.filter({ school_id: schoolId });
        const gVal = fee.gender_filter_value || "all";
        const gMode = fee.gender_filter_mode || "apply_to";
        const rVal = fee.religion_filter_value || "all";
        const rMode = fee.religion_filter_mode || "apply_to";
        const affectedStudents = students.filter(s => {
          if (s.status !== "active" || !affectedClassIds.includes(s.class_id)) return false;
          if (gVal !== "all") {
            const matches = s.gender === gVal;
            if (gMode === "apply_to" && !matches) return false;
            if (gMode === "exclude" && matches) return false;
          }
          if (rVal !== "all") {
            const matches = s.religion === rVal;
            if (rMode === "apply_to" && !matches) return false;
            if (rMode === "exclude" && matches) return false;
          }
          const deptValues = fee.department_filter_values || [];
          if (deptValues.length > 0 && !deptValues.includes(s.department)) return false;
          return true;
        });

        if (affectedStudents.length === 0) return;

        // Generate FeeRecord entries for each eligible student (skip duplicates)
        const existingRecords = await base44.entities.FeeRecord.filter({
          school_id: schoolId,
          fee_id: id,
          term: fee.term,
        });
        const existingStudentIds = new Set(existingRecords.map(r => r.student_id));

        const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
        const recordsToCreate = affectedStudents
          .filter(s => !existingStudentIds.has(s.id))
          .map(s => ({
            student_id: s.id,
            class_id: s.class_id || "",
            school_id: schoolId,
            fee_id: id,
            fee_name: fee.name,
            term: fee.term,
            academic_year_id: fee.academic_year_id || currentYear?.id || "",
            amount_due: fee.amount,
            amount_paid: 0,
            status: "unpaid",
            due_date: dueDate,
            parent_email: s.parent_email || "",
            parent_name: s.parent_name || "",
          }));

        if (recordsToCreate.length > 0) {
          await base44.entities.FeeRecord.bulkCreate(recordsToCreate);
        }

        // Notify parents of affected students
        const affectedStudentIds = affectedStudents.map(s => s.id);
        const parentLinks = await base44.entities.ParentStudentLink.filter({ school_id: schoolId });
        const parentEmails = [...new Set(
          parentLinks
            .filter(l => affectedStudentIds.includes(l.student_id))
            .map(l => l.parent_email)
            .filter(Boolean)
        )];

        if (parentEmails.length === 0) return;

        const termLabel = TERMS.find(t => t.value === fee.term)?.label || fee.term;
        const title = `New fee published: ${fee.name}`;
        const message = `A fee of ₦${fee.amount?.toLocaleString()} for ${fee.name} (${termLabel}) has been published for your child. Tap to view.`;

        await base44.entities.Notification.bulkCreate(
          parentEmails.map(email => ({
            school_id: schoolId,
            recipient_email: email,
            recipient_role: "parent",
            type: "fee",
            title,
            message,
            ref_id: id,
            link: "/parent/fees",
            is_read: false,
          }))
        );
      }
    },
    onSuccess: (_, { is_published }) => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      toast.success(is_published ? "Fee published and records generated" : "Fee unlocked for editing");
    },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditFee(null);
    setForm(emptyForm);
    setShowDialog(true);
  };

  const openEdit = (fee) => {
    if (fee.is_published) return toast.error("Unlock the fee before editing");
    setEditFee(fee);
    const existingClassIds = mappings.filter(m => m.fee_id === fee.id).map(m => m.class_id);
    setForm({
      name: fee.name,
      custom_name: "",
      academic_year_id: fee.academic_year_id || "",
      term: fee.term,
      amount: fee.amount?.toString() || "",
      apply_to_all_classes: fee.apply_to_all_classes !== false,
      class_ids: existingClassIds,
      description: fee.description || "",
      gender_filter_mode: fee.gender_filter_mode || "apply_to",
      gender_filter_value: fee.gender_filter_value || "all",
      religion_filter_mode: fee.religion_filter_mode || "apply_to",
      religion_filter_value: fee.religion_filter_value || "all",
      department_filter_values: fee.department_filter_values || [],
    });
    setShowDialog(true);
  };

  const handleSave = () => {
    const feeName = form.name === "Other" ? form.custom_name : form.name;
    if (!feeName) return toast.error("Enter a fee name");
    if (!form.academic_year_id) return toast.error("Select an academic year");
    if (!form.term) return toast.error("Select a term");
    if (!form.amount || isNaN(parseFloat(form.amount))) return toast.error("Enter a valid amount");
    if (!form.apply_to_all_classes && form.class_ids.length === 0) return toast.error("Select at least one class");

    saveMutation.mutate({
      name: feeName,
      term: form.term,
      amount: parseFloat(form.amount),
      apply_to_all_classes: form.apply_to_all_classes,
      class_ids: form.class_ids,
      school_id: schoolId,
      academic_year_id: form.academic_year_id,
      description: form.description,
      gender_filter_mode: form.gender_filter_mode,
      gender_filter_value: form.gender_filter_value,
      religion_filter_mode: form.religion_filter_mode,
      religion_filter_value: form.religion_filter_value,
      department_filter_values: form.department_filter_values || [],
      is_published: false,
    });
  };

  const toggleClass = (classId) => {
    setForm(f => ({
      ...f,
      class_ids: f.class_ids.includes(classId)
        ? f.class_ids.filter(id => id !== classId)
        : [...f.class_ids, classId],
    }));
  };

  const filtered = termFilter === "all" ? fees : fees.filter(f => f.term === termFilter);

  const termLabel = (t) => TERMS.find(x => x.value === t)?.label || t;

  return (
    <div>
      <PageHeader
        title="Fee Structure"
        description="Define fees per term, assign to classes, and publish when ready"
        actions={<Button onClick={openCreate}><Plus className="h-4 w-4 mr-1.5" />Add fee</Button>}
      />

      {/* Term filter tabs */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {[{ value: "all", label: "All Terms" }, ...TERMS].map(t => (
          <button
            key={t.value}
            onClick={() => setTermFilter(t.value)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${termFilter === t.value ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Loading...</div>
      ) : filtered.length === 0 ? (
        <Card className="border shadow-sm p-12 text-center">
          <BookOpen className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
          <h3 className="font-semibold text-lg mb-1">No fees defined yet</h3>
          <p className="text-muted-foreground text-sm mb-4">Create fees for each term and assign them to classes.</p>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1.5" />Add fee</Button>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((fee) => {
            const mappedClasses = getMappedClasses(fee.id);
            return (
              <Card key={fee.id} className={`border shadow-sm ${fee.is_published ? "ring-1 ring-success/30" : ""}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base truncate">{fee.name}</CardTitle>
                      <div className="flex gap-2 mt-1.5 flex-wrap">
                        <Badge variant="outline" className="text-xs">{termLabel(fee.term)}</Badge>
                        {fee.is_published
                          ? <Badge className="text-xs bg-success/15 text-success border-0">Published</Badge>
                          : <Badge variant="secondary" className="text-xs">Draft</Badge>}
                        {fee.gender_filter_value && fee.gender_filter_value !== "all" && (
                          <Badge variant="outline" className="text-xs capitalize border-primary/30 text-primary">
                            {fee.gender_filter_mode === "exclude" ? "No " : ""}{fee.gender_filter_value}
                          </Badge>
                        )}
                        {fee.religion_filter_value && fee.religion_filter_value !== "all" && (
                          <Badge variant="outline" className="text-xs capitalize border-primary/30 text-primary">
                            {fee.religion_filter_mode === "exclude" ? "No " : ""}{fee.religion_filter_value}
                          </Badge>
                        )}
                        {(fee.department_filter_values || []).map((d) => (
                          <Badge key={d} variant="outline" className="text-xs border-primary/30 text-primary">
                            {departmentLabel(d)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        size="icon" variant="ghost" className="h-8 w-8"
                        title="Duplicate to classes"
                        onClick={() => setDuplicateFee(fee)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon" variant="ghost" className="h-8 w-8"
                        title={fee.is_published ? "Unlock" : "Lock/Publish"}
                        onClick={() => publishMutation.mutate({ id: fee.id, is_published: !fee.is_published })}
                        loading={publishMutation.isPending}
                      >
                        {fee.is_published ? <Unlock className="h-3.5 w-3.5 text-success" /> : <Lock className="h-3.5 w-3.5" />}
                      </Button>
                      {!fee.is_published && (
                        <>
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(fee)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setConfirmDelete(fee.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-2 text-sm">
                  <p className="text-2xl font-bold text-primary font-mono">₦{fee.amount?.toLocaleString()}</p>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <School className="h-3.5 w-3.5" />
                    {fee.apply_to_all_classes ? (
                      <span className="text-xs">All classes</span>
                    ) : (
                      <span className="text-xs">{mappedClasses.join(", ") || "No classes assigned"}</span>
                    )}
                  </div>
                  {fee.description && <p className="text-xs text-muted-foreground">{fee.description}</p>}
                </CardContent>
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

      <DuplicateFeeDialog
        open={!!duplicateFee}
        onOpenChange={(o) => { if (!o) setDuplicateFee(null); }}
        fee={duplicateFee}
        classes={classes}
        onConfirm={(targetClasses) => duplicateMutation.mutate({ fee: duplicateFee, targetClasses })}
      />

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editFee ? "Edit fee" : "Add fee"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Fee Type *</Label>
              <Select value={form.name} onValueChange={v => setForm(f => ({ ...f, name: v }))}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder="Select fee type" /></SelectTrigger>
                <SelectContent>
                  {FEE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
              {form.name === "Other" && (
                <Input className="mt-2" placeholder="Enter custom fee name" value={form.custom_name} onChange={e => setForm(f => ({ ...f, custom_name: e.target.value }))} />
              )}
            </div>
            <div>
              <Label>Academic Year *</Label>
              <Select
                value={form.academic_year_id}
                onValueChange={v => setForm(f => ({ ...f, academic_year_id: v, term: "" }))}
              >
                <SelectTrigger className="mt-1.5"><SelectValue placeholder="Select academic year" /></SelectTrigger>
                <SelectContent>
                  {academicYears.map(y => <SelectItem key={y.id} value={y.id}>{y.name}{y.is_current ? " (Current)" : ""}</SelectItem>)}
                </SelectContent>
              </Select>
              {academicYears.length === 0 && (
                <p className="text-xs text-destructive mt-1">No academic years found. Create one first in Academic Years.</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Term *</Label>
                <Select
                  value={form.term}
                  onValueChange={v => setForm(f => ({ ...f, term: v }))}
                  disabled={!form.academic_year_id}
                >
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder={form.academic_year_id ? "Select term" : "Select year first"} />
                  </SelectTrigger>
                  <SelectContent>
                    {TERMS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Amount (₦) *</Label>
                <Input className="mt-1.5" type="number" placeholder="0.00" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
              </div>
            </div>

            <div>
              <Label>Apply To</Label>
              <div className="flex gap-3 mt-1.5">
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, apply_to_all_classes: true, class_ids: [] }))}
                  className={`flex-1 py-2 px-3 rounded-xl border text-sm font-medium transition-colors ${form.apply_to_all_classes ? "bg-primary text-primary-foreground border-primary" : "border-input bg-transparent hover:bg-muted"}`}
                >
                  All Classes
                </button>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, apply_to_all_classes: false }))}
                  className={`flex-1 py-2 px-3 rounded-xl border text-sm font-medium transition-colors ${!form.apply_to_all_classes ? "bg-primary text-primary-foreground border-primary" : "border-input bg-transparent hover:bg-muted"}`}
                >
                  Specific Classes
                </button>
              </div>
            </div>

            {!form.apply_to_all_classes && (
              <div>
                <Label>Select Classes *</Label>
                <div className="mt-1.5 grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1">
                  {classes.map(c => (
                    <label key={c.id} className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-sm transition-colors ${form.class_ids.includes(c.id) ? "bg-primary/10 border-primary/40 text-primary font-medium" : "border-input hover:bg-muted"}`}>
                      <input type="checkbox" className="sr-only" checked={form.class_ids.includes(c.id)} onChange={() => toggleClass(c.id)} />
                      {c.name}
                    </label>
                  ))}
                </div>
                {form.class_ids.length > 0 && (
                  <p className="text-xs text-muted-foreground mt-1">{form.class_ids.length} class(es) selected</p>
                )}
              </div>
            )}

            <FeeTargetingControls form={form} setForm={(partial) => setForm(f => ({ ...f, ...partial }))} />

            <div>
              <Label>Description (optional)</Label>
              <Textarea className="mt-1.5" rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button onClick={handleSave} loading={saveMutation.isPending}>Save fee</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}