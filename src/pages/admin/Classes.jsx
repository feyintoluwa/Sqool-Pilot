import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, BookOpen, Users, GraduationCap, Trash2, UserCog, Pencil } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import MultiTeacherPicker from "@/components/classes/MultiTeacherPicker";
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
import { detectClassLevelMismatch } from "@/lib/smartChecks";
import { isSeniorSecondaryClass } from "@/lib/subjectEnrollment";
import SmartConfirmDialog from "@/components/shared/SmartConfirmDialog";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";

export default function Classes() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", teacher_ids: [], level: "primary", uses_departments: undefined, capacity: 30 });
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [manageTeachersClass, setManageTeachersClass] = useState(null); // class object
  const [manageTeacherIds, setManageTeacherIds] = useState([]);
  const [editClass, setEditClass] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", level: "primary", uses_departments: undefined, capacity: 30 });
  const [mismatchConfirm, setMismatchConfirm] = useState(null);
  const pendingActionRef = useRef(null);

  const checkAndExecute = (name, level, action) => {
    const mismatch = detectClassLevelMismatch(name, level);
    if (mismatch) {
      pendingActionRef.current = action;
      setMismatchConfirm({ message: mismatch.message });
    } else {
      action();
    }
  };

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
      const teacher_ids = data.teacher_ids || [];
      return base44.entities.Class.create({
        ...data,
        school_id: school.id,
        teacher_ids,
        teacher_id: teacher_ids[0] || "",
      });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["classes"] }); setOpen(false); setForm({ name: "", teacher_ids: [], level: "primary", capacity: 30 }); toast.success("Class created"); },
    onError: () => toast.error("Couldn't create class. Reload and try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = classes.find((c) => c.id === id);
      if (!record) throw new Error("Class not found");
      await archiveAndDelete("Class", record, user);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["classes"] }); toast.success("Class moved to Recycle Bin"); },
    onError: () => toast.error("Couldn't delete class. Try again."),
  });

  const manageTeachersMutation = useMutation({
    mutationFn: ({ classId, teacherIds }) => base44.entities.Class.update(classId, {
      teacher_ids: teacherIds,
      teacher_id: teacherIds[0] || "",
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classes"] });
      setManageTeachersClass(null);
      setManageTeacherIds([]);
      toast.success("Teachers updated");
    },
    onError: () => toast.error("Couldn't update teachers. Try again."),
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
  const getClassTeachers = (cls) => {
    const ids = cls.teacher_ids && cls.teacher_ids.length > 0 ? cls.teacher_ids : (cls.teacher_id ? [cls.teacher_id] : []);
    return ids.map((id) => teachers.find((t) => t.id === id)).filter(Boolean);
  };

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
                  <Badge variant="secondary" className="capitalize">{isSeniorSecondaryClass(cls) ? "Senior Secondary" : cls.level}</Badge>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" title="Edit class" onClick={() => { setEditClass(cls); setEditForm({ name: cls.name, level: cls.level || "primary", uses_departments: cls.uses_departments, capacity: cls.capacity || 30 }); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" title="Manage Teachers" onClick={() => {
                    const ids = cls.teacher_ids && cls.teacher_ids.length > 0 ? cls.teacher_ids : (cls.teacher_id ? [cls.teacher_id] : []);
                    setManageTeachersClass(cls);
                    setManageTeacherIds(ids);
                  }}>
                    <UserCog className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(cls)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <h3 className="font-bold text-lg">{cls.name}</h3>
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-sm gap-2">
                  <span className="text-muted-foreground flex items-center gap-2 shrink-0"><Users className="h-3.5 w-3.5" />Teachers</span>
                  <span className="font-medium text-right truncate">
                    {(() => {
                      const classTeachers = getClassTeachers(cls);
                      if (classTeachers.length === 0) return "Unassigned";
                      if (classTeachers.length === 1) {
                        return (
                          <Link
                            to={`/admin/teachers/${classTeachers[0].id}`}
                            className="hover:text-primary hover:underline"
                          >
                            {classTeachers[0].full_name}
                          </Link>
                        );
                      }
                      return `${classTeachers.length} teachers`;
                    })()}
                  </span>
                </div>
                {getClassTeachers(cls).length > 1 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {getClassTeachers(cls).map((t) => (
                      <Link key={t.id} to={`/admin/teachers/${t.id}`}>
                        <Badge variant="secondary" className="text-xs font-normal rounded-none hover:bg-primary/10 hover:text-primary">
                          {t.full_name}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}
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

      {/* Manage Teachers Dialog */}
      <Dialog open={!!manageTeachersClass} onOpenChange={(o) => { if (!o) { setManageTeachersClass(null); setManageTeacherIds([]); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserCog className="h-5 w-5" />Manage teachers</DialogTitle></DialogHeader>
          <div className="py-2 space-y-3">
            <p className="text-sm text-muted-foreground">Assign one or more teachers to <strong>{manageTeachersClass?.name}</strong>. The first selected becomes the primary class teacher.</p>
            <div>
              <Label>Teachers</Label>
              <div className="mt-1.5">
                <MultiTeacherPicker teachers={teachers} selected={manageTeacherIds} onChange={setManageTeacherIds} placeholder="Select teachers..." />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setManageTeachersClass(null); setManageTeacherIds([]); }} className="rounded-xl">Cancel</Button>
            <Button
              onClick={() => manageTeachersMutation.mutate({ classId: manageTeachersClass.id, teacherIds: manageTeacherIds })}
              loading={manageTeachersMutation.isPending}
              className="rounded-xl"
            >
              {manageTeachersMutation.isPending ? "Saving..." : "Save"}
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
              <Select value={editForm.level} onValueChange={(v) => setEditForm({ ...editForm, level: v, ...(v === "primary" ? { uses_departments: false } : {}) })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="primary">Primary</SelectItem><SelectItem value="secondary">Secondary</SelectItem></SelectContent>
              </Select>
            </div>
            {editForm.level === "secondary" && (
              <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isSeniorSecondaryClass({ name: editForm.name, uses_departments: editForm.uses_departments })}
                  onChange={(e) => setEditForm({ ...editForm, uses_departments: e.target.checked })}
                  className="h-4 w-4"
                />
                <span>Senior Secondary class (uses Science / Arts / Commercial departments)</span>
              </label>
            )}
            <div><Label>Capacity</Label><Input type="number" min="1" value={editForm.capacity} onChange={(e) => setEditForm({ ...editForm, capacity: e.target.value === "" ? "" : parseInt(e.target.value) })} placeholder="30" className="mt-1.5 h-10 rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditClass(null)} className="rounded-xl">Cancel</Button>
            <Button
              onClick={() => checkAndExecute(editForm.name, editForm.level, () => updateMutation.mutate({ classId: editClass.id, data: { name: editForm.name, level: editForm.level, uses_departments: editForm.level === "primary" ? false : editForm.uses_departments, capacity: editForm.capacity === "" || !editForm.capacity ? 30 : editForm.capacity } }))}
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
              <Select value={form.level} onValueChange={(v) => setForm({ ...form, level: v, ...(v === "primary" ? { uses_departments: false } : {}) })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="primary">Primary</SelectItem><SelectItem value="secondary">Secondary</SelectItem></SelectContent>
              </Select>
            </div>
            {form.level === "secondary" && (
              <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isSeniorSecondaryClass({ name: form.name, uses_departments: form.uses_departments })}
                  onChange={(e) => setForm({ ...form, uses_departments: e.target.checked })}
                  className="h-4 w-4"
                />
                <span>Senior Secondary class (uses Science / Arts / Commercial departments)</span>
              </label>
            )}
            <div><Label>Assign Teachers <span className="text-xs text-muted-foreground font-normal">(optional)</span></Label>
              <div className="mt-1.5">
                <MultiTeacherPicker teachers={teachers} selected={form.teacher_ids} onChange={(ids) => setForm({ ...form, teacher_ids: ids })} placeholder="Select teachers..." />
              </div>
            </div>
            <div><Label>Capacity</Label><Input type="number" min="1" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value === "" ? "" : parseInt(e.target.value) })} placeholder="30" className="mt-1.5 h-10 rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => checkAndExecute(form.name, form.level, () => createMutation.mutate({ ...form, capacity: form.capacity === "" || !form.capacity ? 30 : form.capacity }))} loading={createMutation.isPending} disabled={!form.name} className="rounded-xl">
              {createMutation.isPending ? "Creating..." : "Create Class"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SmartConfirmDialog
        open={!!mismatchConfirm}
        title="Class level looks off"
        description={mismatchConfirm?.message}
        onContinue={() => { pendingActionRef.current?.(); pendingActionRef.current = null; setMismatchConfirm(null); }}
        onBack={() => { pendingActionRef.current = null; setMismatchConfirm(null); }}
        continueLabel="Continue anyway"
      />
    </div>
  );
}