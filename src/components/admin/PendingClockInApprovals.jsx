import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, Loader2, Clock, MapPin } from "@/lib/icons";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { isR2PhotoKey, resolvePhotoUrl } from "@/lib/photoStorage";

export default function PendingClockInApprovals({ approvals }) {
  const qc = useQueryClient();
  const [signedUrls, setSignedUrls] = useState({});

  // Resolve each selfie to a short-lived viewing link. New photos are stored in
  // private photo storage (object keys); older ones are Base44 private files.
  useEffect(() => {
    if (!approvals || approvals.length === 0) return;
    approvals.forEach(async (a) => {
      if (!a.photo_uri || signedUrls[a.id]) return;
      try {
        const url = isR2PhotoKey(a.photo_uri)
          ? await resolvePhotoUrl(a.photo_uri)
          : (await base44.integrations.Core.CreateFileSignedUrl({ file_uri: a.photo_uri })).signed_url;
        if (!url) return;
        setSignedUrls((prev) => (prev[a.id] ? prev : { ...prev, [a.id]: url }));
      } catch {
        // noop — admin will see a placeholder
      }
    });
  }, [approvals]);

  const reviewMutation = useMutation({
    mutationFn: ({ approvalId, action }) =>
      base44.functions.invoke("reviewClockInApproval", { approval_id: approvalId, action }),
    onSuccess: (_data, vars) => {
      toast.success(vars.action === "approve" ? "Clock-in approved" : "Clock-in rejected");
      qc.invalidateQueries({ queryKey: ["pending-clock-in-approvals"] });
      qc.invalidateQueries({ queryKey: ["teacher-attendance"] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.error || "Failed to review request");
    },
  });

  if (!approvals || approvals.length === 0) return null;

  return (
    <Card className="border-0 shadow-sm overflow-hidden mb-6">
      <div className="p-4 border-b border-border flex items-center gap-2">
        <Clock className="h-5 w-5 text-primary" />
        <h3 className="font-semibold">Pending Clock-In Approvals</h3>
        <Badge className="ml-auto bg-warning/10 text-warning border-warning/20">{approvals.length}</Badge>
      </div>
      <div className="divide-y divide-border">
        {approvals.map((a) => (
          <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {signedUrls[a.id] ? (
                <img
                  src={signedUrls[a.id]}
                  alt={a.teacher_name}
                  className="h-16 w-16 rounded-xl object-cover border border-border shrink-0"
                />
              ) : (
                <div className="h-16 w-16 rounded-xl bg-muted border border-border shrink-0 flex items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-medium truncate">{a.teacher_name}</p>
                <p className="text-xs text-muted-foreground truncate flex items-center gap-1.5">
                  <Clock className="h-3 w-3" />
                  {a.date} at {a.requested_time}
                </p>
                {a.clock_in_lat != null && (
                  <p className="text-xs text-muted-foreground/70 truncate flex items-center gap-1.5">
                    <MapPin className="h-3 w-3" />
                    {a.clock_in_lat.toFixed(4)}, {a.clock_in_lng.toFixed(4)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                size="sm"
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700"
                disabled={reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ approvalId: a.id, action: "approve" })}
              >
                <Check className="h-4 w-4 mr-1" />Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                disabled={reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ approvalId: a.id, action: "reject" })}
              >
                <X className="h-4 w-4 mr-1" />Reject
              </Button>
            </div>
          </div>
        ))}
      </div>
      {reviewMutation.isPending && (
        <div className="p-2 flex items-center justify-center gap-2 text-sm text-muted-foreground border-t border-border">
          <Loader2 className="h-4 w-4 animate-spin" />Processing…
        </div>
      )}
    </Card>
  );
}