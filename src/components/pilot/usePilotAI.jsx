import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

export function usePilotAI() {
  const [user, setUser] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [hasChecked, setHasChecked] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const me = await base44.auth.me();
        setUser(me);
        // Auto-open for users who haven't completed onboarding
        if (me && !me.has_completed_onboarding) {
          // Small delay so page renders first — prevents interrupting form entry
          setTimeout(() => setIsOpen(true), 1500);
        }
      } catch {
        // not logged in or no user
      } finally {
        setHasChecked(true);
      }
    };
    init();
  }, []);

  const markStepComplete = useCallback(async (stepId) => {
    if (!user) return;
    const current = user.onboarding_steps_completed || [];
    if (current.includes(stepId)) return;
    const updated = [...current, stepId];
    await base44.auth.updateMe({ onboarding_steps_completed: updated });
    setUser((u) => ({ ...u, onboarding_steps_completed: updated }));
  }, [user]);

  const completeOnboarding = useCallback(async () => {
    if (!user) return;
    await base44.auth.updateMe({ has_completed_onboarding: true });
    setUser((u) => ({ ...u, has_completed_onboarding: true }));
    setIsOpen(false);
  }, [user]);

  const openAssistant = useCallback(() => setIsOpen(true), []);
  const closeAssistant = useCallback(() => setIsOpen(false), []);

  return {
    user,
    isOpen,
    hasChecked,
    openAssistant,
    closeAssistant,
    markStepComplete,
    completeOnboarding,
  };
}