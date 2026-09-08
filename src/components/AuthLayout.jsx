import React from "react";

const SQOOL_LOGO =
  "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png";

export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Brand Bar */}
      <header className="w-full bg-primary">
        <div className="h-20 flex items-center justify-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-primary-foreground/15 flex items-center justify-center shrink-0 ring-1 ring-primary-foreground/20">
            <img src={SQOOL_LOGO} alt="" className="h-8 w-8 object-contain" />
          </div>
          <span className="font-bold text-primary-foreground text-xl tracking-tight">
            Sqool Pilot
          </span>
        </div>
      </header>

      {/* Centered form */}
      <div className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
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
  );
}