import { useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  canUseFeature,
  isWithinLimit,
  getPlanLimit,
  isSubscriptionActive,
  getSubscriptionLifecycle,
} from "@/lib/subscriptionConfig";

/**
 * useSubscription — loads and exposes the school's subscription with real-time
 * 7-day trial & 3-day paid grace enforcement, plus automatic lazy server sync.
 */
export function useSubscription(schoolId) {
  const { user } = useAuth();
  const userRole = user?.app_role || "admin";
  const qc = useQueryClient();
  const syncedSubRef = useRef(new Set());

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["subscription", schoolId],
    queryFn: async () => {
      const records = await base44.entities.Subscription.filter({ school_id: schoolId });
      const list = Array.isArray(records) ? records : records?.items || [];
      return list[0] || null;
    },
    enabled: !!schoolId,
    staleTime: 60_000,
  });

  const subscription = data || null;
  const lifecycle = useMemo(() => getSubscriptionLifecycle(subscription), [subscription]);

  // Persist trial expiry backfill or expired status to the server once per session
  useEffect(() => {
    if (!schoolId || !subscription?.id || !lifecycle.needsServerSync) return;
    const key = `${subscription.id}:${lifecycle.effectiveStatus}:${lifecycle.expiryDate || ""}`;
    if (syncedSubRef.current.has(key)) return;
    syncedSubRef.current.add(key);

    base44.functions
      .invoke("syncSubscriptionStatus", { action: "sync_school", school_id: schoolId })
      .then((res) => {
        const payload = res?.data ?? res;
        if (payload?.updated && payload?.subscription) {
          qc.setQueryData(["subscription", schoolId], payload.subscription);
        }
      })
      .catch(() => {});
  }, [schoolId, subscription?.id, lifecycle.needsServerSync, lifecycle.effectiveStatus, lifecycle.expiryDate, qc]);

  const refresh = async () => {
    if (!schoolId) return;
    await refetch();
  };

  return {
    subscription,
    lifecycle,
    loading: !!schoolId && isLoading,
    refresh,
    userRole,
    isActive: isSubscriptionActive(subscription),
    isLocked: lifecycle.isLocked,
    inGracePeriod: lifecycle.inGracePeriod,
    daysRemaining: lifecycle.daysRemaining,
    graceDaysRemaining: lifecycle.graceDaysRemaining,
    expiryDate: lifecycle.expiryDate,
    effectiveStatus: lifecycle.effectiveStatus,
    canUse: (featureKey) => canUseFeature(subscription, featureKey),
    withinLimit: (limitKey, count) => isWithinLimit(subscription, limitKey, count),
    getLimit: (limitKey) => getPlanLimit(subscription, limitKey),
    currentPlan: subscription?.current_plan || "basic",
    status: lifecycle.effectiveStatus === "none" ? null : lifecycle.effectiveStatus,
  };
}
