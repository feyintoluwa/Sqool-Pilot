const SCHOOL_STATUS = {
  active: { label: "Active", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  suspended: { label: "Suspended", className: "border-red-200 bg-red-50 text-red-700" },
};

const SUBSCRIPTION_STATUS = {
  trial: { label: "Trial", className: "border-primary/25 bg-primary/10 text-primary" },
  active: { label: "Active", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  pending_payment: { label: "Pending payment", className: "border-amber-200 bg-amber-50 text-amber-700" },
  expired: { label: "Expired", className: "border-border bg-muted text-muted-foreground" },
  suspended: { label: "Suspended", className: "border-red-200 bg-red-50 text-red-700" },
};

export function schoolStatusMeta(status) {
  return SCHOOL_STATUS[status] || SCHOOL_STATUS.active;
}

export function subscriptionStatusMeta(status) {
  return SUBSCRIPTION_STATUS[status] || { label: status || "No plan", className: "border-border bg-muted text-muted-foreground" };
}

export default function StatusPill({ status, kind = "subscription" }) {
  const meta = kind === "school" ? schoolStatusMeta(status) : subscriptionStatusMeta(status);
  return (
    <span
      className={`inline-flex items-center border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}