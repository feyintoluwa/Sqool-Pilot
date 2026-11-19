import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  applyConsent,
  readCookieChoice,
  saveCookieChoice,
  OPEN_COOKIE_SETTINGS_EVENT,
} from "@/lib/cookieConsent";

export default function CookieConsentBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const saved = readCookieChoice();
    if (saved) {
      applyConsent(saved.accepted);
    } else {
      setOpen(true);
    }
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  const choose = (accepted) => {
    saveCookieChoice(accepted);
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[9999] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:px-0 sm:pb-0">
      <div className="ml-auto w-full border border-border-strong bg-surface shadow-[0_10px_30px_rgba(15,23,41,0.16)] sm:max-w-[380px]">
        <div className="h-[3px] bg-primary" />
        <div className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[0.8125rem] leading-snug text-ink">
              Accept the{" "}
              <Link
                to="/terms"
                className="font-medium text-primary underline underline-offset-2 hover:text-primary-deep"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                to="/privacy"
                className="font-medium text-primary underline underline-offset-2 hover:text-primary-deep"
              >
                Privacy Policy
              </Link>
            </p>
            <p className="mt-1 text-[0.75rem] leading-snug text-muted-foreground">
              Used to improve your experience and optimise performance.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              className="h-8 flex-1 rounded-[3px] px-3 text-[0.75rem] sm:flex-none"
              onClick={() => choose(false)}
            >
              Decline
            </Button>
            <Button
              className="h-8 flex-1 rounded-[3px] px-3 text-[0.75rem] sm:flex-none"
              onClick={() => choose(true)}
            >
              Accept
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}