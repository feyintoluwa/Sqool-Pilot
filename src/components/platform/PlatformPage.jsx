// Page shell for the platform administration area: a mono section label, a
// dense title row and an optional actions slot. Kept apart from the school
// PageHeader so platform styling stays independent of the school app.
export default function PlatformPage({ label, title, description, actions, children }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border">
        <div className="min-w-0">
          {label && <p className="label-mono text-primary mb-1.5">{label}</p>}
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink truncate">{title}</h1>
          {description && (
            <p className="text-xs sm:text-[13px] text-muted-foreground mt-1 max-w-2xl">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      {children}
    </div>
  );
}