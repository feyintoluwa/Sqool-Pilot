import { useState } from "react";
import { Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";

export default function TeacherInviteCodeStep({ inviteCode, onChange, onVerify, onBack, loading, error }) {
  useStatusBarTint("#0A52D4");
  const [localError, setLocalError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) {
      setLocalError("Please enter your invitation code.");
      return;
    }
    setLocalError("");
    onVerify();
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
              Step 1 · Invite
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Enter your school invitation
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Enter the invitation code provided by your school administrator to join your campus.
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>INVITATION CODE</span>

            {(localError || error) && (
              <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
                {localError || error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="teacher-invite-code" className={LABEL_CLS}>
                  SCHOOL INVITATION CODE <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <input
                  id="teacher-invite-code"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => {
                    onChange(e.target.value.toUpperCase());
                    setLocalError("");
                  }}
                  placeholder="SP-82K91"
                  style={FONT_MONO}
                  autoFocus
                  className="w-full h-12 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 text-center text-[18px] font-bold tracking-[0.2em] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Verify code</span>
                      <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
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

            <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] text-center border-t border-[#C3C6D7] dark:border-[#434654] pt-3">
              Don&apos;t have a code? Contact your school administrator.
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
