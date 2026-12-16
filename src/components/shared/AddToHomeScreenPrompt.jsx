import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { isIosDevice, isStandalonePwa } from "@/lib/webPush";
import Icon from "@/components/ui/icon";
import { toast } from "sonner";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

const STORAGE_PREFIX = "sqoolpilot_a2hs_dismissed_";

function hasDismissed(userId) {
  if (!userId) return true;
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}${userId}`) === "1";
  } catch {
    return false;
  }
}

function markDismissed(userId) {
  if (!userId) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, "1");
  } catch {
    /* ignore storage errors */
  }
}

export default function AddToHomeScreenPrompt() {
  const { isAuthenticated, user } = useAuth();
  const { status, context } = useAuthorization();

  const [visible, setVisible] = useState(false);
  const [platformTab, setPlatformTab] = useState(() => (isIosDevice() ? "ios" : "android"));
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      if (user?.id) markDismissed(user.id);
      setVisible(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setVisible(false);
      return;
    }
    if (status !== "ready" || !context?.account_type) return;
    if (context.auth_state !== "active") return;
    if (isStandalonePwa()) return;
    if (hasDismissed(user.id)) return;

    setPlatformTab(isIosDevice() ? "ios" : "android");
    const timer = setTimeout(() => setVisible(true), 600);
    return () => clearTimeout(timer);
  }, [isAuthenticated, user?.id, status, context?.account_type, context?.auth_state]);

  const handleDismiss = () => {
    markDismissed(user?.id);
    setVisible(false);
  };

  const handleInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === "accepted") {
          toast.success("Sqool Pilot installed to your home screen");
        }
      } catch {
        /* ignore */
      }
      setDeferredPrompt(null);
      markDismissed(user?.id);
      setVisible(false);
      return;
    }

    toast.info("Open your browser menu and tap 'Add to Home screen' to install Sqool Pilot.");
    markDismissed(user?.id);
    setVisible(false);
  };

  if (!visible) return null;

  const displayName =
    context?.display_name ||
    user?.full_name ||
    `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
    "there";
  const schoolName = context?.school_name || "Sqool Pilot";

  return (
    <div style={FONT_BODY} className="fixed inset-0 z-[115] flex flex-col justify-end items-center">
      {/* Flat Dimmed Scrim */}
      <div
        aria-hidden="true"
        onClick={handleDismiss}
        className="absolute inset-0 bg-[#191B23]/55"
      />

      {/* Add to Home Screen Bottom Pop-up */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="a2hs-title"
        className="relative z-10 w-full max-w-[440px] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] border-t-4 border-t-[#0A52D4] border-x border-[#C3C6D7] dark:border-[#434654] px-4 pt-6 flex flex-col gap-4 rounded-none shadow-2xl"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.5rem)" }}
      >
        {/* Welcome Header */}
        <div className="flex flex-col gap-1">
          <h2
            id="a2hs-title"
            style={FONT_HEADLINE}
            className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
          >
            Welcome, {displayName}
          </h2>
          <p className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
            One quick thing to get the most out of {schoolName}:
          </p>
        </div>

        {/* Platform Switcher */}
        <div
          className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]"
          role="tablist"
          aria-label="Browser instructions"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === "ios"}
            onClick={() => setPlatformTab("ios")}
            className={`py-1.5 px-2 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none transition-colors duration-100 ${
              platformTab === "ios"
                ? "bg-[#0A52D4] text-white"
                : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23]"
            }`}
          >
            iOS Safari
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === "android"}
            onClick={() => setPlatformTab("android")}
            className={`py-1.5 px-2 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase border-l border-[#C3C6D7] dark:border-[#434654] rounded-none transition-colors duration-100 ${
              platformTab === "android"
                ? "bg-[#0A52D4] text-white"
                : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23]"
            }`}
          >
            Android Chrome
          </button>
        </div>

        {/* Instruction Block: iOS Safari */}
        {platformTab === "ios" ? (
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] border border-[#0A52D4]/20 flex items-center justify-center shrink-0 rounded-none">
              <Icon name="add_to_home_screen" style={{ fontSize: "22px" }} />
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <h3
                style={FONT_HEADLINE}
                className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Add to Home Screen
              </h3>
              <p className="text-[12px] leading-[18px] text-[#434654] dark:text-[#C3C6D7]">
                In Safari, tap the Share button{" "}
                <span className="inline-flex items-center justify-center w-5 h-5 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] align-middle mx-0.5 text-[#0A52D4] dark:text-[#B4C5FF]">
                  <Icon name="ios_share" style={{ fontSize: "14px" }} />
                </span>{" "}
                at the bottom of the screen, then choose{" "}
                <strong className="text-[#191B23] dark:text-[#E1E2ED] font-semibold">
                  Add to Home Screen
                </strong>
                .
              </p>
            </div>
          </div>
        ) : (
          /* Instruction Block: Android Chrome */
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] border border-[#0A52D4]/20 flex items-center justify-center shrink-0 rounded-none">
              <Icon name="install_mobile" style={{ fontSize: "22px" }} />
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <h3
                style={FONT_HEADLINE}
                className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Install {schoolName}
              </h3>
              <p className="text-[12px] leading-[18px] text-[#434654] dark:text-[#C3C6D7]">
                Tap{" "}
                <strong className="text-[#191B23] dark:text-[#E1E2ED] font-semibold">
                  Install app
                </strong>{" "}
                below, or open Chrome&apos;s menu{" "}
                <span className="inline-flex items-center justify-center w-5 h-5 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] align-middle mx-0.5 text-[#0A52D4] dark:text-[#B4C5FF]">
                  <Icon name="more_vert" style={{ fontSize: "14px" }} />
                </span>{" "}
                and choose{" "}
                <strong className="text-[#191B23] dark:text-[#E1E2ED] font-semibold">
                  Add to Home screen
                </strong>
                .
              </p>
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-4 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
          >
            Not now
          </button>
          {platformTab === "android" && (
            <button
              type="button"
              onClick={handleInstall}
              className="px-4 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
            >
              Install app
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
