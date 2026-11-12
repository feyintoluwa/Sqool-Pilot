// One platform metric. Numerical values use the mono face so columns of
// figures align across the dashboard.
export default function StatTile({ label, value, hint, tone = "default", unavailable = false }) {
  const toneClass =
    tone === "danger"
      ? "text-destructive"
      : tone === "warning"
        ? "text-amber-600"
        : tone === "success"
          ? "text-emerald-600"
          : "text-ink";

  return (
    <div className="border border-border bg-card px-3.5 py-3">
      <p className="label-mono text-muted-foreground truncate">{label}</p>
      <p className={`mt-2 font-mono text-xl sm:text-2xl font-semibold leading-none tabular-nums ${toneClass}`}>
        {unavailable ? <span className="text-[13px] font-normal text-muted-foreground">Unavailable</span> : value}
      </p>
      {hint && <p className="mt-1.5 text-[11px] text-muted-foreground leading-snug">{hint}</p>}
    </div>
  );
}