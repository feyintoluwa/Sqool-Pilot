import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import GoogleIcon from "./GoogleIcon";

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

      <button
        type="button"
        onClick={handleProvider("google")}
        disabled={!!pendingProvider}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-input bg-transparent text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50"
      >
        {pendingProvider === "google" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <GoogleIcon />
        )}
        Continue with Google
      </button>

      {dividerPosition === "below" && divider}
    </div>
  );
}