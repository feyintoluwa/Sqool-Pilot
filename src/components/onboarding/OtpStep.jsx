import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";

const EXPIRY_SECONDS = 299;
const RESEND_COOLDOWN_SECONDS = 30;

function formatTimer(totalSeconds) {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.max(0, totalSeconds) % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function OtpStep({ email, onVerify, onBack, onChangeEmail, loading, error }) {
  useStatusBarTint("#0A52D4");

  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [expirySeconds, setExpirySeconds] = useState(EXPIRY_SECONDS);
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [resendMsg, setResendMsg] = useState("");
  const [resendFailed, setResendFailed] = useState(false);
  const inputRefs = useRef([]);

  useEffect(() => {
    if (expirySeconds <= 0) return undefined;
    const timer = setTimeout(() => setExpirySeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [expirySeconds]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const otp = digits.join("");
  const canVerify = otp.length === 6 && !loading;

  const handleDigitChange = (idx, rawValue) => {
    const clean = String(rawValue || "").replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[idx] = "";
        return next;
      });
      return;
    }

    // Handle multi-digit input (e.g. mobile SMS/email autofill)
    if (clean.length > 1) {
      const slice = clean.slice(0, 6);
      setDigits(() => {
        const next = ["", "", "", "", "", ""];
        for (let i = 0; i < slice.length; i += 1) next[i] = slice[i];
        return next;
      });
      const focusIdx = Math.min(slice.length, 5);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[idx] = clean[0];
      return next;
    });
    if (idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx, e) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = (e.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i += 1) next[i] = pasted[i];
    setDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleResend = async () => {
    if (sending || cooldown > 0 || !email) return;
    setSending(true);
    setResendFailed(false);
    setResendMsg("");
    try {
      await base44.auth.resendOtp(email);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setExpirySeconds(EXPIRY_SECONDS);
      setResendMsg("A new 6-digit code is on its way to your inbox.");
    } catch (err) {
      setResendFailed(true);
      setResendMsg(err?.message || "We couldn't send a new code. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canVerify) return;
    onVerify(otp);
  };

  return (
    <div
      style={FONT_BODY}
      className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col sm:items-center sm:justify-center sm:py-8"
    >
      <div className="w-full sm:max-w-[440px] flex-1 sm:flex-none flex flex-col bg-[#F4F7FC] dark:bg-[#11131B] sm:border sm:border-[#C3C6D7] sm:dark:border-[#434654]">
        {/* Royal Blue Brand Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 sm:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1.25rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
                SQOOL PILOT
              </span>
              <span className="text-[14px] leading-[20px] text-white/95">
                School Onboarding
              </span>
            </div>
            <span className="px-2.5 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
              Verification
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Verify your email
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Enter the 6-digit verification code sent to your account email.
            </p>
          </div>
        </header>

        {/* Verification Code Section */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>VERIFICATION CODE</span>

            {/* Recipient Email Box */}
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] border border-[#0A52D4]/20 flex items-center justify-center shrink-0 rounded-none">
                <Icon name="mark_email_read" style={{ fontSize: "20px" }} />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className={LABEL_CLS}>SENT TO ACCOUNT EMAIL</span>
                <span
                  style={FONT_MONO}
                  className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums break-all"
                >
                  {email}
                </span>
              </div>
            </div>

            {error && (
              <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
                {error}
              </div>
            )}

            {resendMsg && (
              <div
                className={`border px-3 py-2 text-[12px] leading-[16px] rounded-none ${
                  resendFailed
                    ? "border-[#BA1A1A]/40 bg-[#FFDAD6] text-[#93000A] dark:bg-red-950/40 dark:text-[#FFDAD6]"
                    : "border-[#15803D]/40 bg-[#DCFCE7]/45 text-[#14532D] dark:bg-emerald-950/30 dark:text-emerald-200"
                }`}
              >
                {resendMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {/* 6-Digit Code Inputs */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="otp-0" className={LABEL_CLS}>
                  6-DIGIT VERIFICATION CODE{" "}
                  <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <div
                  className="grid grid-cols-6 gap-2"
                  role="group"
                  aria-label="6-digit verification code"
                >
                  {digits.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`otp-${idx}`}
                      ref={(el) => {
                        inputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={idx === 0 ? 6 : 1}
                      autoComplete={idx === 0 ? "one-time-code" : "off"}
                      aria-label={`Digit ${idx + 1}`}
                      value={digit}
                      onChange={(e) => handleDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(idx, e)}
                      onPaste={handlePaste}
                      style={FONT_HEADLINE}
                      className="w-full h-12 text-center text-[20px] font-bold text-[#191B23] dark:text-[#E1E2ED] tabular-nums border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] focus:border-[#0A52D4] focus:outline-none rounded-none"
                    />
                  ))}
                </div>
              </div>

              {/* Expiry & Resend Row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <Icon
                    name="schedule"
                    style={{ fontSize: "16px" }}
                    className="text-[#434654] dark:text-[#C3C6D7]"
                  />
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Expires in{" "}
                    <span
                      style={FONT_MONO}
                      className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                    >
                      {formatTimer(expirySeconds)}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={sending || cooldown > 0}
                  className="text-[13px] leading-[18px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline disabled:opacity-60 disabled:no-underline"
                >
                  {sending
                    ? "Sending…"
                    : cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : "Resend code"}
                </button>
              </div>

              {/* Actions */}
              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={!canVerify}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Icon name="verified_user" style={{ fontSize: "18px" }} />
                      <span>Verify email &amp; continue</span>
                    </>
                  )}
                </button>

                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full h-10 inline-flex items-center justify-center px-4 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] transition-colors duration-100"
                  >
                    Back
                  </button>
                )}
              </div>
            </form>

            {/* Footer Navigation */}
            <div className="pt-3 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Wrong email address?
              </span>
              <button
                type="button"
                onClick={onChangeEmail || onBack}
                className="text-[13px] leading-[18px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
              >
                Change email
              </button>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
