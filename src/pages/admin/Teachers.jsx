import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, Trash2, UserPlus, Key } from "lucide-react";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";
import { Link } from "react-router-dom";

export default function Teachers() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", subject: "", phone: "" });
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(null);

  const { data: teachers = [], isLoading } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () => school ? base44.entities.Teacher.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Teacher.create({ ...data, school_id: school.id, status: "active" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["teachers"] }); setOpen(false); resetForm(); toast.success("Teacher added"); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Teacher.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["teachers"] }); toast.success("Teacher removed"); },
  });

  const resetForm = () => setForm({ full_name: "", email: "", subject: "", phone: "" });
  const getAssignedClass = (teacherId) => classes.find((c) => c.teacher_id === teacherId)?.name || "—";

  const columns = [
    {
      key: "full_name", label: "Name",
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
            {row.full_name?.charAt(0)}
          </div>
          <span className="font-medium">{row.full_name}</span>
        </div>
      ),
    },
    { key: "email", label: "Email" },
    { key: "subject", label: "Subject", render: (row) => row.subject || "—" },
    { key: "class", label: "Assigned Class", render: (row) => <Badge variant="secondary">{getAssignedClass(row.id)}</Badge> },
    { key: "status", label: "Status", render: (row) => <Badge className={row.status === "inactive" ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"}>{row.status || "active"}</Badge> },
    {
      key: "actions", label: "",
      render: (row) => (
        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); setConfirmDelete(row.id); }}>
          <Trash2 className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader
        title="Teachers"
        description={`Teaching staff at ${school?.name || "your school"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild className="rounded-xl">
              <Link to="/admin/invite-codes"><Key className="h-4 w-4 mr-2" />Invite Codes</Link>
            </Button>
            <Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Add Teacher</Button>
          </div>
        }
      />
      <DataTable columns={columns} data={teachers} isLoading={isLoading} emptyMessage="No teachers yet. Use invite codes to let teachers register themselves." />
      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-full max-w-[95vw] sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />Add Teacher Manually</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Full Name</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="John Smith" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Email</Label><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="john@school.com" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Subject</Label><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Mathematics" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+1 234 567 890" className="mt-1.5 h-10 rounded-xl" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.full_name || !form.email || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Adding..." : "Add Teacher"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}