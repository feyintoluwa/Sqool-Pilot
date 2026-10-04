// CSS-built attendance illustration matching the Lovable landing page design
export default function AttendanceIllustration() {
  return (
    <div className="relative">
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
          <span className="text-xs font-medium tracking-wide text-muted-foreground">ATTENDANCE / JSS 1A</span>
          <div className="flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
            <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
          </div>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs text-muted-foreground">Register · 32 students</p>
          <p className="text-2xl font-bold font-mono mt-1">30 PRESENT</p>

          <div className="mt-4 flex gap-2">
            <span className="text-xs font-semibold px-3 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">PRESENT</span>
            <span className="text-xs font-semibold px-3 py-1 rounded-md bg-red-50 text-red-700 border border-red-200">ABSENT</span>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-medium">GEOFENCED CLOCK-IN: ON</span>
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground mt-3 italic">
        Interface illustration of the Sqool Pilot Attendance / JSS 1A view.
      </p>
    </div>
  );
}