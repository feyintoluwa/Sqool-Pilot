import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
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

export default function Teachers() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", subject: "", phone: "" });
  const qc = useQueryClient();

  const { data: teachers = [], isLoading } = useQuery({ queryKey: ["teachers"], queryFn: () => base44.entities.Teacher.list() });
  const { data: classes = [] } = useQuery({ queryKey: ["classes"], queryFn: () => base44.entities.Class.list() });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Teacher.create(data),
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
        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(row.id); }}>
          <Trash2 className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Teachers" description="Manage your teaching staff"
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Add Teacher</Button>}
      />
      <DataTable columns={columns} data={teachers} isLoading={isLoading} emptyMessage="No teachers added yet" />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />Add Teacher</DialogTitle></DialogHeader>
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