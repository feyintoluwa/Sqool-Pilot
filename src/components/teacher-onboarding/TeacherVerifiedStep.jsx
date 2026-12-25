import { CheckCircle, School, LogIn } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

export default function TeacherVerifiedStep({ schoolName, teacherName, onContinue, onLogin, onBack }) {
  useStatusBarTint("#0A52D4");

  return (
    <div
      style={FONT_BODY}
      className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col sm:items-center sm:justify-center sm:py-8"
    >
      <div className="w-full sm:max-w-[440px] flex-1 sm:flex-none flex flex-col bg-[#F4F7FC] dark:bg-[#11131B] sm:border sm:border-[#C3C6D7] sm:dark:border-[#434654]">
        <header
          className="bg-[#0A52D4] text-white px-4 sm:px-6 pb-6 flex flex-col gap-5"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1.25rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
              SQOOL PILOT · TEACHER
            </span>
            <span className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] border border-[#15803D]/30 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase">
              Verified
            </span>
          </div>

          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-none bg-[#DCFCE7] border border-[#15803D]/30 flex items-center justify-center shrink-0">
              <CheckCircle className="h-6 w-6 text-[#15803D]" />
            </div>
            <div>
              <h1 style={FONT_HEADLINE} className="text-[24px] leading-[30px] font-bold text-white">
                Invitation verified
              </h1>
              <p className="text-[14px] leading-[20px] text-white/95 mt-1">
                You&apos;ve been invited to join as a teacher.
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-4 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-[#0A52D4] dark:text-[#B4C5FF]">
                <School className="h-5 w-5 shrink-0" />
                <span style={FONT_HEADLINE} className="text-[17px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                  {schoolName}
                </span>
              </div>
              <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                Role: <strong className="text-[#191B23] dark:text-[#E1E2ED]">Teacher</strong>
              </p>
              {teacherName && (
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
                  Invited for: <strong className="text-[#191B23] dark:text-[#E1E2ED]">{teacherName}</strong>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onContinue}
                className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100"
              >
                <span>Continue</span>
                <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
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

            <button
              type="button"
              onClick={onLogin}
              className="pt-3 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline w-full"
            >
              <LogIn className="h-4 w-4" />
              <span>Already have an account? Sign in</span>
            </button>
          </section>
        </main>
      </div>
    </div>
  );
}
