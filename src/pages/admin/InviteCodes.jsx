import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import PageSkeleton from "@/components/shared/PageSkeleton";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { Plus, Copy, Trash2, RefreshCw, Key, Link2, Ban, Clock, CheckCircle2, AlertCircle, Lock } from "@/lib/icons";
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

const DURATION_OPTIONS = [
  { hours: 24, label: "24 hours", desc: "Best for same-day onboarding" },
  { hours: 168, label: "7 days", desc: "Recommended default" },
  { hours: 720, label: "30 days", desc: "For longer recruitment windows" },
];

function generateCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = (n) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `${part(4)}-${part(4)}`;
}

function getInviteStatus(inv) {
  if (inv.used) return "used";
  if (inv.revoked) return "revoked";
  if (inv.expires_at) {
    const ts = Date.parse(inv.expires_at);
    if (!Number.isNaN(ts) && ts <= Date.now()) return "expired";
  }
  if (inv.expiry_date) {
    if (new Date(inv.expiry_date + "T23:59:59") < new Date()) return "expired";
  }
  return "active";
}

function formatDateTime(iso) {
  if (!iso) return "";
  try {
    return format(new Date(iso), "MMM d, yyyy 'at' h:mm a");
  } catch {
    return String(iso);
  }
}

function buildRegistrationUrl(token) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.com";
  return `${origin}/teacher-register?invite=${encodeURIComponent(token)}`;
}

export default function InviteCodes() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const canTempInviteLink = canUse("tempTeacherInviteLinks");
  const [showLinkUpgrade, setShowLinkUpgrade] = useState(false);
  const { user } = useAuth();
  const qc = useQueryClient();

  // Manual code state
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [label, setLabel] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [generated, setGenerated] = useState(generateCode());

  // Temporary registration link state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkDurationHours, setLinkDurationHours] = useState(168);
  const [linkTeacherName, setLinkTeacherName] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [confirmRevokeLink, setConfirmRevokeLink] = useState(null);

  const { data: allInvites = [], isLoading } = useQuery({
    queryKey: ["invite-codes", school?.id],
    queryFn: () =>
      school
        ? base44.entities.InvitationCode.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r?.items || []
          )
        : [],
    enabled: !!school,
  });

  const { manualCodes, tempLinks, activeLink, pastLinks } = useMemo(() => {
    const manual = [];
    const links = [];
    for (const inv of allInvites) {
      if (inv.invitation_type === "link") {
        links.push(inv);
      } else {
        manual.push(inv);
      }
    }
    links.sort((a, b) =>
      String(b.created_date || b.expires_at || "").localeCompare(
        String(a.created_date || a.expires_at || "")
      )
    );
    const active = links.find((l) => getInviteStatus(l) === "active") || null;
    const past = links.filter((l) => !active || l.id !== active.id);
    return { manualCodes: manual, tempLinks: links, activeLink: active, pastLinks: past };
  }, [allInvites]);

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
    onError: (err) => toast.error(err?.message || "Could not create invitation code."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = allInvites.find((c) => c.id === id);
      if (!record) throw new Error("Code not found");
      await archiveAndDelete("InvitationCode", record, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invite-codes"] });
      toast.success("Code moved to Recycle Bin");
    },
  });

  const generateLinkMutation = useMutation({
    mutationFn: async () => {
      const res = await base44.functions.invoke("manageTeacherInviteLink", {
        action: "generate",
        school_id: school.id,
        duration_hours: linkDurationHours,
        teacher_name: linkTeacherName.trim() || undefined,
        label: linkLabel.trim() || undefined,
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["invite-codes"] });
      setLinkModalOpen(false);
      setLinkTeacherName("");
      setLinkLabel("");
      const revokedPrev = data?.revoked_previous_count || 0;
      toast.success(
        revokedPrev > 0
          ? "New teacher registration link generated (previous unused link revoked)"
          : "Teacher registration link generated"
      );
    },
    onError: (err) =>
      toast.error(
        err?.response?.data?.error || err?.message || "Could not generate registration link."
      ),
  });

  const revokeLinkMutation = useMutation({
    mutationFn: async (invitationId) => {
      const res = await base44.functions.invoke("manageTeacherInviteLink", {
        action: "revoke",
        school_id: school.id,
        invitation_id: invitationId,
      });
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invite-codes"] });
      setConfirmRevokeLink(null);
      toast.success("Teacher registration link revoked");
    },
    onError: (err) =>
      toast.error(err?.response?.data?.error || err?.message || "Could not revoke link."),
  });

  const handleCreate = () => {
    if (!school) return;
    createMutation.mutate({
      code: generated,
      school_id: school.id,
      school_username: school.username,
      role: "teacher",
      invitation_type: "code",
      teacher_name: teacherName.trim() || undefined,
      expiry_date: expiryDate || undefined,
      label: label.trim() || undefined,
      used: false,
      revoked: false,
    });
  };

  const copyText = (text, labelMsg) => {
    navigator.clipboard.writeText(text);
    toast.success(labelMsg);
  };

  if (schoolLoading)
    return <PageSkeleton variant="plain" rows={4} label="Loading invite codes" />;

  const activeLinkUrl = activeLink ? buildRegistrationUrl(activeLink.code) : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invitation Codes"
        description="Invite teachers to your school with a temporary registration link or manual invitation codes"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => {
                if (!canTempInviteLink) {
                  setShowLinkUpgrade(true);
                  return;
                }
                setLinkDurationHours(168);
                setLinkTeacherName("");
                setLinkLabel("");
                setLinkModalOpen(true);
              }}
              className="rounded-xl"
            >
              {canTempInviteLink ? <Link2 className="h-4 w-4 mr-2" /> : <Lock className="h-4 w-4 mr-2" />}
              Generate teacher invite link
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setGenerated(generateCode());
                setOpen(true);
              }}
              className="rounded-xl"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create Code
            </Button>
          </div>
        }
      />

      {/* Temporary Teacher Registration Link Section */}
      <Card className="p-5 border shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold">Temporary Teacher Registration Link</h2>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Share a one-time registration link that opens teacher signup with your school already
              verified. Generating a new link automatically revokes the previous unused link.
            </p>
          </div>
          {activeLink && (
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">Active</Badge>
          )}
        </div>

        {activeLink ? (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <code className="flex-1 text-xs font-mono bg-background border border-border rounded-lg px-3 py-2.5 break-all select-all">
                {activeLinkUrl}
              </code>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={() => copyText(activeLinkUrl, "Registration link copied")}
                  className="rounded-lg"
                >
                  <Copy className="h-3.5 w-3.5 mr-1.5" />
                  Copy link
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmRevokeLink(activeLink)}
                  className="rounded-lg text-destructive hover:text-destructive border-destructive/30 hover:bg-destructive/10"
                >
                  <Ban className="h-3.5 w-3.5 mr-1.5" />
                  Revoke
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Expires: <strong className="text-foreground">{formatDateTime(activeLink.expires_at)}</strong>
                {activeLink.expires_at && (
                  <span>({formatDistanceToNow(new Date(activeLink.expires_at), { addSuffix: true })})</span>
                )}
              </span>
              {activeLink.teacher_name && (
                <span>
                  Pre-filled for: <strong className="text-foreground">{activeLink.teacher_name}</strong>
                </span>
              )}
              {activeLink.label && <span>Note: {activeLink.label}</span>}
              <span>Single-use</span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/20">
            <div className="text-sm text-muted-foreground">
              No active temporary registration link. Generate one to share with a teacher.
            </div>
            <Button
              size="sm"
              onClick={() => {
                setLinkDurationHours(168);
                setLinkTeacherName("");
                setLinkLabel("");
                setLinkModalOpen(true);
              }}
              className="rounded-lg shrink-0"
            >
              <Link2 className="h-3.5 w-3.5 mr-1.5" />
              Generate teacher invite link
            </Button>
          </div>
        )}

        {/* Recent / Past Temporary Links History */}
        {pastLinks.length > 0 && (
          <div className="pt-2 border-t border-border space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Previous temporary links ({pastLinks.length})
            </p>
            <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
              {pastLinks.slice(0, 6).map((lnk) => {
                const status = getInviteStatus(lnk);
                const badgeCls =
                  status === "used"
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : status === "revoked"
                    ? "bg-red-50 text-red-700 border-red-200"
                    : "bg-amber-50 text-amber-800 border-amber-200";
                const statusLabel =
                  status === "used" ? "Used" : status === "revoked" ? "Revoked" : "Expired";
                return (
                  <div
                    key={lnk.id}
                    className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-background"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge className={badgeCls}>{statusLabel}</Badge>
                      <span className="font-mono text-muted-foreground">
                        …{String(lnk.code || "").slice(-8)}
                      </span>
                      {lnk.teacher_name && (
                        <span className="font-medium text-foreground truncate">
                          {lnk.teacher_name}
                        </span>
                      )}
                      {lnk.label && (
                        <span className="text-muted-foreground truncate">({lnk.label})</span>
                      )}
                    </div>
                    <div className="text-muted-foreground">
                      {status === "used" && (
                        <span>
                          Used{lnk.used_by_email ? ` by ${lnk.used_by_email}` : ""}
                          {lnk.used_at ? ` · ${formatDateTime(lnk.used_at)}` : ""}
                        </span>
                      )}
                      {status === "revoked" && (
                        <span>
                          Revoked{lnk.revoked_by ? ` by ${lnk.revoked_by}` : ""}
                          {lnk.revoked_at ? ` · ${formatDateTime(lnk.revoked_at)}` : ""}
                        </span>
                      )}
                      {status === "expired" && (
                        <span>Expired {formatDateTime(lnk.expires_at)}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      {school && (
        <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 flex flex-wrap items-center gap-3">
          <Key className="h-4 w-4 text-primary" />
          <span className="text-sm text-muted-foreground">
            Your school username (for manual invitation codes):
          </span>
          <code className="font-mono font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
            {school.username}
          </code>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => copyText(school.username, "Username copied")}
          >
            <Copy className="h-3 w-3 mr-1" />
            Copy
          </Button>
        </div>
      )}

      {/* Manual Invitation Codes Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Manual Invitation Codes</h2>
          <span className="text-xs text-muted-foreground">
            {manualCodes.length} {manualCodes.length === 1 ? "code" : "codes"}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
          </div>
        ) : manualCodes.length === 0 ? (
          <EmptyState
            icon={Key}
            title="No manual codes yet"
            description="Create manual invitation codes or use a temporary registration link above"
            actionLabel="Create code"
            onAction={() => {
              setGenerated(generateCode());
              setOpen(true);
            }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {manualCodes.map((c) => {
              const status = getInviteStatus(c);
              const badgeCls =
                status === "active"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : status === "expired"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : status === "revoked"
                  ? "bg-red-50 text-red-700 border-red-200"
                  : "bg-muted text-muted-foreground";
              const statusLabel =
                status === "active"
                  ? "Active"
                  : status === "expired"
                  ? "Expired"
                  : status === "revoked"
                  ? "Revoked"
                  : "Used";
              return (
                <Card
                  key={c.id}
                  className={`p-5 border shadow-sm ${status !== "active" ? "opacity-65" : ""}`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <Badge className={badgeCls}>{statusLabel}</Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setConfirmDelete(c.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <code className="font-mono font-bold text-lg tracking-widest">{c.code}</code>
                    {status === "active" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => copyText(c.code, "Code copied")}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  {c.teacher_name && (
                    <p className="text-xs font-medium text-foreground">{c.teacher_name}</p>
                  )}
                  {c.label && <p className="text-xs text-muted-foreground">{c.label}</p>}
                  {c.expiry_date && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {status === "expired" ? "Expired:" : "Expires:"} {c.expiry_date}
                    </p>
                  )}
                  {c.used && c.used_by_email && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Used by: {c.used_by_email}
                    </p>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete manual code confirmation */}
      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => {
          if (!o) setConfirmDelete(null);
        }}
        onConfirm={() => {
          deleteMutation.mutate(confirmDelete);
          setConfirmDelete(null);
        }}
        loading={deleteMutation.isPending}
      />

      {/* Revoke active link confirmation */}
      <ConfirmDeleteDialog
        open={!!confirmRevokeLink}
        onOpenChange={(o) => {
          if (!o) setConfirmRevokeLink(null);
        }}
        title="Revoke teacher registration link?"
        description="Teachers who open this link will no longer be able to verify or register with it. Manual invitation codes are unaffected."
        confirmLabel="Revoke link"
        onConfirm={() => {
          if (confirmRevokeLink?.id) revokeLinkMutation.mutate(confirmRevokeLink.id);
        }}
        loading={revokeLinkMutation.isPending}
      />

      {/* Generate Temporary Registration Link Modal */}
      <Dialog open={linkModalOpen} onOpenChange={setLinkModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-primary" />
              Generate teacher invite link
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {activeLink && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Generating a new link will automatically revoke your current unused registration
                  link (expires {formatDateTime(activeLink.expires_at)}). Manual invitation codes
                  will keep working.
                </span>
              </div>
            )}

            <div className="space-y-2">
              <Label>Link validity</Label>
              <div className="grid grid-cols-3 gap-2">
                {DURATION_OPTIONS.map((opt) => {
                  const selected = linkDurationHours === opt.hours;
                  return (
                    <button
                      key={opt.hours}
                      type="button"
                      onClick={() => setLinkDurationHours(opt.hours)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        selected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background hover:bg-muted/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-semibold">{opt.label}</span>
                        {selected && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-tight">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <Label>Teacher name (optional)</Label>
              <Input
                value={linkTeacherName}
                onChange={(e) => setLinkTeacherName(e.target.value)}
                placeholder="e.g. Chidinma Okafor"
                className="mt-1.5 h-10 rounded-xl"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Pre-fills the teacher&apos;s name when they open the link
              </p>
            </div>

            <div>
              <Label>Note / Label (optional)</Label>
              <Input
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="e.g. New Mathematics teacher"
                className="mt-1.5 h-10 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setLinkModalOpen(false)}
              disabled={generateLinkMutation.isPending}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              onClick={() => generateLinkMutation.mutate()}
              disabled={generateLinkMutation.isPending}
              className="rounded-xl"
            >
              {generateLinkMutation.isPending ? "Generating..." : "Generate link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Manual Invitation Code Modal */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Create Invitation Code</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-2">
              <code className="flex-1 font-mono font-bold text-xl tracking-widest text-center p-3 bg-muted rounded-xl">
                {generated}
              </code>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setGenerated(generateCode())}
                title="Regenerate"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
            <div>
              <Label>Teacher name (optional)</Label>
              <Input
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="e.g. John Adewale"
                className="mt-1.5 h-10 rounded-xl"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Pre-fills the teacher&apos;s name during registration
              </p>
            </div>
            <div>
              <Label>Expiry date (optional)</Label>
              <Input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1.5 h-10 rounded-xl"
              />
            </div>
            <div>
              <Label>Label (optional)</Label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. For Mr. Okafor"
                className="mt-1.5 h-10 rounded-xl"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={createMutation.isPending}
              className="rounded-xl"
            >
              {createMutation.isPending ? "Saving..." : "Create code"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UpgradeModal
        open={showLinkUpgrade}
        onClose={() => setShowLinkUpgrade(false)}
        featureKey="tempTeacherInviteLinks"
        currentPlan={subscription?.current_plan}
      />
    </div>
  );
}
