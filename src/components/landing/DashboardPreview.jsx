// CSS-built dashboard illustration matching the Lovable landing page design
const metrics = [
  { label: "Students", value: "412", bar: 100 },
  { label: "Present today", value: "389", bar: 94 },
  { label: "Staff on site", value: "24", bar: 80 },
  { label: "Fees settled", value: "68%", bar: 68 },
];

const attendanceBars = [
  { day: "MON", h: 70 },
  { day: "TUE", h: 85 },
  { day: "WED", h: 60 },
  { day: "THU", h: 92 },
  { day: "FRI", h: 78 },
];

const attentionItems = [
  { label: "JSS 2 register", sub: "Not marked", badge: "TODAY" },
  { label: "Term 2 report cards", sub: "18 pending scores", badge: "18" },
  { label: "Outstanding fees", sub: "31 students", badge: "31" },
];

export default function DashboardPreview() {
  return (
    <div className="relative">
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
          <span className="text-xs font-medium tracking-wide text-muted-foreground">ADMIN / DASHBOARD</span>
          <div className="flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
          </div>
        </div>

        {/* Metrics row */}
        <div className="grid grid-cols-2 gap-px bg-border">
          {metrics.map((m) => (
            <div key={m.label} className="bg-card px-5 py-4">
              <p className="text-xs text-muted-foreground">{m.label}</p>
              <p className="text-xl font-bold font-mono mt-1">{m.value}</p>
              <div className="mt-2 h-1 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-primary" style={{ width: `${m.bar}%` }} />
              </div>
            </div>
          ))}
        </div>

        {/* Attendance chart */}
        <div className="px-5 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground mb-3">Attendance, this week</p>
          <div className="flex items-end justify-between gap-2 h-20">
            {attendanceBars.map((b) => (
              <div key={b.day} className="flex-1 flex flex-col items-center gap-1.5">
                <div className="w-full rounded-t bg-primary/80" style={{ height: `${b.h}%` }} />
                <span className="text-[10px] font-medium text-muted-foreground">{b.day}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Needs attention */}
        <div className="px-5 py-4 border-t border-border">
          <p className="text-xs text-muted-foreground mb-3">Needs attention</p>
          <div className="space-y-2">
            {attentionItems.map((item) => (
              <div key={item.label} className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.sub}</p>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-primary/10 text-primary">
                  {item.badge}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground mt-3 italic">
        Interface illustration of the Sqool Pilot Admin / Dashboard view.
      </p>
    </div>
  );
}