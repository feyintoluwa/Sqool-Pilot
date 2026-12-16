import { useQuery } from "@tanstack/react-query";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import PageSkeleton from "@/components/shared/PageSkeleton";
import EmptyState from "@/components/shared/EmptyState";
import { BookOpen, Plus, Trash2, Pencil } from "@/lib/icons";
import { DEPARTMENTS, departmentLabel, useSchoolDepartments } from "@/lib/departments";
import { isSeniorSecondaryClass } from "@/lib/subjectEnrollment";
import { fetchAdmissionNumberSuggestion, resolveAdmissionNumberOnSave } from "@/lib/admissionNumber";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import NoClassAssigned from "@/components/teacher/NoClassAssigned";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { useState } from "react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

export default function MyClass() {
  const { school, teacher, loading } = useSchoolContext();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editStudent, setEditStudent] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState({ first_name: "", surname: "", class_id: "", gender: "male", date_of_birth: "", admission_number: "", student_id: "", department: "" });
  const [admSuggestion, setAdmSuggestion] = useState(null);
  const [autoSuggestedAdm, setAutoSuggestedAdm] = useState("");
  const qc = useQueryClient();

  const openAddDialog = async () => {
    const initialClassId = effectiveClasses.length === 1 ? effectiveClasses[0].id : "";
    setForm({ first_name: "", surname: "", class_id: initialClassId, gender: "male", date_of_birth: "", admission_number: "", student_id: "", department: "" });
    setAutoSuggestedAdm("");
    setOpen(true);
    if (schoolId) {
      try {
        const res = await fetchAdmissionNumberSuggestion(schoolId);
        if (res) {
          setAdmSuggestion(res);
          if (res.has_clear_pattern && res.suggested) {
            setForm((prev) => (prev.admission_number?.trim() ? prev : { ...prev, admission_number: res.suggested }));
            setAutoSuggestedAdm(res.suggested);
          }
        }
      } catch {
        /* ignore */
      }
    }
  };

  const schoolId = school?.id || teacher?.school_id;
  const { departments: schoolDepartments } = useSchoolDepartments(schoolId);
  const availableDepartments = schoolDepartments?.length ? schoolDepartments : DEPARTMENTS;

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  // Only load students in classes assigned to this teacher — prevents school-wide data exposure
  const myClassIds = teacher ? classes.filter((c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id)).map((c) => c.id) : [];

  const { data: students = [], isLoading } = useQuery({
    queryKey: ["students", "teacher-classes", myClassIds.join(",")],
    queryFn: () => myClassIds.length > 0 ? base44.entities.Student.filter({ class_id: { $in: myClassIds } }) : [],
    enabled: myClassIds.length > 0,
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      if (!schoolId) throw new Error("School not loaded yet. Please wait and try again.");
      const payload = {
        full_name: `${data.first_name} ${data.surname}`.trim(),
        class_id: data.class_id,
        gender: data.gender,
        school_id: schoolId,
        status: "active",
      };
      if (data.date_of_birth) payload.date_of_birth = data.date_of_birth;
      if (data.admission_number?.trim()) {
        const trimmed = data.admission_number.trim();
        const isAuto = Boolean(autoSuggestedAdm && trimmed.toLowerCase() === autoSuggestedAdm.toLowerCase());
        const resolved = await resolveAdmissionNumberOnSave({
          schoolId,
          admissionNumber: trimmed,
          autoSuggested: isAuto,
        });
        payload.admission_number = resolved.admission_number;
        if (resolved.adjusted) {
          toast.info(`Admission number updated to ${resolved.admission_number}`, {
            description: `${resolved.previous} was just assigned by another staff member.`,
          });
        }
      }
      if (data.student_id) payload.student_id = data.student_id;
      if (data.department) payload.department = data.department;
      return base44.entities.Student.create(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      setOpen(false);
      setForm({ first_name: "", surname: "", class_id: "", gender: "male", date_of_birth: "", admission_number: "", student_id: "", department: "" });
      toast.success("Student added");
    },
    onError: (e) => toast.error("Failed to add student: " + e.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Student.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      setEditStudent(null);
      toast.success("Student updated");
    },
    onError: (e) => toast.error("Failed to update student: " + e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = myStudents.find((s) => s.id === id);
      if (!record) throw new Error("Student not found");
      await archiveAndDelete("Student", record, user);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["students"] }); toast.success("Student moved to Recycle Bin"); },
  });

  // Filter to only classes assigned to this teacher
  const myClasses = teacher ? classes.filter((c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id)) : [];
  const effectiveClasses = myClasses;
  const effectiveClassIds = effectiveClasses.map((c) => c.id);
  const myStudents = students.filter((s) => effectiveClassIds.includes(s.class_id));

  const allowedClasses = effectiveClasses;

  const columns = [
    {
      key: "full_name", label: "Student",
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
            {row.full_name?.charAt(0)}
          </div>
          <div>
            <span className="font-medium">{row.full_name}</span>
            {row.student_id && <p className="text-xs text-muted-foreground">ID: {row.student_id}</p>}
          </div>
        </div>
      ),
    },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{classes.find((c) => c.id === row.class_id)?.name || "—"}</Badge> },
    { key: "department", label: "Department", render: (row) => row.department ? <Badge variant="outline" className="text-xs">{departmentLabel(row.department, availableDepartments)}</Badge> : <span className="text-sm text-muted-foreground">—</span> },
    { key: "gender", label: "Gender", render: (row) => <span className="capitalize">{row.gender || "—"}</span> },
    { key: "date_of_birth", label: "Date of Birth", render: (row) => row.date_of_birth || "—" },
    {
      key: "actions", label: "",
      render: (row) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground"             onClick={(e) => { e.stopPropagation(); const np = (row.full_name || "").trim().split(/\s+/); setEditStudent(row); setEditForm({ first_name: np[0] || "", surname: np.slice(1).join(" ") || "", class_id: row.class_id, gender: row.gender || "male", date_of_birth: row.date_of_birth || "", admission_number: row.admission_number || "", department: row.department || "" }); }}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); setConfirmDelete(row.id); }}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  if (loading) return <PageSkeleton variant="plain" rows={5} label="Loading my class" />;

  if (!teacher) {
    return (
      <div>
        <PageHeader title="My Class" />
        <EmptyState icon={BookOpen} title="No teacher profile linked" description="Your account hasn't been linked to a teacher profile. Make sure you registered with a valid invite code." />
      </div>
    );
  }

  if (effectiveClasses.length === 0) {
    return <NoClassAssigned title="My Class" description="Students in your assigned classes" />;
  }

  return (
    <div>
      <PageHeader
        title="My Class"
        description={`${myStudents.length} student(s) across ${effectiveClasses.length} class(es)`}
        actions={
          effectiveClasses.length > 0 && (
            <Button onClick={openAddDialog} className="rounded-xl">
              <Plus className="h-4 w-4 mr-2" />Add Student
            </Button>
          )
        }
      />
      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
      />
      <DataTable columns={columns} data={myStudents} isLoading={isLoading} emptyMessage="No students in your classes yet" />

      {/* Edit Student Dialog (teacher: name, age, class, gender only) */}
      <Dialog open={!!editStudent} onOpenChange={(o) => { if (!o) setEditStudent(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Edit Student</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>First Name *</Label><Input value={editForm.first_name || ""} onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Surname *</Label><Input value={editForm.surname || ""} onChange={(e) => setEditForm({ ...editForm, surname: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
            <div>
              <Label>Class *</Label>
              <Select value={editForm.class_id || ""} onValueChange={(v) => setEditForm({ ...editForm, class_id: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
                <SelectContent>{allowedClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Gender</Label>
                <Select value={editForm.gender || "male"} onValueChange={(v) => setEditForm({ ...editForm, gender: v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>Date of Birth</Label><Input type="date" value={editForm.date_of_birth || ""} onChange={(e) => setEditForm({ ...editForm, date_of_birth: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
            </div>
            <div><Label>Admission Number</Label><Input value={editForm.admission_number || ""} onChange={(e) => setEditForm({ ...editForm, admission_number: e.target.value })} placeholder="e.g. ADM-2025-001" className="mt-1.5 h-10 rounded-xl" /></div>
            {isSeniorSecondaryClass(classes.find((c) => c.id === editForm.class_id)) && (
              <div>
                <Label>Department</Label>
                <Select value={editForm.department || "__none__"} onValueChange={(v) => setEditForm({ ...editForm, department: v === "__none__" ? "" : v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Unassigned</SelectItem>
                    {availableDepartments.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditStudent(null)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => updateMutation.mutate({ id: editStudent.id, data: { full_name: `${editForm.first_name} ${editForm.surname}`.trim(), class_id: editForm.class_id, gender: editForm.gender, date_of_birth: editForm.date_of_birth || undefined, admission_number: editForm.admission_number?.trim() || undefined, department: editForm.department || undefined } })}
              disabled={!editForm.first_name || !editForm.surname || !editForm.class_id || updateMutation.isPending} className="rounded-xl">
              {updateMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Add Student</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>First Name *</Label><Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} placeholder="Jane" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Surname *</Label><Input value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} placeholder="Doe" className="mt-1.5 h-10 rounded-xl" /></div>
            <div>
              <Label>Class *</Label>
              <Select value={form.class_id} onValueChange={(v) => setForm({ ...form, class_id: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
                <SelectContent>{allowedClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Gender</Label>
                <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>Date of Birth</Label><Input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
            </div>
            <div>
              <Label>Admission Number</Label>
              <Input
                value={form.admission_number}
                onChange={(e) => setForm({ ...form, admission_number: e.target.value })}
                placeholder={admSuggestion?.prefixes?.[0]?.next || "e.g. ADM-2026-001"}
                className="mt-1.5 h-10 rounded-none font-mono"
              />
              {admSuggestion?.has_clear_pattern && admSuggestion?.suggested ? (
                <p className="text-[11px] text-muted-foreground mt-1">
                  Suggested next for <span className="font-mono font-semibold text-primary">{admSuggestion.suggested_prefix}</span> (editable)
                </p>
              ) : admSuggestion?.prefixes?.length > 0 ? (
                <p className="text-[11px] text-muted-foreground mt-1">
                  Choose a prefix below or enter one manually
                </p>
              ) : null}
              {admSuggestion?.prefixes?.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {admSuggestion.prefixes.slice(0, 4).map((p) => {
                    const selected = (form.admission_number || "").trim().toLowerCase() === p.next.toLowerCase();
                    return (
                      <button
                        key={p.prefix}
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, admission_number: p.next }));
                          setAutoSuggestedAdm(p.next);
                        }}
                        className={`px-2 py-0.5 text-[11px] font-mono font-semibold border rounded-none transition-colors ${
                          selected
                            ? "border-[#0A52D4] bg-[#DBE1FF] text-[#1B2E5F]"
                            : "border-[#C3C6D7] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4]"
                        }`}
                      >
                        {p.next}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            {isSeniorSecondaryClass(classes.find((c) => c.id === form.class_id)) && (
              <div>
                <Label>Department</Label>
                <Select value={form.department || "__none__"} onValueChange={(v) => setForm({ ...form, department: v === "__none__" ? "" : v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Unassigned</SelectItem>
                    {availableDepartments.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.first_name || !form.surname || !form.class_id || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Adding..." : "Add Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}