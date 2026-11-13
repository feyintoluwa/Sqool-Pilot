import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Returns teachers whose reference photo is waiting for review in the current
 * user's school: a first photo (photo_status "pending_approval") or a replacement
 * (the approved photo stays live, so only pending_photo_url marks the review).
 * Used by the admin sidebar badge and the pending approvals panel.
 */
export function usePendingPhotoApprovals(enabled = true) {
  const { data, isLoading } = useQuery({
    queryKey: ["pending-photo-approvals"],
    queryFn: async () => {
      const user = await base44.auth.me();
      if (!user?.school_id) return [];
      const res = await base44.entities.Teacher.filter(
        { school_id: user.school_id },
        {
          limit: 500,
          fields: ["id", "full_name", "email", "reference_photo_url", "pending_photo_url", "photo_status"],
        },
      );
      const teachers = res?.items || res || [];
      return teachers.filter((t) => !!t.pending_photo_url || t.photo_status === "pending_approval");
    },
    enabled,
    staleTime: 30000,
    refetchOnWindowFocus: true,
  });

  return {
    pendingTeachers: data || [],
    count: data?.length || 0,
    isLoading,
  };
}