import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "lucide-react";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor">
      <path d="M16.36 12.78c.02 2.3 2.02 3.07 2.04 3.08-.02.05-.32 1.1-1.06 2.18-.64.94-1.3 1.87-2.35 1.89-1.03.02-1.36-.61-2.53-.61-1.18 0-1.54.59-2.52.63-1.01.04-1.79-.99-2.44-1.93-1.32-1.92-2.33-5.43-.97-7.79.67-1.17 1.87-1.91 3.17-1.93.99-.02 1.92.66 2.52.66.6 0 1.74-.82 2.93-.7.5.02 1.9.2 2.8 1.51-.07.05-1.67.98-1.65 2.92M14.5 6.5c.55-.67.92-1.6.82-2.52-.79.03-1.75.53-2.32 1.2-.51.6-.96 1.54-.84 2.45.88.07 1.78-.45 2.34-1.13" />
    </svg>
  );
}

export default function SocialAuthButtons({ returnTo = "/", actionLabel = "Sign in" }) {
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

  return (
    <div className="space-y-3">
      <div className="relative my-1">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-card px-3 text-xs text-muted-foreground">
            Or continue with
          </span>
        </div>
      </div>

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
    </div>
  );
}