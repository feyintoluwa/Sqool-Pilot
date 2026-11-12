export default function LegalToc({ sections }) {
  return (
    <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
      <p className="label-mono mb-3 text-muted-foreground">On this page</p>
      <ol className="grid grid-cols-2 gap-x-4 gap-y-1.5 lg:grid-cols-1">
        {sections.map((s, i) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              className="group flex gap-2 py-0.5 text-[0.8125rem] leading-snug text-muted-foreground transition-colors hover:text-primary"
            >
              <span className="font-mono text-[0.6875rem] text-muted-foreground/60">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{s.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}