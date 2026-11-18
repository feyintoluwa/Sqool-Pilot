import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import GoogleIcon from "./GoogleIcon";

/**
 * Google sign-up placed at the start of an account-creation journey.
 * Hands off to the platform Google login and returns to `returnTo`, where the
 * journey picks the account up with the name and email already filled in.
 */
export default function GoogleSignUpButton({
  returnTo,
  label = "Sign up with Google",
  dividerLabel = "Or create an account with email",
  surface = "bg-card",
  className = "",
}) {
  const [pending, setPending] = useState(false);

  const handleClick = async () => {
    if (pending) return;
    setPending(true);
    try {
      await base44.auth.loginWithProvider("google", returnTo);
    } catch {
      setPending(false);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="inline-flex h-12 w-full items-center justify-center gap-2.5 border border-border bg-card text-sm font-medium text-foreground transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon className="h-4 w-4" />}
        {label}
      </button>

      {dividerLabel && (
        <div className="relative mt-5">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center">
            <span className={`${surface} px-3 text-xs text-muted-foreground`}>{dividerLabel}</span>
          </div>
        </div>
      )}
    </div>
  );
}