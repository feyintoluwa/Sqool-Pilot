import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { canUseFeature, isWithinLimit, getPlanLimit, isSubscriptionActive } from "@/lib/subscriptionConfig";

/**
 * useSubscription — loads and exposes the school's subscription.
 * Pass schoolId to load. Returns helpers for feature/limit checks.
 * Also exposes userRole so components can show role-appropriate upgrade messages.
 *
 * Cached under one React Query key per school, so every component that needs the
 * plan shares a single request instead of firing its own on mount.
 */
export function useSubscription(schoolId) {
  const { user } = useAuth();
  const userRole = user?.app_role || "admin";

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["subscription", schoolId],
    queryFn: async () => {
      const records = await base44.entities.Subscription.filter({ school_id: schoolId });
      return records[0] || null;
    },
    enabled: !!schoolId,
    staleTime: 60_000,
  });

  const subscription = data || null;

  const refresh = async () => {
    if (!schoolId) return;
    await refetch();
  };

  return {
    subscription,
    loading: !!schoolId && isLoading,
    refresh,
    userRole,
    isActive: isSubscriptionActive(subscription),
    canUse: (featureKey) => canUseFeature(subscription, featureKey),
    withinLimit: (limitKey, count) => isWithinLimit(subscription, limitKey, count),
    getLimit: (limitKey) => getPlanLimit(subscription, limitKey),
    currentPlan: subscription?.current_plan || "basic",
    status: subscription?.subscription_status || null,
  };
}