import { Card } from "@/components/ui/card";
import { BadgeDollarSign, AlertCircle } from "lucide-react";

export default function FeeCollectionCard({ feeRecords }) {
  const totalExpected = feeRecords.reduce((sum, r) => sum + (r.amount_due || 0), 0);
  const totalCollected = feeRecords.reduce((sum, r) => sum + (r.amount_paid || 0), 0);
  const outstanding = feeRecords.filter((r) => r.status !== "paid").length;
  const pct = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0;

  const fmt = (n) =>
    n >= 1_000_000
      ? `₦${(n / 1_000_000).toFixed(1)}M`
      : n >= 1_000
      ? `₦${(n / 1_000).toFixed(1)}K`
      : `₦${n}`;

  return (
    <Card className="border shadow-sm p-6">
      <h3 className="font-semibold mb-4 flex items-center gap-2">
        <BadgeDollarSign className="h-4 w-4 text-muted-foreground" />
        Fee Collection
      </h3>

      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
          <span>Collected</span>
          <span>{pct}%</span>
        </div>
        <div className="w-full bg-muted rounded-full h-3">
          <div
            className={`h-3 rounded-full transition-all ${pct >= 75 ? "bg-success" : pct >= 50 ? "bg-warning" : "bg-destructive"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-muted/50">
          <p className="text-xs text-muted-foreground">Collected</p>
          <p className="text-lg font-bold text-success mt-0.5 font-mono">{fmt(totalCollected)}</p>
        </div>
        <div className="p-3 rounded-xl bg-muted/50">
          <p className="text-xs text-muted-foreground">Expected</p>
          <p className="text-lg font-bold mt-0.5 font-mono">{fmt(totalExpected)}</p>
        </div>
      </div>

      {outstanding > 0 && (
        <div className="flex items-center gap-2 mt-3 p-3 rounded-xl bg-destructive/10 text-destructive text-sm">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span><strong>{outstanding}</strong> outstanding balance{outstanding !== 1 ? "s" : ""}</span>
        </div>
      )}
    </Card>
  );
}