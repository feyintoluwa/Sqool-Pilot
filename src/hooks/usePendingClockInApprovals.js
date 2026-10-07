import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Returns pending ClockInApproval records for the current user's school.
 * Used by the admin sidebar badge and the pending approvals panel.
 */
export function usePendingClockInApprovals(enabled = true) {
  const { data, isLoading } = useQuery({
    queryKey: ["pending-clock-in-approvals"],
    queryFn: async () => {
      const user = await base44.auth.me();
      if (!user?.school_id) return [];
      const result = await base44.entities.ClockInApproval.filter({
        school_id: user.school_id,
        status: "pending",
      }, { sort: "-created_date" });
      return result?.items || result || [];
    },
    enabled,
    staleTime: 30000,
    refetchOnWindowFocus: true,
  });

  return {
    pendingApprovals: data || [],
    count: data?.length || 0,
    isLoading,
  };
}