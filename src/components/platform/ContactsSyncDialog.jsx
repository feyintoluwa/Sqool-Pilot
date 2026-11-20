import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import Icon from "@/components/ui/icon";
import { AlertCircle, CheckCircle2 } from "@/lib/icons";

function Count({ label, value, tone }) {
  return (
    <div className="px-3 py-2.5 text-center">
      <p className={`font-mono text-lg font-semibold ${tone}`}>{value}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
    </div>
  );
}

/**
 * Saves every registered school into the connected Google Contacts account.
 * Existing contacts are matched through the resource name kept on the school
 * record, so a second run updates them instead of duplicating them.
 */
export default function ContactsSyncDialog({ open, onOpenChange }) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const runSync = async () => {
    setRunning(true);
    setError("");
    setResult(null);
    try {
      const response = await base44.functions.invoke("syncSchoolContacts", {});
      setResult(response.data);
    } catch (failure) {
      setError(failure?.response?.data?.error || failure?.message || "The sync could not be started.");
    } finally {
      setRunning(false);
    }
  };

  const handleOpenChange = (next) => {
    if (running) return;
    if (!next) {
      setResult(null);
      setError("");
    }
    onOpenChange(next);
  };

  const failures = result?.failed || [];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md rounded-none">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Icon name="contacts" className="h-4 w-4 text-primary" />
            Save schools to Google Contacts
          </DialogTitle>
          <DialogDescription className="text-xs">
            Each school is saved as a contact named after the school, with its phone number and admin
            email. Schools already saved are updated, not duplicated.
          </DialogDescription>
        </DialogHeader>

        {result && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 divide-x divide-border border border-border">
              <Count label="Saved" value={result.synced} tone="text-ink" />
              <Count label="Up to date" value={result.unchanged} tone="text-muted-foreground" />
              <Count
                label="Failed"
                value={failures.length}
                tone={failures.length ? "text-destructive" : "text-muted-foreground"}
              />
            </div>

            {result.needs_reconnect && (
              <div className="flex gap-2 border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Google Contacts is connected without permission to create contacts. Reconnect it with
                  write access, then run the sync again.
                </span>
              </div>
            )}

            {!result.needs_reconnect && failures.length > 0 && (
              <div className="border border-border">
                <p className="border-b border-border px-3 py-2 text-[11px] font-medium text-ink">
                  Not saved
                </p>
                <ul className="max-h-32 divide-y divide-border overflow-y-auto scrollbar-thin">
                  {failures.slice(0, 20).map((row) => (
                    <li key={row.school} className="px-3 py-1.5 text-[11px]">
                      <span className="font-medium text-ink">{row.school}</span>
                      <span className="text-muted-foreground"> — {row.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!result.needs_reconnect && failures.length === 0 && (
              <p className="flex items-center gap-1.5 text-[11px] text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {result.synced > 0
                  ? "Every school is in your Google Contacts."
                  : "Every school was already up to date."}
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="flex gap-2 border border-destructive/40 bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-none" onClick={() => handleOpenChange(false)} disabled={running}>
            Close
          </Button>
          <Button className="rounded-none" loading={running} onClick={runSync}>
            {running ? "Saving schools" : result ? "Sync again" : "Sync schools"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}