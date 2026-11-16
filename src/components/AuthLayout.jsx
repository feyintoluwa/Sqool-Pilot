import React from "react";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";

export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Brand Bar */}
      <header className="w-full bg-background border-b border-border" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="h-16 flex items-center justify-center px-4">
          <AppHeaderLogo className="w-[48vw] max-w-64 h-auto" />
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