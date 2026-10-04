// CSS-built fees illustration matching the Lovable landing page design
const stats = [
  { label: "Expected", value: "₦6.1m" },
  { label: "Collected", value: "₦4.2m" },
  { label: "Outstanding", value: "₦1.9m" },
];

const students = [
  { name: "Adaeze O.", sub: "JSS 2B · Installment 2 of 3", status: "PART" },
  { name: "Ibrahim S.", sub: "SSS 1A · Paid in full", status: "PAID" },
  { name: "Chinedu A.", sub: "Primary 5 · No payment", status: "DUE" },
  { name: "Halima Y.", sub: "JSS 3A · Paid in full", status: "PAID" },
];

const statusStyles = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PART: "bg-amber-50 text-amber-700 border-amber-200",
  DUE: "bg-red-50 text-red-700 border-red-200",
};

export default function FeesIllustration() {
  return (
    <div className="relative">
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
          <span className="text-xs font-medium tracking-wide text-muted-foreground">FEES / SECOND TERM</span>
          <div className="flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-px bg-border">
          {stats.map((s) => (
            <div key={s.label} className="bg-card px-4 py-3">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-lg font-bold font-mono mt-0.5">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="px-5 py-4 border-t border-border space-y-3">
          {students.map((s) => (
            <div key={s.name} className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.sub}</p>
              </div>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${statusStyles[s.status]}`}>
                {s.status}
              </span>
            </div>
          ))}
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground mt-3 italic">
        Interface illustration of the Sqool Pilot Fees / Second term view.
      </p>
    </div>
  );
}