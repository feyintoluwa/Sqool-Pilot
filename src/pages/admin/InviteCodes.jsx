import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Plus, Copy, Trash2, RefreshCw, Key } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

function generateCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = (n) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `${part(4)}-${part(4)}`;
}

export default function InviteCodes() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [label, setLabel] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [generated, setGenerated] = useState(generateCode());
  const qc = useQueryClient();

  const { data: codes = [], isLoading } = useQuery({
    queryKey: ["invite-codes", school?.id],
    queryFn: () => school ? base44.entities.InvitationCode.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.InvitationCode.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invite-codes"] });
      setOpen(false);
      setLabel("");
      setTeacherName("");
      setExpiryDate("");
      setGenerated(generateCode());
      toast.success("Invitation code created");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = codes.find((c) => c.id === id);
      if (!record) throw new Error("Code not found");
      await archiveAndDelete("InvitationCode", record, user);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["invite-codes"] }); toast.success("Code moved to Recycle Bin"); },
  });

  const handleCreate = () => {
    if (!school) return;
    createMutation.mutate({
      code: generated,
      school_id: school.id,
      school_username: school.username,
      role: "teacher",
      teacher_name: teacherName.trim() || undefined,
      expiry_date: expiryDate || undefined,
      label: label.trim() || undefined,
      used: false,
    });
  };

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    toast.success("Code copied");
  };

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader
        title="Invitation Codes"
        description="Create codes to invite teachers to your school"
        actions={
          <Button onClick={() => { setGenerated(generateCode()); setOpen(true); }} className="rounded-xl">
            <Plus className="h-4 w-4 mr-2" />Create Code
          </Button>
        }
      />

      {school && (
        <div className="mb-6 p-4 rounded-xl bg-primary/5 border border-primary/20 flex flex-wrap items-center gap-3">
          <Key className="h-4 w-4 text-primary" />
          <span className="text-sm text-muted-foreground">Your school username (share with teachers):</span>
          <code className="font-mono font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">{school.username}</code>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { navigator.clipboard.writeText(school.username); toast.success("Username copied"); }}>
            <Copy className="h-3 w-3 mr-1" />Copy
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center h-32"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>
      ) : codes.length === 0 ? (
        <EmptyState icon={Key} title="No codes yet" description="Create invitation codes to allow teachers to register" actionLabel="Create code" onAction={() => { setGenerated(generateCode()); setOpen(true); }} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {codes.map((c) => (
            <Card key={c.id} className={`p-5 border shadow-sm ${c.used ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between mb-3">
                <Badge className={c.used ? "bg-muted text-muted-foreground" : "bg-emerald-50 text-emerald-700 border-emerald-200"}>
                  {c.used ? "Used" : "Active"}
                </Badge>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(c.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <code className="font-mono font-bold text-lg tracking-widest">{c.code}</code>
                {!c.used && (
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copyCode(c.code)}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              {c.label && <p className="text-xs text-muted-foreground">{c.label}</p>}
              {c.used && c.used_by_email && <p className="text-xs text-muted-foreground mt-1">Used by: {c.used_by_email}</p>}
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
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Create Invitation Code</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-2">
              <code className="flex-1 font-mono font-bold text-xl tracking-widest text-center p-3 bg-muted rounded-xl">{generated}</code>
              <Button variant="outline" size="icon" onClick={() => setGenerated(generateCode())} title="Regenerate">
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
            <div>
              <Label>Teacher name (optional)</Label>
              <Input value={teacherName} onChange={(e) => setTeacherName(e.target.value)} placeholder="e.g. John Adewale" className="mt-1.5 h-10 rounded-xl" />
              <p className="text-xs text-muted-foreground mt-1">Pre-fills the teacher's name during registration</p>
            </div>
            <div>
              <Label>Expiry date (optional)</Label>
              <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="mt-1.5 h-10 rounded-xl" />
            </div>
            <div>
              <Label>Label (optional)</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. For Mr. Okafor" className="mt-1.5 h-10 rounded-xl" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleCreate} disabled={createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Saving..." : "Create code"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}