// Bordered data panel. Borders carry the hierarchy; shadows are avoided so
// dense administrative screens stay calm.
export default function PlatformPanel({ title, meta, action, children, className = "", bodyClassName = "" }) {
  return (
    <section className={`border border-border bg-card ${className}`}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 px-4 py-3 border-b border-border">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-ink truncate">{title}</h2>
            {meta && <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{meta}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={bodyClassName || "p-4"}>{children}</div>
    </section>
  );
}