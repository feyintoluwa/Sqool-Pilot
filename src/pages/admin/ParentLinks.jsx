import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Users, Search, Link2 } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import EmptyState from "@/components/shared/EmptyState";
import ParentFeedbackInbox from "@/components/admin/ParentFeedbackInbox";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

export default function ParentLinks() {
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ parent_email: "", student_id: "", relationship: "Guardian" });

  const { data: links = [], isLoading } = useQuery({
    queryKey: ["parent-links", school?.id],
    queryFn: () => base44.entities.ParentStudentLink.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => base44.entities.Student.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      if (!school?.id) throw new Error("School not loaded. Please refresh and try again.");
      if (!data.parent_email || !data.student_id) throw new Error("Please fill in all fields.");

      // Check duplicate by email
      const existing = links.find(
        (l) => l.parent_email === data.parent_email && l.student_id === data.student_id
      );
      if (existing) throw new Error("This parent is already linked to this student.");

      const student = students.find((s) => s.id === data.student_id);

      const link = await base44.entities.ParentStudentLink.create({
        school_id: school.id,
        parent_id: data.parent_email, // used as identifier until parent logs in
        parent_email: data.parent_email,
        student_id: data.student_id,
        student_name: student?.full_name || "",
        relationship: data.relationship,
      });

      // If the parent already has a User account, link the school on their
      // account through the server so the field is never client-written
      try {
        await base44.functions.invoke("claimAppRole", {
          role: "assign_parent",
          email: data.parent_email,
          school_id: school.id,
        });
      } catch (_) {}

      return link;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      setShowDialog(false);
      setForm({ parent_email: "", student_id: "", relationship: "Guardian" });
      toast.success("Parent linked to student successfully.");
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = links.find((l) => l.id === id);
      if (!record) throw new Error("Link not found");
      await archiveAndDelete("ParentStudentLink", record, user);

      // The parent's linked children are rebuilt from the remaining links server-side
      try {
        await base44.functions.invoke("claimAppRole", {
          role: "sync_parent_links",
          email: record.parent_email,
          school_id: school.id,
        });
      } catch (_) {}
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      toast.success("Link moved to Recycle Bin.");
    },
  });

  // A parent who found their child from admission number + date of birth waits
  // here until the school approves the link.
  const reviewMutation = useMutation({
    mutationFn: async ({ link, action }) => {
      const res = await base44.functions.invoke("reviewParentLink", { link_id: link.id, action });
      const data = res.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      toast.success(
        variables.action === "approve"
          ? "Link approved — the parent can now see this child's records."
          : "Request rejected."
      );
    },
    onError: (e) => toast.error(e.message),
  });

  const pendingLinks = links.filter((l) => l.status === "pending");

  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";

  const filtered = links.filter((l) =>
    !search ||
    l.parent_email?.toLowerCase().includes(search.toLowerCase()) ||
    getStudentName(l.student_id).toLowerCase().includes(search.toLowerCase())
  );

  // Group by parent email for display
  const grouped = filtered.reduce((acc, link) => {
    const key = link.parent_email;
    if (!acc[key]) acc[key] = [];
    acc[key].push(link);
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        title="Parent–Student Links"
        description="Link parent accounts to their children within your school"
        actions={
          <Button onClick={() => setShowDialog(true)}>
            <Plus className="h-4 w-4 mr-1.5" /> Link Parent
          </Button>
        }
      />

      <div className="relative max-w-sm mb-5">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by parent email or student..."
          className="pl-9 rounded-xl"
        />
      </div>

      {pendingLinks.length > 0 && (
        <Card className="border border-warning/40 shadow-sm p-5 mb-5">
          <div className="flex items-center gap-2 mb-1">
            <Link2 className="h-4 w-4 text-warning" />
            <h3 className="font-semibold text-sm">
              {pendingLinks.length} link request{pendingLinks.length !== 1 ? "s" : ""} awaiting approval
            </h3>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            These parents matched a child with the admission number and date of birth. Approve only people you know are the child's guardian.
          </p>
          <div className="space-y-2">
            {pendingLinks.map((link) => (
              <div key={link.id} className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 rounded-xl px-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{getStudentName(link.student_id)}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {link.parent_email} · {link.relationship || "Guardian"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    disabled={reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate({ link, action: "approve" })}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate({ link, action: "reject" })}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : Object.keys(grouped).length === 0 ? (
        <EmptyState
          icon={Link2}
          title="No parent links yet"
          description="Link parent accounts to students so parents can view their children's data."
          actionLabel="Link Parent"
          onAction={() => setShowDialog(true)}
        />
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([email, parentLinks]) => (
            <Card key={email} className="border shadow-sm p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary shrink-0">
                  {email.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-sm">{email}</p>
                  <p className="text-xs text-muted-foreground">{parentLinks.length} child{parentLinks.length !== 1 ? "ren" : ""} linked</p>
                </div>
              </div>
              <div className="space-y-2">
                {parentLinks.map((link) => (
                  <div key={link.id} className="flex items-center justify-between bg-muted/40 rounded-xl px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">{getStudentName(link.student_id)}</span>
                      <Badge variant="outline" className="text-xs">{link.relationship}</Badge>
                      {link.status === "pending" && (
                        <Badge variant="outline" className="text-xs border-warning/50 text-warning">Pending</Badge>
                      )}
                      {link.status === "rejected" && (
                        <Badge variant="outline" className="text-xs text-muted-foreground">Rejected</Badge>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setConfirmDelete(link.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ParentFeedbackInbox schoolId={school?.id} />

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
      />

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Link Parent to Student</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Parent Email</Label>
              <Input
                className="mt-1.5"
                placeholder="parent@email.com"
                value={form.parent_email}
                onChange={(e) => setForm((f) => ({ ...f, parent_email: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground mt-1">The parent must have already registered on the platform.</p>
            </div>
            <div>
              <Label>Student</Label>
              <Select value={form.student_id} onValueChange={(v) => setForm((f) => ({ ...f, student_id: v }))}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder="Select student..." /></SelectTrigger>
                <SelectContent>
                  {students.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Relationship</Label>
              <Select value={form.relationship} onValueChange={(v) => setForm((f) => ({ ...f, relationship: v }))}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Father">Father</SelectItem>
                  <SelectItem value="Mother">Mother</SelectItem>
                  <SelectItem value="Guardian">Guardian</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button
              onClick={() => createMutation.mutate(form)}
              disabled={!form.parent_email || !form.student_id || createMutation.isPending || !school}
            >
              {createMutation.isPending ? "Linking…" : "Link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}