import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Returns teachers with photo_status === "pending_approval" for the current
 * user's school. Used by the admin sidebar badge and the pending approvals panel.
 */
export function usePendingPhotoApprovals(enabled = true) {
  const { data, isLoading } = useQuery({
    queryKey: ["pending-photo-approvals"],
    queryFn: async () => {
      const user = await base44.auth.me();
      if (!user?.school_id) return [];
      return base44.entities.Teacher.filter({
        school_id: user.school_id,
        photo_status: "pending_approval",
      });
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