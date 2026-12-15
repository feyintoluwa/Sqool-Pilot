const LOGO_MARK_URL = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png";

export default function AppHeaderLogo({ className = "" }) {
  return (
    <span
      role="img"
      aria-label="Sqool Pilot"
      data-testid="app-header-logo"
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      <img
        src={LOGO_MARK_URL}
        alt=""
        width="36"
        height="36"
        decoding="async"
        fetchPriority="high"
        className="h-9 w-9 shrink-0 object-contain"
      />
      <span
        style={{ fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' }}
        className="text-[1.15rem] sm:text-[1.3rem] font-bold tracking-[-0.02em] leading-none text-[#0A52D4] dark:text-[#B4C5FF] whitespace-nowrap"
      >
        SQOOL PILOT
      </span>
    </span>
  );
}