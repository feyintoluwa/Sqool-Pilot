import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

const plans = [
  {
    name: "Basic",
    tagline: "For small schools getting started.",
    price: "₦8,000",
    period: "/month",
    features: [
      { label: "Students", value: "200" },
      { label: "Staff accounts", value: "15" },
      { label: "Sub-admin accounts", value: "1" },
      { label: "File storage", value: "0.5GB" },
    ],
    highlighted: false,
  },
  {
    name: "Pro",
    tagline: "For growing schools that need more room.",
    price: "₦20,000",
    period: "/month",
    features: [
      { label: "Students", value: "800" },
      { label: "Staff accounts", value: "60" },
      { label: "Sub-admin accounts", value: "2" },
      { label: "File storage", value: "5GB" },
    ],
    highlighted: true,
  },
];

export default function Pricing() {
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");

  return (
    <section id="pricing" className="py-20 px-4 sm:px-8 border-t border-border bg-muted/20">
      <div className="max-w-5xl mx-auto">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">Pricing</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
          One flat monthly price, not per student.
        </h2>
        <p className="mt-4 text-base text-muted-foreground max-w-2xl">
          Your bill is the same whether you have 50 students or 500, within your plan's limits. Prices are in Naira.
        </p>

        <div className="mt-10 grid md:grid-cols-2 gap-6 max-w-3xl">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`rounded-xl border bg-card p-6 sm:p-8 ${
                p.highlighted ? "border-primary shadow-md ring-1 ring-primary/20" : "border-border"
              }`}
            >
              {p.highlighted && (
                <span className="inline-block text-xs font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full mb-3">
                  Recommended
                </span>
              )}
              <h3 className="text-lg font-bold">{p.name}</h3>
              <p className="text-sm text-muted-foreground mt-1">{p.tagline}</p>
              <div className="mt-5 flex items-baseline gap-1">
                <span className="text-3xl font-bold font-mono">{p.price}</span>
                <span className="text-sm text-muted-foreground">{p.period}</span>
              </div>

              <div className="mt-6 space-y-3">
                {p.features.map((f) => (
                  <div key={f.label} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{f.label}</span>
                    <span className="font-semibold font-mono">{f.value}</span>
                  </div>
                ))}
              </div>

              <Button
                onClick={start}
                className={`mt-6 w-full rounded-xl ${p.highlighted ? "" : "variant-outline"}`}
                variant={p.highlighted ? "default" : "outline"}
              >
                Get started
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}