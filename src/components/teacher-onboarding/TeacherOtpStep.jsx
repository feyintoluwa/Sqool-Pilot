import { useState } from "react";
import { Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import ResendCodeButton from "@/components/shared/ResendCodeButton";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";

export default function TeacherOtpStep({
  email,
  onVerify,
  onBack,
  onChangeEmail,
  needsPassword = false,
  loading,
  error,
}) {
  useStatusBarTint("#0A52D4");
  const [otp, setOtp] = useState("");
  const [fallbackPassword, setFallbackPassword] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading || otp.length < 6) return;
    if (needsPassword && !fallbackPassword) return;
    onVerify(otp, fallbackPassword);
  };

  return (
    <div
      style={FONT_BODY}
      className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col sm:items-center sm:justify-center sm:py-8"
    >
      <div className="w-full sm:max-w-[440px] flex-1 sm:flex-none flex flex-col bg-[#F4F7FC] dark:bg-[#11131B] sm:border sm:border-[#C3C6D7] sm:dark:border-[#434654]">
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
                Teacher Onboarding
              </span>
            </div>
            <span className="px-2.5 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
              Step 4 · Verify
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
              We sent a 6-digit verification code to <strong>{email}</strong>.
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>EMAIL VERIFICATION</span>

            {error && (
              <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="teacher-otp" className={LABEL_CLS}>
                  6-DIGIT VERIFICATION CODE <span className="text-[#BA1A1A]">*</span>
                </label>
                <input
                  id="teacher-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D+/g, "").slice(0, 6))}
                  placeholder="123456"
                  style={FONT_MONO}
                  autoFocus
                  className="w-full h-12 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 text-center text-[20px] font-bold tracking-[0.35em] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              {needsPassword && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="teacher-otp-password" className={LABEL_CLS}>
                    CONFIRM YOUR PASSWORD <span className="text-[#BA1A1A]">*</span>
                  </label>
                  <input
                    id="teacher-otp-password"
                    type="password"
                    autoComplete="current-password"
                    value={fallbackPassword}
                    onChange={(e) => setFallbackPassword(e.target.value)}
                    placeholder="Re-enter the password you created"
                    className="w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  />
                </div>
              )}

              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={loading || otp.length < 6 || (needsPassword && !fallbackPassword)}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Icon name="verified_user" style={{ fontSize: "18px" }} />
                      <span>Verify and continue</span>
                    </>
                  )}
                </button>

                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full h-10 inline-flex items-center justify-center px-4 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] transition-colors duration-100"
                  >
                    Back
                  </button>
                )}
              </div>

              <ResendCodeButton email={String(email || "").trim().toLowerCase()} />
            </form>

            <div className="pt-3 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
              <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Wrong email address?
              </span>
              <button
                type="button"
                onClick={onChangeEmail || onBack}
                className="text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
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
