import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default function StatsCard({ title, value, icon: Icon, trend, trendLabel, sublabel, className }) {
  return (
    <Card className={cn("p-4 sm:p-5 shadow-sm", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className="text-xl sm:text-2xl font-bold tracking-tight font-mono">{value}</p>
          {sublabel && (
            <p className="text-xs text-muted-foreground pt-0.5 truncate">{sublabel}</p>
          )}
          {trend !== undefined && (
            <div className="flex items-center gap-1 pt-1">
              <span className={cn("text-xs font-semibold font-mono", trend >= 0 ? "text-success" : "text-destructive")}>
                {trend >= 0 ? "+" : ""}{trend}%
              </span>
              {trendLabel && <span className="text-xs text-muted-foreground">{trendLabel}</span>}
            </div>
          )}
        </div>
        {Icon && <Icon className="h-5 w-5 text-muted-foreground shrink-0" />}
      </div>
    </Card>
  );
}