import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

const COOLDOWN_SECONDS = 30;

export default function ResendCodeButton({ email, className = "" }) {
  const [seconds, setSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const handleResend = async () => {
    if (sending || seconds > 0) return;
    setSending(true);
    setFailed(false);
    setMessage("");
    try {
      await base44.auth.resendOtp(email);
      setSeconds(COOLDOWN_SECONDS);
      setMessage("A new code is on its way to your inbox.");
    } catch (err) {
      setFailed(true);
      setMessage(err?.message || "We couldn't send a new code. Try again.");
    }
    setSending(false);
  };

  return (
    <div className={`text-center ${className}`}>
      <p className="text-sm text-muted-foreground">
        Didn't get the code?{" "}
        {seconds > 0 ? (
          <span className="font-medium">Resend in {seconds}s</span>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            disabled={sending}
            className="font-semibold text-primary hover:underline disabled:opacity-60"
          >
            {sending ? "Sending..." : "Resend code"}
          </button>
        )}
      </p>
      {message && (
        <p className={`mt-2 text-xs ${failed ? "text-destructive" : "text-success"}`}>{message}</p>
      )}
    </div>
  );
}