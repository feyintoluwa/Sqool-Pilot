import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, BookOpen, Users, GraduationCap, Trash2, UserCog } from "lucide-react";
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

export default function Classes() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", teacher_id: "", level: "primary", capacity: 30 });
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [reassignClass, setReassignClass] = useState(null); // class object
  const [newTeacherId, setNewTeacherId] = useState("");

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
    mutationFn: (data) => base44.entities.Class.create({ ...data, school_id: school.id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["classes"] }); setOpen(false); setForm({ name: "", teacher_id: "", level: "primary", capacity: 30 }); toast.success("Class created"); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Class.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["classes"] }); toast.success("Class deleted"); },
  });

  const reassignMutation = useMutation({
    mutationFn: ({ classId, teacherId }) => base44.entities.Class.update(classId, { teacher_id: teacherId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      setReassignClass(null);
      setNewTeacherId("");
      toast.success("Teacher reassigned successfully");
    },
  });

  const getTeacherName = (id) => teachers.find((t) => t.id === id)?.full_name || "Unassigned";
  const getStudentCount = (classId) => students.filter((s) => s.class_id === classId).length;

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Classes" description={`Classes at ${school?.name || "your school"}`}
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Add Class</Button>}
      />

      {classes.length === 0 ? (
        <EmptyState icon={BookOpen} title="No classes yet" description="Create your first class to get started" actionLabel="Add Class" onAction={() => setOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <Card key={cls.id} className="p-6 border-0 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="capitalize">{cls.level}</Badge>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" title="Reassign Teacher" onClick={() => { setReassignClass(cls); setNewTeacherId(cls.teacher_id || ""); }}>
                    <UserCog className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(cls.id)}>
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
                  <span className="font-medium">{getStudentCount(cls.id)} / {cls.capacity || 30}</span>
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
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserCog className="h-5 w-5" />Reassign Teacher</DialogTitle></DialogHeader>
          <div className="py-2 space-y-3">
            <p className="text-sm text-muted-foreground">Select a new teacher for <strong>{reassignClass?.name}</strong>.</p>
            <div>
              <Label>Teacher</Label>
              <Select value={newTeacherId} onValueChange={setNewTeacherId}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select teacher" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Unassign —</SelectItem>
                  {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReassignClass(null); setNewTeacherId(""); }} className="rounded-xl">Cancel</Button>
            <Button
              onClick={() => reassignMutation.mutate({ classId: reassignClass.id, teacherId: newTeacherId === "none" ? "" : newTeacherId })}
              disabled={reassignMutation.isPending}
              className="rounded-xl"
            >
              {reassignMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Create Class</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Class Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. JSS1, SS2A" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Level</Label>
              <Select value={form.level} onValueChange={(v) => setForm({ ...form, level: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="primary">Primary</SelectItem><SelectItem value="secondary">Secondary</SelectItem></SelectContent>
              </Select>
            </div>
            <div><Label>Assign Teacher</Label>
              <Select value={form.teacher_id} onValueChange={(v) => setForm({ ...form, teacher_id: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select teacher" /></SelectTrigger>
                <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Capacity</Label><Input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: parseInt(e.target.value) || 30 })} className="mt-1.5 h-10 rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.name || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Creating..." : "Create Class"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}