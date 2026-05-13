import { useState } from "react";
import { Lock } from "lucide-react";
import { canUseFeature } from "@/lib/subscriptionConfig";
import UpgradeModal from "./UpgradeModal";

/**
 * FeatureGate — wraps any action or element.
 * If the feature is locked, shows a lock overlay and upgrade modal on click.
 */
export default function FeatureGate({ featureKey, subscription, children, className = "", userRole = "admin" }) {
  const [showModal, setShowModal] = useState(false);
  const plan = subscription?.current_plan || "basic";
  const isLocked = !canUseFeature(subscription, featureKey);

  if (!isLocked) return children;

  return (
    <>
      <div
        className={`relative inline-flex ${className}`}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowModal(true); }}
        title="Upgrade to unlock"
        style={{ cursor: "pointer" }}
      >
        <div className="pointer-events-none opacity-50 select-none">{children}</div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-5 w-5 rounded-full bg-muted-foreground/80 flex items-center justify-center">
            <Lock className="h-3 w-3 text-white" />
          </div>
        </div>
      </div>
      <UpgradeModal
        open={showModal}
        onClose={() => setShowModal(false)}
        featureKey={featureKey}
        currentPlan={plan}
        userRole={userRole}
      />
    </>
  );
}