import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, Megaphone, Trash2 } from "@/lib/icons";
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
import PullToRefresh from "@/components/shared/PullToRefresh";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import { format } from "date-fns";

export default function AdminNotices() {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState({
    title: "",
    content: "",
    priority: "medium",
    target_audience: "all",
    target_level: "all",
  });
  const { school } = useSchoolContext();
  const isMultiLevel = school?.school_type === "nursery_primary_secondary";
  const { user } = useAuth();
  const schoolId = school?.id;
  const qc = useQueryClient();

  const { data: notices = [] } = useQuery({
    queryKey: ["notices", schoolId],
    queryFn: () => schoolId ? base44.entities.Notice.filter({ school_id: schoolId }, "-created_date") : [],
    enabled: !!schoolId,
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      const notice = await base44.entities.Notice.create({
        ...data,
        target_level: data.target_level || "all",
        school_id: schoolId,
      });
      // Create notifications for the target audience & level
      const audience = data.target_audience; // "all", "teachers", "parents"
      const targetLevel = data.target_level || "all"; // "all", "primary", "secondary"
      const roles = audience === "all" ? ["teacher", "parent"] : audience === "teachers" ? ["teacher"] : ["parent"];
      const needLevelFilter = targetLevel === "primary" || targetLevel === "secondary";
      const [teachersRaw, linksRaw, classesRaw, studentsRaw] = await Promise.all([
        base44.entities.Teacher.filter({ school_id: schoolId }),
        audience !== "teachers" ? base44.entities.ParentStudentLink.filter({ school_id: schoolId }) : Promise.resolve([]),
        needLevelFilter ? base44.entities.Class.filter({ school_id: schoolId }) : Promise.resolve([]),
        needLevelFilter && audience !== "teachers" ? base44.entities.Student.filter({ school_id: schoolId }) : Promise.resolve([]),
      ]);
      const teachers = Array.isArray(teachersRaw) ? teachersRaw : teachersRaw?.items || [];
      const links = Array.isArray(linksRaw) ? linksRaw : linksRaw?.items || [];
      const classesList = Array.isArray(classesRaw) ? classesRaw : classesRaw?.items || [];
      const studentsList = Array.isArray(studentsRaw) ? studentsRaw : studentsRaw?.items || [];

      const matchingClassIds = needLevelFilter
        ? new Set(classesList.filter((c) => c.level === targetLevel).map((c) => c.id))
        : null;
      const matchingStudentIds = needLevelFilter
        ? new Set(studentsList.filter((s) => matchingClassIds.has(s.class_id)).map((s) => s.id))
        : null;

      const recipients = [];
      if (roles.includes("teacher")) {
        teachers.forEach((t) => {
          if (!t.email) return;
          if (needLevelFilter && t.level && t.level !== "both" && t.level !== targetLevel) return;
          recipients.push({ email: t.email, role: "teacher" });
        });
      }
      if (roles.includes("parent")) {
        const filteredLinks = needLevelFilter
          ? links.filter((l) => matchingStudentIds.has(l.student_id))
          : links;
        const uniqueEmails = [...new Set(filteredLinks.map((l) => l.parent_email).filter(Boolean))];
        uniqueEmails.forEach((email) => recipients.push({ email, role: "parent" }));
      }
      await Promise.all(recipients.map((r) =>
        base44.entities.Notification.create({
          school_id: schoolId,
          recipient_email: r.email,
          recipient_role: r.role,
          type: "notice",
          title: data.title,
          message: data.content?.slice(0, 120),
          ref_id: notice.id,
          link: `/${r.role}/notices`,
          is_read: false,
        })
      ));
      return notice;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notices"] });
      setOpen(false);
      setForm({ title: "", content: "", priority: "medium", target_audience: "all", target_level: "all" });
      toast.success("Notice published");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = notices.find((n) => n.id === id);
      if (!record) throw new Error("Notice not found");
      await archiveAndDelete("Notice", record, user);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notices"] }); toast.success("Notice moved to Recycle Bin"); },
  });

  const priorityColors = { low: "bg-secondary text-secondary-foreground", medium: "bg-warning/10 text-warning", high: "bg-destructive/10 text-destructive" };

  return (
    <PullToRefresh onRefresh={() => qc.invalidateQueries({ queryKey: ["notices"] })}>
    <div>
      <PageHeader title="Notices" description="School announcements"
        actions={<Button onClick={() => setOpen(true)} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />New notice</Button>}
      />

      {notices.length === 0 ? (
        <EmptyState icon={Megaphone} title="No notices yet" description="Publish your first school notice" actionLabel="Create notice" onAction={() => setOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {notices.map((n) => (
            <Card key={n.id} className="p-6 border shadow-sm group">
              <div className="flex items-start justify-between mb-3">
                <div className="flex flex-wrap gap-2">
                  <Badge className={priorityColors[n.priority]}>{n.priority}</Badge>
                  <Badge variant="secondary" className="capitalize">{n.target_audience}</Badge>
                  {n.target_level && n.target_level !== "all" && (
                    <Badge variant="outline" className="capitalize border-[#0A52D4]/40 text-[#0A52D4]">
                      {n.target_level}
                    </Badge>
                  )}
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
          <DialogHeader><DialogTitle>New notice</DialogTitle></DialogHeader>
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
            {isMultiLevel && (
              <div>
                <Label>Campus / Level</Label>
                <Select value={form.target_level} onValueChange={(v) => setForm({ ...form, target_level: v })}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Levels (Primary &amp; Secondary)</SelectItem>
                    <SelectItem value="primary">Primary Only</SelectItem>
                    <SelectItem value="secondary">Secondary Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} loading={createMutation.isPending} disabled={!form.title || !form.content} className="rounded-xl">
              {createMutation.isPending ? "Publishing..." : "Publish notice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </PullToRefresh>
  );
}