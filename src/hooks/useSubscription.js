import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { canUseFeature, isWithinLimit, getPlanLimit, isSubscriptionActive } from "@/lib/subscriptionConfig";

/**
 * useSubscription — loads and exposes the school's subscription.
 * Pass schoolId to load. Returns helpers for feature/limit checks.
 */
export function useSubscription(schoolId) {
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!schoolId) { setLoading(false); return; }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const records = await base44.entities.Subscription.filter({ school_id: schoolId });
      if (!cancelled) {
        setSubscription(records[0] || null);
        setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [schoolId]);

  const refresh = async () => {
    if (!schoolId) return;
    const records = await base44.entities.Subscription.filter({ school_id: schoolId });
    setSubscription(records[0] || null);
  };

  return {
    subscription,
    loading,
    refresh,
    isActive: isSubscriptionActive(subscription),
    canUse: (featureKey) => canUseFeature(subscription, featureKey),
    withinLimit: (limitKey, count) => isWithinLimit(subscription, limitKey, count),
    getLimit: (limitKey) => getPlanLimit(subscription, limitKey),
    currentPlan: subscription?.current_plan || "basic",
    status: subscription?.subscription_status || null,
  };
}