import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Lock, Sparkles, ArrowRight, X, PhoneCall } from "lucide-react";
import { PLANS, FEATURE_LABELS, getRequiredPlan } from "@/lib/subscriptionConfig";
import { useNavigate } from "react-router-dom";

/**
 * UpgradeModal — shown when user tries to access a locked feature.
 * Props:
 *   open, onClose, featureKey, currentPlan, userRole
 */
export default function UpgradeModal({ open, onClose, featureKey, currentPlan = "basic", userRole = "admin" }) {
  const navigate = useNavigate();
  const isAdmin = userRole === "admin";
  const requiredPlan = featureKey ? getRequiredPlan(featureKey) : "pro";
  const featureLabel = featureKey ? (FEATURE_LABELS[featureKey] || featureKey) : "Premium Feature";
  const requiredPlanInfo = PLANS[requiredPlan];
  const currentPlanInfo = PLANS[currentPlan];

  const handleUpgrade = () => {
    onClose?.();
    navigate("/admin/subscription");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden border-0 shadow-2xl">
        {/* Header */}
        <div className={`bg-gradient-to-br ${isAdmin ? "from-violet-600 to-violet-800" : "from-slate-600 to-slate-800"} p-6 text-white relative`}>
          <button
            onClick={onClose}
            className="absolute top-4 right-4 h-7 w-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <div className="h-12 w-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center mb-4">
            <Lock className="h-6 w-6 text-white" />
          </div>
          <h2 className="text-xl font-bold mb-1">Feature Locked</h2>
          <p className="text-white/70 text-sm">
            {isAdmin ? "Upgrade your plan to access this feature" : "This feature requires a plan upgrade"}
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Feature being accessed */}
          <div className={`rounded-xl ${isAdmin ? "bg-violet-50 border-violet-100" : "bg-slate-50 border-slate-100"} border p-4`}>
            <div className="flex items-center gap-3">
              <div className={`h-9 w-9 rounded-xl ${isAdmin ? "bg-violet-100" : "bg-slate-100"} flex items-center justify-center shrink-0`}>
                <Sparkles className={`h-4 w-4 ${isAdmin ? "text-violet-600" : "text-slate-500"}`} />
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-medium mb-0.5">Feature you're trying to access</p>
                <p className="font-semibold text-sm text-foreground">{featureLabel}</p>
              </div>
            </div>
          </div>

          {!isAdmin ? (
            /* Non-admin message */
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-5 text-center">
              <div className="h-12 w-12 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-3">
                <PhoneCall className="h-5 w-5 text-amber-600" />
              </div>
              <p className="font-semibold text-sm text-foreground mb-1">Contact Your Administrator</p>
              <p className="text-sm text-muted-foreground">
                This feature is not available on your school's current plan. Please contact your school administrator to unlock it.
              </p>
            </div>
          ) : (
            <>
              {/* Plan comparison */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border p-3.5">
                  <p className="text-[11px] text-muted-foreground mb-1 font-medium">Your current plan</p>
                  <Badge variant="secondary" className="text-xs capitalize">{currentPlanInfo?.name || currentPlan}</Badge>
                </div>
                <div className="rounded-xl bg-violet-50 border border-violet-200 p-3.5">
                  <p className="text-[11px] text-violet-600 mb-1 font-medium">Required plan</p>
                  <Badge className="bg-violet-600 text-white text-xs capitalize">{requiredPlanInfo?.name || requiredPlan}</Badge>
                </div>
              </div>

              {/* Benefits */}
              {requiredPlanInfo && (
                <div className="rounded-xl border border-border p-4">
                  <p className="text-xs font-semibold text-muted-foreground mb-2.5 uppercase tracking-wide">
                    {requiredPlanInfo.name} Plan Benefits
                  </p>
                  <div className="space-y-1.5">
                    {Object.entries(requiredPlanInfo.features)
                      .filter(([, v]) => v)
                      .slice(0, 5)
                      .map(([key]) => (
                        <div key={key} className="flex items-center gap-2 text-sm">
                          <div className="h-1.5 w-1.5 rounded-full bg-violet-500 shrink-0" />
                          <span>{FEATURE_LABELS[key] || key}</span>
                        </div>
                      ))}
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground shrink-0" />
                      <span>Up to {requiredPlanInfo.limits.students} students</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground shrink-0" />
                      <span>{requiredPlanInfo.limits.storageGB}GB storage</span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Buttons */}
          <div className="space-y-2 pt-1">
            {isAdmin ? (
              <>
                <Button
                  onClick={handleUpgrade}
                  className="w-full h-11 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-semibold"
                >
                  <Sparkles className="h-4 w-4 mr-2" />
                  Upgrade Now
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
                <button
                  onClick={onClose}
                  className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors py-1"
                >
                  Maybe Later
                </button>
              </>
            ) : (
              <Button
                variant="outline"
                onClick={onClose}
                className="w-full h-10 rounded-xl"
              >
                Close
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}