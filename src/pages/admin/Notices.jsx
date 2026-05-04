import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Megaphone, Trash2 } from "lucide-react";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { toast } from "sonner";
import { format } from "date-fns";

export default function AdminNotices() {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState({ title: "", content: "", priority: "medium", target_audience: "all" });
  const [schoolId, setSchoolId] = useState(null);
  const qc = useQueryClient();

  useEffect(() => {
    base44.auth.me().then((user) => {
      if (user?.school_id) setSchoolId(user.school_id);
      else {
        base44.entities.School.filter({ admin_user_id: user.id }).then((schools) => {
          if (schools[0]) setSchoolId(schools[0].id);
        });
      }
    });
  }, []);

  const { data: notices = [] } = useQuery({
    queryKey: ["notices", schoolId],
    queryFn: () => schoolId ? base44.entities.Notice.filter({ school_id: schoolId }, "-created_date") : [],
    enabled: !!schoolId,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Notice.create({ ...data, school_id: schoolId }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notices"] }); setOpen(false); setForm({ title: "", content: "", priority: "medium", target_audience: "all" }); toast.success("Notice published"); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Notice.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notices"] }); toast.success("Notice deleted"); },
  });

  const priorityColors = { low: "bg-secondary text-secondary-foreground", medium: "bg-amber-50 text-amber-600", high: "bg-red-50 text-red-600" };

  return (
    <div>
      <PageHeader title="Notices" description="School announcements"
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />New Notice</Button>}
      />

      {notices.length === 0 ? (
        <EmptyState icon={Megaphone} title="No notices" description="Publish your first school notice" actionLabel="Create Notice" onAction={() => setOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {notices.map((n) => (
            <Card key={n.id} className="p-6 border-0 shadow-sm group">
              <div className="flex items-start justify-between mb-3">
                <div className="flex gap-2">
                  <Badge className={priorityColors[n.priority]}>{n.priority}</Badge>
                  <Badge variant="secondary" className="capitalize">{n.target_audience}</Badge>
                </div>
                <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(n.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <h3 className="font-semibold text-lg">{n.title}</h3>
              <p className="text-sm text-muted-foreground mt-2 line-clamp-3">{n.content}</p>
              <p className="text-xs text-muted-foreground mt-4">{n.created_date ? format(new Date(n.created_date), "MMM d, yyyy") : ""}</p>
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>New Notice</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Title</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Notice title" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Content</Label><Textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="Write your announcement..." className="mt-1.5 rounded-xl min-h-[100px]" /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="high">High</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>Audience</Label>
                <Select value={form.target_audience} onValueChange={(v) => setForm({ ...form, target_audience: v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Everyone</SelectItem><SelectItem value="teachers">Teachers</SelectItem><SelectItem value="parents">Parents</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.title || !form.content || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Publishing..." : "Publish Notice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}