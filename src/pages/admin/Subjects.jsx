import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, BookMarked, Trash2, Pencil } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import MultiClassPicker from "@/components/subjects/MultiClassPicker";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

export default function Subjects() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [filterClass, setFilterClass] = useState("all");
  const [form, setForm] = useState({ name: "", class_ids: [], teacher_id: "" });
  const [editSubject, setEditSubject] = useState(null);
  const [editName, setEditName] = useState("");
  const [editTeacherId, setEditTeacherId] = useState("");

  const { data: subjects = [], isLoading } = useQuery({
    queryKey: ["subjects", school?.id],
    queryFn: () => school ? base44.entities.Subject.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () => school ? base44.entities.Teacher.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      const { class_ids, ...rest } = data;
      if (!class_ids || class_ids.length === 0) throw new Error("Select at least one class");
      const records = class_ids.map((cid) => ({ ...rest, class_id: cid, school_id: school.id }));
      return base44.entities.Subject.bulkCreate(records);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["subjects"] }); setOpen(false); setForm({ name: "", class_ids: [], teacher_id: "" }); toast.success("Subject added"); },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = subjects.find((s) => s.id === id);
      if (!record) throw new Error("Subject not found");
      await archiveAndDelete("Subject", record, user);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["subjects"] }); toast.success("Subject moved to Recycle Bin"); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Subject.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["subjects"] }); setEditSubject(null); toast.success("Subject updated"); },
    onError: () => toast.error("Couldn't update subject. Try again."),
  });

  const getClassName = (id) => classes.find((c) => c.id === id)?.name || "—";
  const getTeacherName = (id) => teachers.find((t) => t.id === id)?.full_name || "Unassigned";

  const filteredSubjects = filterClass === "all" ? subjects : subjects.filter((s) => s.class_id === filterClass);

  const trimmedName = form.name.trim().toLowerCase();
  const duplicateClasses = trimmedName && form.class_ids.length > 0
    ? form.class_ids.filter((cid) => subjects.some((s) => s.class_id === cid && s.name.trim().toLowerCase() === trimmedName))
    : [];
  const hasDuplicates = duplicateClasses.length > 0;

  // Group by class
  const grouped = filteredSubjects.reduce((acc, s) => {
    const key = s.class_id || "none";
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {});

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader
        title="Subjects"
        description="Assign subjects and subject teachers to each class"
        actions={
          <div className="flex gap-2 items-center">
            <Select value={filterClass} onValueChange={setFilterClass}>
              <SelectTrigger className="w-40 h-9 rounded-xl"><SelectValue placeholder="Filter by class" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Add Subject</Button>
          </div>
        }
      />

      {filteredSubjects.length === 0 && !isLoading ? (
        <EmptyState icon={BookMarked} title="No subjects yet" description="Add subjects and assign teachers to each class" actionLabel="Add subject" onAction={() => setOpen(true)} />
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([classId, subs]) => (
            <div key={classId}>
              <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3">{getClassName(classId)}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {subs.map((subject) => (
                  <Card key={subject.id} className="p-4 border shadow-sm flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                        <BookMarked className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">{subject.name}</p>
                        <p className="text-xs text-muted-foreground">{getTeacherName(subject.teacher_id)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary" title="Edit subject" onClick={() => { setEditSubject(subject); setEditName(subject.name); setEditTeacherId(subject.teacher_id || ""); }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => deleteMutation.mutate(subject.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Add Subject</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Subject Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Mathematics" className="mt-1.5 h-10 rounded-xl" />
            </div>
            <div>
              <Label>Classes * <span className="text-xs text-muted-foreground font-normal">(select one or more)</span></Label>
              <div className="mt-1.5">
                <MultiClassPicker classes={classes} selected={form.class_ids} onChange={(ids) => setForm({ ...form, class_ids: ids })} placeholder="Search and select classes" />
              </div>
              {hasDuplicates && (
                <p className="mt-2 text-xs text-warning">
                  {duplicateClasses.length === form.class_ids.length
                    ? `"${form.name.trim()}" is already added to ${duplicateClasses.length === 1 ? "this class" : "all selected classes"}.`
                    : `"${form.name.trim()}" already exists in ${duplicateClasses.length} of the selected ${form.class_ids.length} classes.`}
                </p>
              )}
            </div>
            <div>
              <Label>Assign Teacher</Label>
              <Select value={form.teacher_id} onValueChange={(v) => setForm({ ...form, teacher_id: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select teacher" /></SelectTrigger>
                <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.name || form.class_ids.length === 0 || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Adding..." : hasDuplicates ? "Add anyway" : form.class_ids.length > 1 ? `Add to ${form.class_ids.length} classes` : "Add subject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Subject Dialog */}
      <Dialog open={!!editSubject} onOpenChange={(o) => { if (!o) setEditSubject(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Edit Subject</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Subject Name</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="e.g. Mathematics" className="mt-1.5 h-10 rounded-xl" />
              <p className="text-xs text-muted-foreground mt-1.5">Renaming a subject does not affect existing student results — those keep the original subject name.</p>
            </div>
            <div>
              <Label>Assign Teacher</Label>
              <Select value={editTeacherId} onValueChange={setEditTeacherId}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select teacher" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={null}>Unassigned</SelectItem>
                  {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditSubject(null)} className="rounded-xl">Cancel</Button>
            <Button
              onClick={() => updateMutation.mutate({ id: editSubject.id, data: { name: editName.trim() || editSubject.name, teacher_id: editTeacherId } })}
              loading={updateMutation.isPending}
              disabled={!editName.trim()}
              className="rounded-xl"
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}