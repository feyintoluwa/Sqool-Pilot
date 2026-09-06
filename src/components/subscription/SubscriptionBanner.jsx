import { AlertTriangle, ArrowRight, Clock, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PLANS } from "@/lib/subscriptionConfig";
import { useNavigate } from "react-router-dom";

/**
 * SubscriptionBanner — shown at top of admin dashboard when subscription needs attention.
 */
export default function SubscriptionBanner({ subscription }) {
  const navigate = useNavigate();
  if (!subscription) return null;

  const { subscription_status, current_plan, expiry_date } = subscription;

  // Don't show for active non-expiring subscriptions
  if (subscription_status === "active" && !expiry_date) return null;
  if (subscription_status === "trial") return null;

  const configs = {
    pending_payment: {
      bg: "bg-warning/10 border-warning/20",
      icon: Clock,
      iconColor: "text-warning",
      title: "Payment Verification Pending",
      desc: "Your payment proof is under review. We'll activate your plan shortly.",
      cta: null,
    },
    expired: {
      bg: "bg-destructive/10 border-destructive/20",
      icon: AlertTriangle,
      iconColor: "text-destructive",
      title: "Subscription Expired",
      desc: "Your plan has expired. Renew now to restore access to all features.",
      cta: "Renew Now",
    },
    suspended: {
      bg: "bg-destructive/10 border-destructive/20",
      icon: AlertTriangle,
      iconColor: "text-destructive",
      title: "Subscription Suspended",
      desc: "Your account has been suspended. Please contact support.",
      cta: "View Plans",
    },
  };

  const conf = configs[subscription_status];
  if (!conf) return null;
  const Icon = conf.icon;

  return (
    <div className={`rounded-xl border p-4 mb-6 flex items-center gap-3 ${conf.bg}`}>
      <Icon className={`h-5 w-5 shrink-0 ${conf.iconColor}`} />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">{conf.title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{conf.desc}</p>
      </div>
      {conf.cta && (
        <Button
          size="sm"
          className="rounded-xl bg-violet-600 hover:bg-violet-700 text-white shrink-0"
          onClick={() => navigate("/admin/subscription")}
        >
          {conf.cta} <ArrowRight className="h-3.5 w-3.5 ml-1" />
        </Button>
      )}
    </div>
  );
}