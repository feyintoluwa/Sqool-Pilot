import { cn } from "@/lib/utils";

function Chrome({ label, children, className }) {
  return (
    <figure className={cn("border border-border-strong bg-surface", className)}>
      <div className="flex items-center gap-2 border-b border-border bg-surface-sunken px-3 py-2">
        <span className="h-2 w-2 bg-primary" />
        <span className="h-2 w-2 bg-border-strong" />
        <span className="h-2 w-2 bg-border-strong" />
        <span className="label-mono ml-1.5 text-muted-foreground">{label}</span>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
      <figcaption className="sr-only">
        Interface illustration of the Sqool Pilot {label} view.
      </figcaption>
    </figure>
  );
}

function Stat({ k, v, bar }) {
  return (
    <div className="border border-border p-3">
      <p className="label-mono text-muted-foreground">{k}</p>
      <p className="mt-1.5 font-mono text-xl font-medium text-ink tabular-nums">{v}</p>
      <div className="mt-2.5 h-1 bg-border">
        <div className="h-full bg-primary" style={{ width: `${bar}%` }} />
      </div>
    </div>
  );
}

function Row({ name, meta, value, tone = "ok" }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="h-6 w-6 shrink-0 border border-border-strong bg-primary-tint" />
        <div className="min-w-0">
          <p className="truncate text-[0.8125rem] font-medium text-ink">{name}</p>
          <p className="font-mono text-[0.6875rem] text-muted-foreground">{meta}</p>
        </div>
      </div>
      <span
        className={cn(
          "shrink-0 px-2 py-0.5 font-mono text-[0.6875rem] tabular-nums",
          tone === "ok" && "bg-primary-tint text-primary dark:text-[#93B4FF]",
          tone === "warn" && "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
          tone === "flat" && "text-muted-foreground"
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function DashboardPanel({ className }) {
  return (
    <Chrome label="Admin / Dashboard" className={className}>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat k="Students" v="412" bar={72} />
        <Stat k="Present today" v="389" bar={94} />
        <Stat k="Staff on site" v="24" bar={80} />
        <Stat k="Fees settled" v="68%" bar={68} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1.1fr_1fr]">
        <div className="border border-border p-3.5">
          <p className="label-mono text-muted-foreground">Attendance, this week</p>
          <div className="mt-4 flex h-24 items-end gap-2">
            {[62, 78, 71, 88, 84, 92, 76].map((h, i) => (
              <div
                key={i}
                className={cn("flex-1", i === 5 ? "bg-primary" : "bg-primary-tint-strong")}
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[0.625rem] text-muted-foreground">
            <span>MON</span>
            <span>FRI</span>
          </div>
        </div>
        <div className="border border-border p-3.5">
          <p className="label-mono text-muted-foreground">Needs attention</p>
          <div className="mt-2">
            <Row name="JSS 2 register" meta="Not marked" value="TODAY" tone="warn" />
            <Row name="Term 2 report cards" meta="18 pending scores" value="18" tone="warn" />
            <Row name="Outstanding fees" meta="31 students" value="31" tone="warn" />
          </div>
        </div>
      </div>
    </Chrome>
  );
}

export function AttendancePanel({ className }) {
  return (
    <Chrome label="Attendance / JSS 1A" className={className}>
      <div className="flex items-center justify-between border-b border-border pb-3">
        <p className="label-mono text-muted-foreground">Register &middot; 32 students</p>
        <span className="bg-primary px-2 py-1 font-mono text-[0.6875rem] text-primary-foreground">
          30 PRESENT
        </span>
      </div>
      <div className="mt-3 grid grid-cols-8 gap-1.5 sm:grid-cols-12">
        {Array.from({ length: 32 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "aspect-square border",
              i === 7 || i === 19
                ? "border-border-strong bg-surface-sunken"
                : "border-primary bg-primary"
            )}
          />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-4 font-mono text-[0.6875rem] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-primary" /> PRESENT
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 border border-border-strong bg-surface-sunken" /> ABSENT
        </span>
        <span className="ml-auto">GEOFENCED CLOCK-IN: ON</span>
      </div>
    </Chrome>
  );
}

export function FeesPanel({ className }) {
  return (
    <Chrome label="Fees / Second term" className={className}>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat k="Expected" v="₦6.1m" bar={100} />
        <Stat k="Collected" v="₦4.2m" bar={68} />
        <Stat k="Outstanding" v="₦1.9m" bar={32} />
      </div>
      <div className="mt-4">
        <Row name="Adaeze O." meta="JSS 2B · Installment 2 of 3" value="PART" tone="warn" />
        <Row name="Ibrahim S." meta="SSS 1A · Paid in full" value="PAID" />
        <Row name="Chinedu A." meta="Primary 5 · No payment" value="DUE" tone="warn" />
        <Row name="Halima Y." meta="JSS 3A · Paid in full" value="PAID" />
      </div>
    </Chrome>
  );
}

export function ResultsPanel({ className }) {
  return (
    <Chrome label="Results / Report card" className={className}>
      <div className="border border-border">
        <div className="grid grid-cols-[1.4fr_repeat(3,0.6fr)] border-b border-border bg-surface-sunken px-3 py-2 font-mono text-[0.625rem] uppercase tracking-wider text-muted-foreground">
          <span>Subject</span>
          <span className="text-right">CA</span>
          <span className="text-right">Exam</span>
          <span className="text-right">Total</span>
        </div>
        {[
          ["Mathematics", 28, 58, 86],
          ["English Language", 24, 51, 75],
          ["Basic Science", 26, 55, 81],
          ["Social Studies", 22, 49, 71],
        ].map(([s, ca, ex, t]) => (
          <div
            key={String(s)}
            className="grid grid-cols-[1.4fr_repeat(3,0.6fr)] items-center border-b border-border px-3 py-2 text-[0.8125rem] last:border-b-0"
          >
            <span className="text-ink">{s}</span>
            <span className="text-right font-mono tabular-nums text-muted-foreground">{ca}</span>
            <span className="text-right font-mono tabular-nums text-muted-foreground">{ex}</span>
            <span className="text-right font-mono font-medium tabular-nums text-primary">{t}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <p className="font-mono text-[0.6875rem] text-muted-foreground">
          REMARK: STEADY IMPROVEMENT
        </p>
        <span className="border border-primary px-2 py-1 font-mono text-[0.6875rem] text-primary">
          EXPORT PDF
        </span>
      </div>
    </Chrome>
  );
}

export function TeachersPanel({ className }) {
  return (
    <Chrome label="Staff / Teachers" className={className}>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat k="Teachers" v="24" bar={80} />
        <Stat k="Clocked in" v="22" bar={92} />
        <Stat k="Sub-admins" v="2" bar={40} />
      </div>
      <div className="mt-4">
        <Row name="Mrs. Eze" meta="JSS 2B · Mathematics" value="ON SITE" />
        <Row name="Mr. Adeyemi" meta="SSS 1A · Physics" value="ON SITE" />
        <Row name="Miss Bello" meta="Primary 5 · Class teacher" value="LATE" tone="warn" />
      </div>
      <p className="mt-3 font-mono text-[0.6875rem] text-muted-foreground">
        CLOCK-IN VERIFIED BY GPS GEOFENCE
      </p>
    </Chrome>
  );
}

export function ParentPanel({ className }) {
  return (
    <Chrome label="Parent / Portal" className={className}>
      <div className="border-b border-border pb-3">
        <p className="label-mono text-muted-foreground">Adaeze O. · JSS 2B</p>
      </div>
      <div className="mt-3 space-y-3">
        <div className="border border-border p-3">
          <p className="label-mono text-muted-foreground">Attendance</p>
          <p className="mt-1.5 font-mono text-lg font-medium text-ink tabular-nums">94%</p>
          <div className="mt-2.5 h-1 bg-border">
            <div className="h-full bg-primary" style={{ width: "94%" }} />
          </div>
        </div>
        <div className="border border-border p-3">
          <p className="label-mono text-muted-foreground">Fees</p>
          <p className="mt-1.5 text-[0.875rem] text-ink">
            Installment 2 of 3 — part payment
          </p>
        </div>
        <div className="border border-border p-3">
          <p className="label-mono text-muted-foreground">Latest results</p>
          <p className="mt-1.5 text-[0.875rem] text-ink">
            Term 2 report cards will be available in the parent portal.
          </p>
        </div>
      </div>
    </Chrome>
  );
}