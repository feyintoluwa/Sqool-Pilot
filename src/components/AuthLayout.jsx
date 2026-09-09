import React from "react";

const SQOOL_LOGO =
  "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png";

export default function AuthLayout({ icon: Icon, title, subtitle, footer, illustration, children }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Brand Bar */}
      <header className="w-full bg-background border-b border-border">
        <div className="h-16 flex items-center justify-center gap-2.5 px-4">
          <img src={SQOOL_LOGO} alt="Sqool Pilot" className="h-9 w-9 object-contain shrink-0" />
          <span className="font-bold text-foreground text-xl tracking-tight">
            Sqool Pilot
          </span>
        </div>
      </header>

      {/* Centered form with optional illustration aside */}
      <div className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className={illustration ? "w-full max-w-5xl flex flex-col lg:flex-row gap-8 lg:gap-12 items-center" : "w-full max-w-[480px]"}>
          {illustration && (
            <div className="hidden lg:flex flex-1 items-center justify-center">
              <img src={illustration} alt="" className="max-w-sm w-full object-contain" />
            </div>
          )}
          <div className="w-full max-w-[480px]">
            <div className="bg-card rounded-lg border border-border p-6 sm:p-8">
              <div className="mb-6">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
                {subtitle && (
                  <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>
                )}
              </div>
              {children}
            </div>

            {footer && (
              <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3.5 text-center text-sm text-foreground">
                {footer}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}