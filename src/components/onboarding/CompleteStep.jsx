import { CheckCircle } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";

export default function CompleteStep({ schoolName, username, summary, schoolMode, motto, onGoToDashboard }) {
  useStatusBarTint("#0A52D4");
  const modeLabel =
    schoolMode === "day_boarding"
      ? "Day & Boarding"
      : schoolMode === "boarding"
        ? "Boarding"
        : schoolMode === "day"
          ? "Day"
          : "—";

  return (
    <div
      style={FONT_BODY}
      className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col sm:items-center sm:justify-center sm:py-8"
    >
      <div className="w-full sm:max-w-[440px] flex-1 sm:flex-none flex flex-col bg-[#F4F7FC] dark:bg-[#11131B] sm:border sm:border-[#C3C6D7] sm:dark:border-[#434654]">
        {/* Royal Blue Brand Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 sm:px-6 pb-6 flex flex-col gap-5"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1.25rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
              SQOOL PILOT
            </span>
            <span className="px-2.5 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
              Complete
            </span>
          </div>

          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-none bg-[#DCFCE7] border border-[#15803D]/30 flex items-center justify-center shrink-0">
              <CheckCircle className="h-6 w-6 text-[#15803D]" />
            </div>
            <div className="min-w-0">
              <h1
                style={FONT_HEADLINE}
                className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-white text-balance"
              >
                Your school is ready
              </h1>
              <p className="text-[14px] leading-[20px] text-white/95 mt-1 text-pretty">
                Your Sqool Pilot workspace for {schoolName} has been created.
              </p>
            </div>
          </div>
        </header>

        {/* Summary Surface */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>WORKSPACE SUMMARY</span>

            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              <div className="flex justify-between gap-4 px-3.5 py-2.5">
                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">School</span>
                <span className="text-[13px] font-semibold text-right text-[#191B23] dark:text-[#E1E2ED]">{schoolName}</span>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2.5">
                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Username</span>
                <span style={FONT_MONO} className="text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">{username}</span>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2.5">
                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">Classes</span>
                <span className="text-[13px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED]">{summary.classes}</span>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2.5">
                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">School type</span>
                <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">{modeLabel}</span>
              </div>
              {motto && (
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7] shrink-0">Motto</span>
                  <span className="text-[13px] font-semibold text-right text-[#191B23] dark:text-[#E1E2ED]">{motto}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onGoToDashboard}
              className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100"
            >
              <span>Go to my school dashboard</span>
              <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
            </button>
          </section>
        </main>
      </div>
    </div>
  );
}
