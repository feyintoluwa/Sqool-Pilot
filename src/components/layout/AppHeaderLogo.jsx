const LOGO_URL = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/44da6c7fd_FullSPLogoSVG.svg";

export default function AppHeaderLogo({ className }) {
  return (
    <svg
      viewBox="70 525 1280 310"
      width="1280"
      height="310"
      role="img"
      aria-label="Sqool Pilot"
      data-testid="app-header-logo"
      className={className}
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Crop only the empty export canvas, keeping the uploaded artwork intact. */}
      <image href={LOGO_URL} x="0" y="0" width="1500" height="1500" />
    </svg>
  );
}