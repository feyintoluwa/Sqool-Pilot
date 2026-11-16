import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, Loader2, ScanFace } from "@/lib/icons";
import { toast } from "sonner";
import usePhotoUrls from "@/hooks/usePhotoUrls";
import { getEmbeddingFromUrl, loadFaceModels } from "@/lib/faceRecognition";
import { resolvePhotoDataUrl } from "@/lib/photoStorage";

export default function PendingPhotoApprovals({ teachers }) {
  const qc = useQueryClient();
  const resolvePhoto = usePhotoUrls((teachers || []).map((t) => t.pending_photo_url));

  const reviewMutation = useMutation({
    // The face template is derived here, from the photo being approved, and sent with
    // the approval. A teacher's own browser never supplies the template.
    mutationFn: async ({ teacherId, action, pendingPhotoUrl }) => {
      let embedding = null;
      let photoUnreadable = false;
      if (action === "approve") {
        try {
          await loadFaceModels();
          const photoData = await resolvePhotoDataUrl(pendingPhotoUrl);
          if (!photoData) photoUnreadable = true;
          else embedding = await getEmbeddingFromUrl(photoData);
        } catch {
          photoUnreadable = true;
        }
      }
      const res = await base44.functions.invoke("reviewTeacherPhoto", {
        teacher_id: teacherId,
        action,
        ...(embedding ? { embedding } : {}),
      });
      return { ...res.data, photo_unreadable: photoUnreadable };
    },
    onSuccess: (data, vars) => {
      if (vars.action !== "approve") {
        toast.success("Photo rejected");
      } else if (data?.photo_unreadable) {
        toast.warning("The photo could not be opened, so no face was read from it. Ask the teacher to upload it again.");
      } else if (data?.descriptor) {
        toast.success("Photo approved and face recognition set up");
      } else {
        toast.warning("Photo approved, but no face could be read from it. Ask the teacher for a clearer photo, then generate it from Face descriptors on the Teachers page.");
      }
      qc.invalidateQueries({ queryKey: ["pending-photo-approvals"] });
      qc.invalidateQueries({ queryKey: ["teachers"] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.error || "Failed to review photo");
    },
  });

  if (!teachers || teachers.length === 0) return null;

  return (
    <Card className="border-0 shadow-sm overflow-hidden mb-6">
      <div className="p-4 border-b border-border flex items-center gap-2">
        <ScanFace className="h-5 w-5 text-primary" />
        <h3 className="font-semibold">Pending Photo Approvals</h3>
        <Badge className="ml-auto bg-warning/10 text-warning border-warning/20">{teachers.length}</Badge>
      </div>
      <div className="divide-y divide-border">
        {teachers.map((t) => (
          <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {resolvePhoto(t.pending_photo_url) ? (
                <img
                  src={resolvePhoto(t.pending_photo_url)}
                  alt={t.full_name}
                  className="h-16 w-16 rounded-xl object-cover border border-border shrink-0"
                />
              ) : (
                <div className="h-16 w-16 rounded-xl bg-muted flex items-center justify-center shrink-0">
                  <ScanFace className="h-6 w-6 text-muted-foreground" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-medium truncate">{t.full_name}</p>
                <p className="text-xs text-muted-foreground truncate">{t.email}</p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                size="sm"
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700"
                disabled={reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ teacherId: t.id, action: "approve", pendingPhotoUrl: t.pending_photo_url })}
              >
                <Check className="h-4 w-4 mr-1" />Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                disabled={reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ teacherId: t.id, action: "reject" })}
              >
                <X className="h-4 w-4 mr-1" />Reject
              </Button>
            </div>
          </div>
        ))}
      </div>
      {reviewMutation.isPending && (
        <div className="p-2 flex items-center justify-center gap-2 text-sm text-muted-foreground border-t border-border">
          <Loader2 className="h-4 w-4 animate-spin" />
          {reviewMutation.variables?.action === "approve" ? "Reading the photo…" : "Processing…"}
        </div>
      )}
    </Card>
  );
}