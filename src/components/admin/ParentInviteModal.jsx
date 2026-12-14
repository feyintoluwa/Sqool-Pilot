import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Copy, Check, Share2, KeyRound, ExternalLink } from "@/lib/icons";
import { toast } from "sonner";

export default function ParentInviteModal({ open, onClose, student, schoolId }) {
  const [loading, setLoading] = useState(false);
  const [invite, setInvite] = useState(null);
  const [copiedField, setCopiedField] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setInvite(null);
      setError("");
      setCopiedField("");
      return;
    }
    if (!student?.id || !schoolId) return;

    let cancelled = false;
    const generate = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await base44.functions.invoke("generateParentInvite", {
          school_id: schoolId,
          student_id: student.id,
          origin: window.location.origin,
        });
        const data = res?.data || res;
        if (cancelled) return;
        if (data?.error) {
          setError(data.error);
        } else if (Array.isArray(data?.invites) && data.invites[0]) {
          setInvite(data.invites[0]);
        } else {
          setError("Could not generate an invite code.");
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || "Failed to generate invite code.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    generate();
    return () => {
      cancelled = true;
    };
  }, [open, student?.id, schoolId]);

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      toast.success(`${label} copied to clipboard`);
      setTimeout(() => setCopiedField(""), 2000);
    } catch {
      toast.error("Could not copy automatically.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-w-md rounded-none border-[#C3C6D7] dark:border-[#434654]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <KeyRound className="h-4 w-4 text-[#0A52D4]" />
            Parent Portal Invite
          </DialogTitle>
          <DialogDescription className="text-xs">
            Single-use invite link &amp; code for {student?.full_name || "this student"} (valid for 14 days).
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-[#0A52D4]" />
            <span>Generating secure invite code...</span>
          </div>
        ) : error ? (
          <div className="p-3 border border-destructive/40 bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        ) : invite ? (
          <div className="space-y-4 pt-1">
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] p-4 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  INVITE CODE
                </span>
                <span
                  className="text-xl font-bold tracking-[0.14em] text-[#0A52D4]"
                  style={{ fontFamily: "'Spline Sans Mono', monospace" }}
                >
                  {invite.code}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-none"
                onClick={() => copyText(invite.code, "Invite code")}
              >
                {copiedField === "Invite code" ? (
                  <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5 mr-1.5" />
                )}
                Copy code
              </Button>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                DIRECT REGISTRATION LINK
              </span>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={invite.invite_url}
                  className="flex-1 text-xs border border-[#C3C6D7] dark:border-[#434654] bg-muted/40 px-2.5 py-2 font-mono truncate focus:outline-none rounded-none"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-none shrink-0"
                  onClick={() => copyText(invite.invite_url, "Invite link")}
                >
                  {copiedField === "Invite link" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                When the parent opens this link and creates their account, {student?.full_name} is linked automatically — no manual approval needed.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <a
                href={invite.whatsapp_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#128C7E] hover:bg-[#075E54] text-white text-xs font-semibold rounded-none transition-colors"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share via WhatsApp
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>
              <Button
                type="button"
                variant="outline"
                className="rounded-none"
                onClick={onClose}
              >
                Done
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
