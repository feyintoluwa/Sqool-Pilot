import { ArrowLeft } from "@/lib/icons";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";

export default function OnboardingShell({ title, subtitle, children, onBack, footer, notice }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="w-full border-b border-border">
        <div className="h-16 flex items-center justify-center px-4">
          <AppHeaderLogo className="w-[48vw] max-w-64 h-auto" />
        </div>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[480px]">
          {onBack && (
            <button onClick={onBack} className="mb-4 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
          )}
          {notice}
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