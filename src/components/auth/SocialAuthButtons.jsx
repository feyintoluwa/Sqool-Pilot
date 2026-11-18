import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import GoogleIcon from "./GoogleIcon";

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor">
      <path d="M16.36 12.78c.02 2.3 2.02 3.07 2.04 3.08-.02.05-.32 1.1-1.06 2.18-.64.94-1.3 1.87-2.35 1.89-1.03.02-1.36-.61-2.53-.61-1.18 0-1.54.59-2.52.63-1.01.04-1.79-.99-2.44-1.93-1.32-1.92-2.33-5.43-.97-7.79.67-1.17 1.87-1.91 3.17-1.93.99-.02 1.92.66 2.52.66.6 0 1.74-.82 2.93-.7.5.02 1.9.2 2.8 1.51-.07.05-1.67.98-1.65 2.92M14.5 6.5c.55-.67.92-1.6.82-2.52-.79.03-1.75.53-2.32 1.2-.51.6-.96 1.54-.84 2.45.88.07 1.78-.45 2.34-1.13" />
    </svg>
  );
}

export default function SocialAuthButtons({
  returnTo = "/",
  actionLabel = "Sign in",
  dividerLabel = "Or continue with",
  dividerPosition = "above",
}) {
  const [pendingProvider, setPendingProvider] = useState(null);

  const handleProvider = (provider) => async () => {
    if (pendingProvider) return;
    setPendingProvider(provider);
    try {
      await base44.auth.loginWithProvider(provider, returnTo);
    } catch {
      setPendingProvider(null);
    }
  };

  const divider = (
    <div className="relative my-1">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center">
        <span className="bg-card px-3 text-xs text-muted-foreground">
          {dividerLabel}
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {dividerPosition === "above" && divider}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handleProvider("google")}
          disabled={!!pendingProvider}
          className="inline-flex items-center justify-center gap-2 h-11 rounded-lg border border-input bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground transition-colors disabled:pointer-events-none disabled:opacity-50 text-sm font-medium"
        >
          {pendingProvider === "google" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <GoogleIcon />
          )}
          Google
        </button>

        <button
          type="button"
          onClick={handleProvider("apple")}
          disabled={!!pendingProvider}
          className="inline-flex items-center justify-center gap-2 h-11 rounded-lg border border-input bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground transition-colors disabled:pointer-events-none disabled:opacity-50 text-sm font-medium"
        >
          {pendingProvider === "apple" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <AppleIcon />
          )}
          Apple
        </button>
      </div>

      {dividerPosition === "below" && divider}
    </div>
  );
}