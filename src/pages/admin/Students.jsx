import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";

export default function Students() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", class_id: "", parent_name: "", parent_email: "", gender: "male", age: "", student_id: "" });
  const qc = useQueryClient();

  const { data: students = [], isLoading } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => school ? base44.entities.Student.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Student.create({ ...data, school_id: school.id, status: "active" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["students"] }); setOpen(false); resetForm(); toast.success("Student added"); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Student.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["students"] }); toast.success("Student removed"); },
  });

  const resetForm = () => setForm({ full_name: "", class_id: "", parent_name: "", parent_email: "", gender: "male", age: "", student_id: "" });
  const getClassName = (classId) => classes.find((c) => c.id === classId)?.name || "—";

  const columns = [
    {
      key: "full_name", label: "Name",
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
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{getClassName(row.class_id)}</Badge> },
    { key: "gender", label: "Gender", render: (row) => <span className="capitalize">{row.gender || "—"}</span> },
    { key: "age", label: "Age", render: (row) => row.age || "—" },
    { key: "parent_name", label: "Parent", render: (row) => row.parent_name || "—" },
    {
      key: "actions", label: "",
      render: (row) => (
        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(row.id); }}>
          <Trash2 className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Students" description={`All students at ${school?.name || "your school"}`}
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Add Student</Button>}
      />
      <DataTable columns={columns} data={students} isLoading={isLoading} emptyMessage="No students enrolled yet" />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />Add Student</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Full Name *</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Jane Doe" className="mt-1.5 h-10 rounded-xl" /></div>
            <div>
              <Label>Class *</Label>
              <Select value={form.class_id} onValueChange={(v) => setForm({ ...form, class_id: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
                <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Gender</Label>
                <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>Age</Label><Input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} placeholder="e.g. 12" className="mt-1.5 h-10 rounded-xl" /></div>
            </div>
            <div><Label>Student ID (optional)</Label><Input value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} placeholder="e.g. STU-001" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Parent Name</Label><Input value={form.parent_name} onChange={(e) => setForm({ ...form, parent_name: e.target.value })} placeholder="Parent name" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Parent Email</Label><Input value={form.parent_email} onChange={(e) => setForm({ ...form, parent_email: e.target.value })} placeholder="parent@email.com" className="mt-1.5 h-10 rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.full_name || !form.class_id || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Adding..." : "Add Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}