import { useEffect, useState } from "react";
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
    <div className="fixed inset-x-0 bottom-0 z-[9999] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="mx-auto w-full max-w-[900px] border border-border-strong bg-surface shadow-[0_-8px_30px_rgba(15,23,41,0.12)]">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5">
          <div className="min-w-0">
            <p className="label-mono text-primary">Cookies</p>
            <p className="mt-2 text-[0.9375rem] font-semibold leading-snug text-ink">
              Can we use cookies on your device?
            </p>
            <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
              We use essential cookies to keep Sqool Pilot working and, with your permission,
              cookies that help us understand how the site is used. You can change your choice
              any time from the footer.
            </p>
          </div>
          <div className="flex shrink-0 gap-2 sm:w-[260px]">
            <Button
              variant="outline"
              className="h-10 flex-1 rounded-[3px] px-4 text-[0.875rem]"
              onClick={() => choose(false)}
            >
              Decline
            </Button>
            <Button
              className="h-10 flex-1 rounded-[3px] px-4 text-[0.875rem]"
              onClick={() => choose(true)}
            >
              Accept all
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}