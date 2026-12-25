import { Sun, Moon, Building2, Check, Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";

const MODES = [
  { value: "day", label: "Day school", hint: "Students go home at the end of each school day", Icon: Sun },
  { value: "boarding", label: "Boarding school", hint: "Students live on campus during the term", Icon: Moon },
  { value: "day_boarding", label: "Day & Boarding", hint: "Both day students and boarders attend your school", Icon: Building2 },
];

export default function SchoolModeStep({ data, onChange, onNext, onBack, loading, error, notice }) {
  useStatusBarTint("#0A52D4");
  const set = (patch) => onChange({ ...data, ...patch });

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
                School Setup
              </span>
            </div>
            <span className="px-2.5 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
              School Mode · 3 of 3
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              How does your school run?
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Tell us how your school operates and what it stands for.
            </p>
          </div>
        </header>

        {/* Form Surface */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-5">
            {notice}

            {error && (
              <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <label className={LABEL_CLS}>
                TYPE OF SCHOOL <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
              </label>
              <div className="flex flex-col gap-2">
                {MODES.map(({ value, label, hint, Icon: ModeIcon }) => {
                  const active = data.school_mode === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => set({ school_mode: value })}
                      aria-pressed={active}
                      className={`border p-3.5 rounded-none text-left flex items-start gap-3 transition-colors duration-100 ease-out ${
                        active
                          ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23]"
                          : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]"
                      }`}
                    >
                      <div
                        className={`h-9 w-9 rounded-none flex items-center justify-center shrink-0 ${
                          active
                            ? "bg-[#0A52D4] text-white"
                            : "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]"
                        }`}
                      >
                        <ModeIcon className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">{label}</p>
                        <p className="mt-0.5 text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">{hint}</p>
                      </div>
                      {active && <Check className="h-4 w-4 text-[#0A52D4] shrink-0 mt-1" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="school-motto" className={LABEL_CLS}>
                SCHOOL MOTTO <span className="text-[#737686] font-normal normal-case tracking-normal">(optional)</span>
              </label>
              <input
                id="school-motto"
                value={data.motto || ""}
                onChange={(e) => set({ motto: e.target.value })}
                placeholder="e.g. Knowledge, Integrity, Service"
                maxLength={120}
                className={INPUT_CLS}
              />
              <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                It appears on report cards and school documents.
              </p>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                disabled={!data.school_mode || loading}
                onClick={() => onNext({ school_mode: data.school_mode, motto: (data.motto || "").trim() })}
                className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Finish setup</span>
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
          </section>
        </main>
      </div>
    </div>
  );
}
