import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, BookOpen, Users, GraduationCap, Trash2, UserCog, ChevronDown, Pencil } from "lucide-react";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { toast } from "sonner";

function TeacherCombobox({ teachers, value, onChange, placeholder = "Search teacher..." }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const selected = teachers.find((t) => t.id === value);
  const filtered = teachers.filter((t) =>
    t.full_name.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    const handleClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <div
        className="flex items-center border border-input rounded-xl h-10 px-3 gap-2 cursor-pointer bg-background"
        onClick={() => { setOpen((o) => !o); setQuery(""); }}
      >
        <span className="flex-1 text-sm truncate">{selected ? selected.full_name : <span className="text-muted-foreground">{placeholder}</span>}</span>
        <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
      </div>
      {open && (
        <div className="absolute z-50 mt-1 w-full bg-popover border border-border rounded-xl shadow-md overflow-hidden">
          <div className="p-2 border-b border-border">
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type to search..."
              className="h-8 rounded-lg text-sm"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            <div
              className="px-3 py-2 text-sm cursor-pointer hover:bg-accent text-muted-foreground"
              onMouseDown={() => { onChange(""); setOpen(false); }}
            >
              — Unassign —
            </div>
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-sm text-muted-foreground">No teachers found</div>
            ) : (
              filtered.map((t) => (
                <div
                  key={t.id}
                  className={`px-3 py-2 text-sm cursor-pointer hover:bg-accent ${value === t.id ? "bg-accent font-medium" : ""}`}
                  onMouseDown={() => { onChange(t.id); setOpen(false); setQuery(""); }}
                >
                  {t.full_name}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Classes() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", teacher_id: "", level: "primary", capacity: 30 });
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [reassignClass, setReassignClass] = useState(null); // class object
  const [newTeacherId, setNewTeacherId] = useState("");
  const [editClass, setEditClass] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", level: "primary", capacity: 30 });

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

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => school ? base44.entities.Student.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => {
      if (!school?.id) throw new Error("School not loaded");
      return base44.entities.Class.create({ ...data, school_id: school.id });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["classes"] }); setOpen(false); setForm({ name: "", teacher_id: "", level: "primary", capacity: 30 }); toast.success("Class created"); },
    onError: () => toast.error("Couldn't create class. Reload and try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Class.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["classes"] }); toast.success("Class deleted"); },
    onError: () => toast.error("Couldn't delete class. Try again."),
  });

  const reassignMutation = useMutation({
    mutationFn: ({ classId, teacherId }) => base44.entities.Class.update(classId, { teacher_id: teacherId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      setReassignClass(null);
      setNewTeacherId("");
      toast.success("Teacher reassigned");
    },
    onError: () => toast.error("Couldn't reassign teacher. Try again."),
  });

  const updateMutation = useMutation({
    mutationFn: ({ classId, data }) => base44.entities.Class.update(classId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      setEditClass(null);
      toast.success("Class updated");
    },
    onError: () => toast.error("Couldn't update class. Try again."),
  });

  const getTeacherName = (id) => teachers.find((t) => t.id === id)?.full_name || "Unassigned";
  const getStudentCount = (classId) => students.filter((s) => s.class_id === classId).length;

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Classes" description={`Classes at ${school?.name || "your school"}`}
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Add class</Button>}
      />

      {classes.length === 0 ? (
        <EmptyState icon={BookOpen} title="No classes yet" description="Create your first class to get started" actionLabel="Add class" onAction={() => setOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <Card key={cls.id} className="p-6 border shadow-sm hover:shadow-sm transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="capitalize">{cls.level}</Badge>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" title="Edit class" onClick={() => { setEditClass(cls); setEditForm({ name: cls.name, level: cls.level || "primary", capacity: cls.capacity || 30 }); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" title="Reassign Teacher" onClick={() => { setReassignClass(cls); setNewTeacherId(cls.teacher_id || ""); }}>
                    <UserCog className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(cls)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <h3 className="font-bold text-lg">{cls.name}</h3>
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-2"><Users className="h-3.5 w-3.5" />Teacher</span>
                  <span className="font-medium">{getTeacherName(cls.teacher_id)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-2"><GraduationCap className="h-3.5 w-3.5" />Students</span>
                  <span className="font-medium font-mono">{getStudentCount(cls.id)} / {cls.capacity || 30}</span>
                </div>
              </div>
              <div className="mt-4 w-full bg-muted rounded-full h-1.5">
                <div className="bg-primary rounded-full h-1.5 transition-all" style={{ width: `${Math.min((getStudentCount(cls.id) / (cls.capacity || 30)) * 100, 100)}%` }} />
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reassign Teacher Dialog */}
      <Dialog open={!!reassignClass} onOpenChange={(o) => { if (!o) { setReassignClass(null); setNewTeacherId(""); } }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserCog className="h-5 w-5" />Reassign teacher</DialogTitle></DialogHeader>
          <div className="py-2 space-y-3">
            <p className="text-sm text-muted-foreground">Select a new teacher for <strong>{reassignClass?.name}</strong>.</p>
            <div>
              <Label>Teacher</Label>
              <div className="mt-1.5">
                <TeacherCombobox teachers={teachers} value={newTeacherId} onChange={setNewTeacherId} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReassignClass(null); setNewTeacherId(""); }} className="rounded-xl">Cancel</Button>
            <Button
              onClick={() => reassignMutation.mutate({ classId: reassignClass.id, teacherId: newTeacherId })}
              loading={reassignMutation.isPending}
              className="rounded-xl"
            >
              {reassignMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Class Dialog */}
      <Dialog open={!!editClass} onOpenChange={(o) => { if (!o) setEditClass(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Edit class</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Class Name</Label><Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="e.g. JSS1, SS2A" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Level</Label>
              <Select value={editForm.level} onValueChange={(v) => setEditForm({ ...editForm, level: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="primary">Primary</SelectItem><SelectItem value="secondary">Secondary</SelectItem></SelectContent>
              </Select>
            </div>
            <div><Label>Capacity</Label><Input type="number" min="1" value={editForm.capacity} onChange={(e) => setEditForm({ ...editForm, capacity: e.target.value === "" ? "" : parseInt(e.target.value) })} placeholder="30" className="mt-1.5 h-10 rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditClass(null)} className="rounded-xl">Cancel</Button>
            <Button
              onClick={() => updateMutation.mutate({ classId: editClass.id, data: { name: editForm.name, level: editForm.level, capacity: editForm.capacity === "" || !editForm.capacity ? 30 : editForm.capacity } })}
              loading={updateMutation.isPending}
              disabled={!editForm.name}
              className="rounded-xl"
            >
              {updateMutation.isPending ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete.id); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
        title={`Delete ${confirmDelete?.name || "this class"}?`}
        description="Students in this class will remain enrolled but lose their class assignment. This can't be undone."
        confirmLabel="Delete class"
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Create class</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Class Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. JSS1, SS2A" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Level</Label>
              <Select value={form.level} onValueChange={(v) => setForm({ ...form, level: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="primary">Primary</SelectItem><SelectItem value="secondary">Secondary</SelectItem></SelectContent>
              </Select>
            </div>
            <div><Label>Assign Teacher</Label>
              <div className="mt-1.5">
                <TeacherCombobox teachers={teachers} value={form.teacher_id} onChange={(v) => setForm({ ...form, teacher_id: v })} placeholder="Search teacher..." />
              </div>
            </div>
            <div><Label>Capacity</Label><Input type="number" min="1" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value === "" ? "" : parseInt(e.target.value) })} placeholder="30" className="mt-1.5 h-10 rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate({ ...form, capacity: form.capacity === "" || !form.capacity ? 30 : form.capacity })} loading={createMutation.isPending} disabled={!form.name} className="rounded-xl">
              {createMutation.isPending ? "Creating..." : "Create Class"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}