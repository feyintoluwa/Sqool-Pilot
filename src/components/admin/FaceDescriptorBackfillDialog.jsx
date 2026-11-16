import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, ScanFace, CheckCircle2, AlertCircle } from "@/lib/icons";
import { getEmbeddingFromUrl, loadFaceModels } from "@/lib/faceRecognition";
import { resolvePhotoDataUrl } from "@/lib/photoStorage";

// Generates the missing face descriptors from each teacher's approved reference
// photo. The face model runs in this browser, so this dialog does the work and
// the backend only reports who is missing one and stores the result.
export default function FaceDescriptorBackfillDialog({ open, onClose }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, current: "" });
  const [failures, setFailures] = useState([]);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("backfillFaceDescriptors", { action: "status" });
      setStatus(res.data);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Could not check face descriptors. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setStatus(null);
    setFailures([]);
    setProgress({ done: 0, total: 0, current: "" });
    loadStatus();
  }, [open]);

  const generateMissing = async () => {
    const queue = status?.missing || [];
    if (!queue.length) return;

    setRunning(true);
    setFailures([]);
    setProgress({ done: 0, total: queue.length, current: "" });

    try {
      await loadFaceModels();
    } catch {
      toast.error("The face model could not load on this device. Check your connection and try again.");
      setRunning(false);
      return;
    }

    const failed = [];
    for (const teacher of queue) {
      setProgress((p) => ({ ...p, current: teacher.full_name }));
      try {
        const photoData = await resolvePhotoDataUrl(teacher.reference_photo_url);
        if (!photoData) {
          failed.push({ name: teacher.full_name, reason: "The photo could not be opened" });
          setProgress((p) => ({ ...p, done: p.done + 1 }));
          continue;
        }
        const embedding = await getEmbeddingFromUrl(photoData);
        if (!embedding) {
          failed.push({ name: teacher.full_name, reason: "No face found in the reference photo" });
        } else {
          await base44.functions.invoke("backfillFaceDescriptors", {
            action: "save_generated",
            teacher_id: teacher.id,
            embedding,
          });
        }
      } catch (err) {
        failed.push({
          name: teacher.full_name,
          reason: err?.response?.data?.error || err?.message || "Could not process this photo",
        });
      }
      setProgress((p) => ({ ...p, done: p.done + 1 }));
    }

    setFailures(failed);
    setProgress((p) => ({ ...p, current: "" }));
    setRunning(false);
    await loadStatus();

    if (failed.length === 0) {
      toast.success("Every teacher with an approved photo now has a face descriptor.");
    } else {
      toast.warning(`${failed.length} teacher(s) still need a new reference photo.`);
    }
  };

  const missingCount = status?.missing?.length || 0;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !running) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ScanFace className="h-5 w-5" />Face descriptors</DialogTitle>
          <DialogDescription>
            Clock-in verification needs a face descriptor derived from each teacher's approved reference photo. Generate the missing ones here — this also rebuilds any older descriptor that was created before the school approved the photo.
          </DialogDescription>
        </DialogHeader>

        {loading && !status ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />Checking your teachers…
          </div>
        ) : status ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-surface-sunken">
              <div className="px-3 py-2.5">
                <p className="text-xs text-muted-foreground">Ready</p>
                <p className="text-lg font-semibold font-mono">{status.covered}</p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-xs text-muted-foreground">Needs setup</p>
                <p className="text-lg font-semibold font-mono">{missingCount}</p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-xs text-muted-foreground">No photo</p>
                <p className="text-lg font-semibold font-mono">{status.withoutPhoto}</p>
              </div>
            </div>

            {running && (
              <div className="space-y-2">
                <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} />
                <p className="text-xs text-muted-foreground">
                  {progress.current ? `Reading ${progress.current}'s photo…` : "Finishing…"} {progress.done} of {progress.total} done
                </p>
              </div>
            )}

            {!running && missingCount > 0 && (
              <div className="rounded-lg border border-border">
                <p className="px-3 py-2 text-xs font-medium uppercase tracking-wider text-muted-foreground border-b border-border">
                  Awaiting a descriptor
                </p>
                <div className="max-h-44 overflow-y-auto scrollbar-thin divide-y divide-border">
                  {status.missing.map((t) => (
                    <div key={t.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <AlertCircle className="h-3.5 w-3.5 text-warning shrink-0" />
                      {t.full_name}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!running && missingCount === 0 && failures.length === 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-success/5 px-3 py-2.5 text-sm">
                <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                Every teacher with an approved photo has a descriptor.
              </div>
            )}

            {failures.length > 0 && (
              <div className="rounded-lg border border-border">
                <p className="px-3 py-2 text-xs font-medium uppercase tracking-wider text-muted-foreground border-b border-border">
                  Could not be read
                </p>
                <div className="max-h-36 overflow-y-auto scrollbar-thin divide-y divide-border">
                  {failures.map((f) => (
                    <div key={f.name} className="px-3 py-2 text-sm">
                      <span className="font-medium">{f.name}</span>
                      <span className="block text-xs text-muted-foreground">{f.reason}. Ask them to submit a new photo.</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {status.withoutPhoto > 0 && (
              <p className="text-xs text-muted-foreground">
                {status.withoutPhoto} teacher(s) have no approved photo yet. Their descriptor is created when they set up face recognition.
              </p>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={running}>Close</Button>
          <Button onClick={generateMissing} disabled={running || loading || missingCount === 0}>
            {running ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ScanFace className="h-4 w-4 mr-2" />}
            {running ? "Generating…" : `Generate ${missingCount || ""} descriptor${missingCount === 1 ? "" : "s"}`.trim()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}