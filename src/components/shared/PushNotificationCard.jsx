import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import Icon from "@/components/ui/icon";
import { Loader2 } from "@/lib/icons";
import {
  getPushStatus,
  enableWebPush,
  disableWebPush,
  sendTestWebPush,
} from "@/lib/webPush";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

export default function PushNotificationCard({ schoolId, className = "" }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const s = await getPushStatus();
      setStatus(s);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleEnable = async () => {
    setBusy(true);
    try {
      await enableWebPush({ schoolId });
      toast.success("Push notifications enabled", {
        description: "You will now receive instant school alerts on this device.",
      });
      await refresh();
    } catch (err) {
      toast.error(err?.message || "Could not enable push notifications.");
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      await disableWebPush();
      toast.info("Push notifications turned off", {
        description: "This device will no longer receive Web Push alerts.",
      });
      await refresh();
    } catch (err) {
      toast.error(err?.message || "Could not turn off push notifications.");
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await sendTestWebPush();
      if ((res?.sent || 0) > 0) {
        toast.success("Test notification sent", {
          description: "Check your device notification shade.",
        });
      } else {
        toast.warning("No active push subscription received the test", {
          description: "Try turning push off and back on for this device.",
        });
      }
    } catch (err) {
      toast.error(err?.message || "Could not send test notification.");
    } finally {
      setTesting(false);
    }
  };

  if (loading || !status) return null;

  return (
    <section
      style={FONT_BODY}
      className={`bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] rounded-none overflow-hidden ${className}`}
    >
      <div className="h-0.5 w-full bg-[#0A52D4]" />
      <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className={`w-9 h-9 border flex items-center justify-center shrink-0 rounded-none ${
              status.subscribed
                ? "bg-[#DCFCE7] text-[#14532D] border-[#15803D]/30 dark:bg-[#14532D]/40 dark:text-[#86EFAC]"
                : "bg-[#DBE1FF] text-[#1B2E5F] border-[#0A52D4]/30 dark:bg-[#334477]/50 dark:text-[#DBE1FF]"
            }`}
          >
            <Icon
              name={status.subscribed ? "notifications_active" : "notifications"}
              style={{ fontSize: "20px" }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p
              style={FONT_HEADLINE}
              className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
            >
              {status.subscribed ? "Push notifications active" : "Instant push notifications"}
            </p>
            <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
              {status.needsHomeScreenInstall
                ? "Add Sqool Pilot to your iPhone Home Screen (Share → Add to Home Screen) to enable push alerts."
                : !status.supported
                  ? "This browser does not support Web Push notifications."
                  : status.permission === "denied"
                    ? "Notifications are blocked in your browser or device settings. Allow notifications for Sqool Pilot to enable."
                    : !status.configured
                      ? "Push delivery is ready once VAPID keys are added in Base44 app secrets."
                      : status.subscribed
                        ? "Attendance, report card, and school alerts are pushed directly to this device."
                        : "Get alerted right away for absences, published report cards, and school notices."}
            </p>
          </div>
        </div>

        {status.supported && !status.needsHomeScreenInstall && status.permission !== "denied" && (
          <div className="flex items-center gap-2 shrink-0">
            {status.subscribed ? (
              <>
                <button
                  type="button"
                  disabled={testing || busy}
                  onClick={handleTest}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[#003CA4] dark:text-[#B4C5FF] text-[12px] font-semibold rounded-none hover:bg-[#DBE1FF]/40 disabled:opacity-60"
                >
                  {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon name="send" style={{ fontSize: "15px" }} />}
                  <span>Send test</span>
                </button>
                <button
                  type="button"
                  disabled={busy || testing}
                  onClick={handleDisable}
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] text-[12px] font-semibold rounded-none hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>Turn off</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy || !status.configured}
                onClick={handleEnable}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Icon name="notifications_active" style={{ fontSize: "16px" }} />
                )}
                <span>Enable push</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
