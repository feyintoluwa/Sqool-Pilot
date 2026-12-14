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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Users, Search, Link2, KeyRound, Copy, Printer, ExternalLink, Loader2 } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import EmptyState from "@/components/shared/EmptyState";
import ParentFeedbackInbox from "@/components/admin/ParentFeedbackInbox";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

function linkMethodLabel(link) {
  if (link.link_method === "auto_match") return "Auto-matched";
  if (link.link_method === "invite_code") return "Invite code";
  if (link.link_method === "self_claim" || link.claimed_self) return "Self-claim";
  return null;
}

export default function ParentLinks() {
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ parent_email: "", student_id: "", relationship: "Guardian" });

  // Invite generator state
  const [inviteTargetMode, setInviteTargetMode] = useState("student"); // "student" | "class"
  const [inviteStudentId, setInviteStudentId] = useState("");
  const [inviteClassId, setInviteClassId] = useState("");
  const [generatedInvites, setGeneratedInvites] = useState([]);
  const [generatingInvites, setGeneratingInvites] = useState(false);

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

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => base44.entities.ClassRoom.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: inviteCodes = [] } = useQuery({
    queryKey: ["parent-invite-codes", school?.id],
    queryFn: () =>
      base44.entities.ParentInviteCode.filter({ school_id: school.id }, "-created_at", 30).catch(() => []),
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      if (!school?.id) throw new Error("School not loaded. Please refresh and try again.");
      if (!data.parent_email || !data.student_id) throw new Error("Please fill in all fields.");

      const existing = links.find(
        (l) => l.parent_email === data.parent_email && l.student_id === data.student_id
      );
      if (existing) throw new Error("This parent is already linked to this student.");

      const student = students.find((s) => s.id === data.student_id);

      const link = await base44.entities.ParentStudentLink.create({
        school_id: school.id,
        parent_id: data.parent_email,
        parent_email: data.parent_email,
        student_id: data.student_id,
        student_name: student?.full_name || "",
        relationship: data.relationship,
        link_method: "admin",
      });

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

  const handleGenerateInvites = async () => {
    if (!school?.id) return;
    if (inviteTargetMode === "student" && !inviteStudentId) {
      toast.error("Select a student first.");
      return;
    }
    if (inviteTargetMode === "class" && !inviteClassId) {
      toast.error("Select a class first.");
      return;
    }
    setGeneratingInvites(true);
    try {
      const payload = {
        school_id: school.id,
        origin: window.location.origin,
        ...(inviteTargetMode === "student"
          ? { student_id: inviteStudentId }
          : { class_id: inviteClassId }),
      };
      const res = await base44.functions.invoke("generateParentInvite", payload);
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      const list = Array.isArray(data?.invites) ? data.invites : [];
      setGeneratedInvites(list);
      qc.invalidateQueries({ queryKey: ["parent-invite-codes"] });
      toast.success(`Generated ${list.length} parent invite code${list.length !== 1 ? "s" : ""}.`);
    } catch (err) {
      toast.error(err?.message || "Could not generate invite codes.");
    } finally {
      setGeneratingInvites(false);
    }
  };

  const handlePrintSlips = (invitesToPrint) => {
    if (!invitesToPrint?.length) return;
    const schoolName = school?.name || "Sqool Pilot School";
    const cardsHtml = invitesToPrint
      .map(
        (inv) => `
        <div class="slip">
          <div class="slip-header">${schoolName} — Parent Portal Invite</div>
          <div class="student-name">${inv.student_name || "Student"}</div>
          <div class="meta">${[inv.class_name, inv.admission_number].filter(Boolean).join(" · ")}</div>
          <div class="code-box">
            <span class="label">INVITE CODE</span>
            <span class="code">${inv.code}</span>
          </div>
          <div class="url">Register directly: <strong>${inv.invite_url}</strong></div>
          <div class="footer">Single-use code · Valid for 14 days · Sign up or sign in at sqoolpilot.com</div>
        </div>`
      )
      .join("");

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      toast.error("Please allow pop-ups to print invite slips.");
      return;
    }
    win.document.write(`<!DOCTYPE html>
      <html>
        <head>
          <title>Parent Invite Slips — ${schoolName}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 16px; color: #191B23; }
            .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
            .slip { border: 1px dashed #434654; padding: 14px; page-break-inside: avoid; }
            .slip-header { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #0A52D4; margin-bottom: 6px; }
            .student-name { font-size: 15px; font-weight: 700; }
            .meta { font-size: 11px; color: #555; margin-bottom: 10px; }
            .code-box { border: 1px solid #0A52D4; background: #F4F7FC; padding: 8px 10px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
            .code-box .label { font-size: 9px; font-weight: 700; letter-spacing: 0.6px; color: #434654; }
            .code-box .code { font-family: monospace; font-size: 16px; font-weight: 700; letter-spacing: 2px; color: #0A52D4; }
            .url { font-size: 10px; word-break: break-all; margin-bottom: 6px; }
            .footer { font-size: 9px; color: #666; }
            @media print { body { margin: 8mm; } }
          </style>
        </head>
        <body>
          <div class="grid">${cardsHtml}</div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>`);
    win.document.close();
  };

  const pendingLinks = links.filter((l) => l.status === "pending");
  const activeInviteCodes = inviteCodes.filter(
    (c) => !c.used && (!c.expires_at || new Date(c.expires_at).getTime() > Date.now())
  );

  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";

  const filtered = links.filter(
    (l) =>
      !search ||
      l.parent_email?.toLowerCase().includes(search.toLowerCase()) ||
      getStudentName(l.student_id).toLowerCase().includes(search.toLowerCase())
  );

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
        description="Link parent accounts to their children via invite codes, auto-matching, or manual links"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setGeneratedInvites([]);
                setShowInviteDialog(true);
              }}
            >
              <KeyRound className="h-4 w-4 mr-1.5" /> Generate Invite Codes
            </Button>
            <Button onClick={() => setShowDialog(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> Link Parent
            </Button>
          </div>
        }
      />

      <div className="relative max-w-sm mb-5">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by parent email or student..."
          className="pl-9"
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
              <div key={link.id} className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 px-4 py-2.5">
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

      {activeInviteCodes.length > 0 && (
        <Card className="border shadow-sm p-5 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-sm">
                Active Parent Invite Codes ({activeInviteCodes.length})
              </h3>
            </div>
            <span className="text-xs text-muted-foreground">
              Single-use codes waiting for parents to redeem
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {activeInviteCodes.slice(0, 8).map((inv) => {
              const inviteUrl = `${window.location.origin}/parent-register?code=${encodeURIComponent(inv.code)}`;
              return (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 border border-border bg-muted/30 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{inv.student_name || getStudentName(inv.student_id)}</p>
                    <p className="text-xs font-mono text-primary font-semibold">{inv.code}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        navigator.clipboard.writeText(inviteUrl);
                        toast.success("Invite link copied");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5 mr-1" /> Link
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : Object.keys(grouped).length === 0 ? (
        <EmptyState
          icon={Link2}
          title="No parent links yet"
          description="Generate parent invite codes or link parent accounts to students so parents can view their children's data."
          actionLabel="Generate Invite Codes"
          onAction={() => {
            setGeneratedInvites([]);
            setShowInviteDialog(true);
          }}
        />
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([email, parentLinks]) => (
            <Card key={email} className="border shadow-sm p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="h-9 w-9 bg-primary/10 flex items-center justify-center text-sm font-bold text-primary shrink-0">
                  {email.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-sm">{email}</p>
                  <p className="text-xs text-muted-foreground">
                    {parentLinks.length} child{parentLinks.length !== 1 ? "ren" : ""} linked
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                {parentLinks.map((link) => {
                  const methodLabel = linkMethodLabel(link);
                  return (
                    <div key={link.id} className="flex items-center justify-between bg-muted/40 px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">{getStudentName(link.student_id)}</span>
                        <Badge variant="outline" className="text-xs">{link.relationship}</Badge>
                        {methodLabel && (
                          <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                            {methodLabel}
                          </Badge>
                        )}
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
                  );
                })}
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

      {/* Manual Link Parent Dialog */}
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
              <p className="text-xs text-muted-foreground mt-1">
                If the parent hasn't registered yet, they will also be auto-linked when they sign up with this email.
              </p>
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

      {/* Generate Parent Invite Codes Dialog (Single Student or Bulk Class) */}
      <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Generate Parent Invite Codes
            </DialogTitle>
            <DialogDescription className="text-xs">
              Issue single-use, 14-day invite codes &amp; WhatsApp links for instant parent-student linking.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 border border-border">
              <button
                type="button"
                onClick={() => {
                  setInviteTargetMode("student");
                  setGeneratedInvites([]);
                }}
                className={`py-2 text-xs font-semibold uppercase tracking-wide ${
                  inviteTargetMode === "student"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/30 text-muted-foreground hover:bg-muted"
                }`}
              >
                Single Student
              </button>
              <button
                type="button"
                onClick={() => {
                  setInviteTargetMode("class");
                  setGeneratedInvites([]);
                }}
                className={`py-2 text-xs font-semibold uppercase tracking-wide border-l border-border ${
                  inviteTargetMode === "class"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/30 text-muted-foreground hover:bg-muted"
                }`}
              >
                Whole Class (Bulk)
              </button>
            </div>

            {inviteTargetMode === "student" ? (
              <div>
                <Label>Select Student</Label>
                <Select value={inviteStudentId} onValueChange={setInviteStudentId}>
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder="Choose a student..." />
                  </SelectTrigger>
                  <SelectContent>
                    {students.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.full_name} {s.admission_number ? `(${s.admission_number})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div>
                <Label>Select Class</Label>
                <Select value={inviteClassId} onValueChange={setInviteClassId}>
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder="Choose a class..." />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  Generates a unique invite code for every active student in the selected class, ready to print as cut-out slips.
                </p>
              </div>
            )}

            <Button
              type="button"
              onClick={handleGenerateInvites}
              disabled={generatingInvites}
              className="w-full"
            >
              {generatingInvites ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                "Generate Invite Code(s)"
              )}
            </Button>

            {generatedInvites.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-border">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Generated ({generatedInvites.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handlePrintSlips(generatedInvites)}
                  >
                    <Printer className="h-3.5 w-3.5 mr-1.5" /> Print Invite Slips
                  </Button>
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-border border border-border">
                  {generatedInvites.map((inv) => (
                    <div key={inv.code} className="p-3 flex items-center justify-between gap-2 bg-muted/20">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{inv.student_name}</p>
                        <p className="text-xs font-mono font-bold text-primary">{inv.code}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            navigator.clipboard.writeText(inv.invite_url);
                            toast.success(`Link copied for ${inv.student_name}`);
                          }}
                        >
                          <Copy className="h-3 w-3 mr-1" /> Link
                        </Button>
                        <a
                          href={inv.whatsapp_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 h-7 px-2 bg-[#128C7E] hover:bg-[#075E54] text-white text-xs font-medium"
                        >
                          <ExternalLink className="h-3 w-3" /> WhatsApp
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
