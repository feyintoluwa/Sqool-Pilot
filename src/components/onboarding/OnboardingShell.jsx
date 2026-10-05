import { ArrowLeft } from "@/lib/icons";

const SQOOL_LOGO = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/ed5e87d34_FullSPLogoSVG.svg";

export default function OnboardingShell({ title, subtitle, children, onBack, footer }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="w-full border-b border-border">
        <div className="h-16 flex items-center justify-center px-4">
          <img src={SQOOL_LOGO} alt="Sqool Pilot" className="h-8" />
        </div>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[480px]">
          {onBack && (
            <button onClick={onBack} className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
          )}
          {title && (
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
              {subtitle && <p className="text-muted-foreground mt-1.5 text-sm">{subtitle}</p>}
            </div>
          )}
          {children}
          {footer && <div className="mt-4 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </div>
    </div>
  );
}