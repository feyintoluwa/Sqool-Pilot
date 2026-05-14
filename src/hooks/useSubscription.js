import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { canUseFeature, isWithinLimit, getPlanLimit, isSubscriptionActive } from "@/lib/subscriptionConfig";

/**
 * useSubscription — loads and exposes the school's subscription.
 * Pass schoolId to load. Returns helpers for feature/limit checks.
 * Also exposes userRole so components can show role-appropriate upgrade messages.
 */
export function useSubscription(schoolId) {
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState("admin");

  useEffect(() => {
    // Get current user's app_role
    base44.auth.me().then((u) => {
      if (u?.app_role) setUserRole(u.app_role);
    }).catch(() => {});
  }, []);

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

    // Real-time listener — picks up changes made by platform admin (e.g. approval)
    const unsubscribe = base44.entities.Subscription.subscribe((event) => {
      if (event.data?.school_id === schoolId || event.type === "update") {
        load();
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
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
    userRole,
    isActive: isSubscriptionActive(subscription),
    canUse: (featureKey) => canUseFeature(subscription, featureKey),
    withinLimit: (limitKey, count) => isWithinLimit(subscription, limitKey, count),
    getLimit: (limitKey) => getPlanLimit(subscription, limitKey),
    currentPlan: subscription?.current_plan || "basic",
    status: subscription?.subscription_status || null,
  };
}