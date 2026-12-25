const LOGO_LOCKUP_URL = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/d214d3ef3246107c0855644eb251b228_sqool-pilot-logo.png";

export default function AppHeaderLogo({ className = "" }) {
  return (
    <img
      src={LOGO_LOCKUP_URL}
      alt="Sqool Pilot"
      width={640}
      height={147}
      decoding="sync"
      fetchPriority="high"
      data-testid="app-header-logo"
      className={`block object-contain select-none ${className}`}
    />
  );
}
