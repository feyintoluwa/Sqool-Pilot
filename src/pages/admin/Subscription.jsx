import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle, Clock, AlertTriangle, CreditCard } from "@/lib/icons";
import PageHeader from "@/components/shared/PageHeader";
import AppLoader from "@/components/shared/AppLoader";
import PlanCard from "@/components/subscription/PlanCard";
import PaystackCheckout from "@/components/subscription/PaystackCheckout";
import PaystackPaymentStatus from "@/components/subscription/PaystackPaymentStatus";
import { toast } from "sonner";

const STATUS_CONFIG = {
  trial: { label: "Free Trial", color: "bg-primary/10 text-primary", icon: Clock },
  active: { label: "Active", color: "bg-emerald-100 text-emerald-700", icon: CheckCircle },
  pending_payment: { label: "Pending Payment Verification", color: "bg-amber-100 text-amber-700", icon: Clock },
  expired: { label: "Expired", color: "bg-red-100 text-red-700", icon: AlertTriangle },
  suspended: { label: "Suspended", color: "bg-red-100 text-red-700", icon: AlertTriangle },
};

export default function Subscription() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, loading: subLoading, refresh, currentPlan, status } = useSubscription(school?.id);

  const [billingMode, setBillingMode] = useState("monthly");
  const [selectedPlan, setSelectedPlan] = useState(null);

  const prevStatusRef = useRef(status);
  useEffect(() => {
    if (prevStatusRef.current !== "active" && status === "active") {
      base44.analytics.track({ eventName: "subscription_activated" });
    }
    prevStatusRef.current = status;
  }, [status]);

  if (schoolLoading || subLoading) return <AppLoader />;

  const handleSelectPlan = (planId) => {
    if (status === "pending_payment") {
      toast.info("Your previous payment is still pending verification.");
      return;
    }
    setSelectedPlan(planId);
  };

  const handlePaymentConfirmed = async () => {
    setSelectedPlan(null);
    await refresh();
  };

  // If user chose a plan, show payment instructions
  if (selectedPlan) {
    return (
      <div>
        <PageHeader title="Subscribe" description="Complete your payment" />
        <PaystackCheckout
          selectedPlan={selectedPlan}
          billingMode={billingMode}
          schoolId={school?.id}
          onBack={() => setSelectedPlan(null)}
        />
      </div>
    );
  }

  const statusConf = STATUS_CONFIG[status] || STATUS_CONFIG.trial;
  const StatusIcon = statusConf.icon;

  return (
    <div>
      <PageHeader
        title="Subscription"
        description="Manage your school's subscription plan"
        actions={
          <Badge className={`${statusConf.color} text-xs`}>
            <StatusIcon className="h-3 w-3 mr-1" />
            {statusConf.label}
          </Badge>
        }
      />

      <PaystackPaymentStatus schoolId={school?.id} onConfirmed={handlePaymentConfirmed} />

      {/* Current status banner */}
      {status === "pending_payment" && (
        <Card className="border-amber-200 bg-amber-50 p-4 mb-6 flex items-center gap-3">
          <Clock className="h-5 w-5 text-amber-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-amber-800">Payment Verification Pending</p>
            <p className="text-xs text-amber-700 mt-0.5">
              Your payment for the <strong className="capitalize">{subscription?.requested_plan || "pro"}</strong> plan is being reviewed. You'll be notified once activated.
            </p>
          </div>
          {subscription?.payment_reference && (
            <Badge variant="outline" className="text-xs text-amber-700 border-amber-300 shrink-0">
              Ref: {subscription.payment_reference}
            </Badge>
          )}
        </Card>
      )}

      {/* Billing toggle */}
      <div className="flex justify-center mb-8">
        <div className="inline-flex rounded-xl bg-muted p-1 gap-0.5">
          {["monthly", "termly", "annual"].map((mode) => (
            <button
              key={mode}
              onClick={() => setBillingMode(mode)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all capitalize ${
                billingMode === mode ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {mode}
              {mode === "annual" && <span className="text-emerald-600 text-[10px] font-bold ml-1.5">Save 15%</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Plan cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
        <PlanCard
          planId="basic"
          currentPlan={currentPlan}
          status={status}
          billingMode={billingMode}
          onSelect={handleSelectPlan}
          index={0}
        />
        <PlanCard
          planId="pro"
          currentPlan={currentPlan}
          status={status}
          billingMode={billingMode}
          onSelect={handleSelectPlan}
          index={1}
        />
      </div>
    </div>
  );
}