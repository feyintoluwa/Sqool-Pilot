export default function LegalNotice() {
  return (
    <div className="border border-border bg-surface-sunken px-4 py-3.5">
      <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
        <span className="label-mono mr-2 text-ink">Note</span>
        This page describes how Sqool Pilot works today, in plain language. It is not legal advice
        and should be reviewed by Nigerian legal counsel before a school relies on it.
      </p>
    </div>
  );
}

export function PendingDetail({ children }) {
  return (
    <p className="mt-4 border-l-2 border-warning/70 bg-warning/5 px-3 py-2 text-[0.875rem] leading-relaxed text-ink/75">
      <span className="label-mono mr-2 text-warning">For review</span>
      {children}
    </p>
  );
}