import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { NIGERIA_STATES, getLgasForState } from "@/lib/nigeriaLgas";
import { upperName } from "@/lib/nameCase";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";
const SELECT_CLS =
  "w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none disabled:opacity-60";

export default function SchoolDetailsStep({ data, onChange, onNext, onBack, notice }) {
  useStatusBarTint("#0A52D4");

  const lgas = getLgasForState(data.state);
  // Keep a previously saved value visible if it isn't an official LGA
  const legacyCity = data.city && !lgas.includes(data.city) ? data.city : null;
  const canContinue = Boolean(data.name && data.school_type && data.state && data.city);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canContinue) return;
    onNext();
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
              Step 1 of 2
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Let&apos;s get to know your school
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Tell us a few details to tailor your Sqool Pilot workspace.
            </p>
          </div>
        </header>

        {/* Form Surface */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            {notice}

            <span className={LABEL_CLS}>SCHOOL DETAILS</span>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {/* School Name */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="school-name" className={LABEL_CLS}>
                  SCHOOL NAME <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <input
                  id="school-name"
                  type="text"
                  required
                  value={data.name || ""}
                  onChange={(e) => onChange({ ...data, name: upperName(e.target.value) })}
                  placeholder="e.g. Oakridge Grammar School"
                  className={INPUT_CLS}
                />
              </div>

              {/* School Type */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="school-type" className={LABEL_CLS}>
                  SCHOOL TYPE <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <select
                  id="school-type"
                  value={data.school_type || ""}
                  onChange={(e) => onChange({ ...data, school_type: e.target.value })}
                  className={SELECT_CLS}
                >
                  <option value="" disabled>
                    Select school type
                  </option>
                  <option value="nursery_primary">Nursery &amp; Primary</option>
                  <option value="secondary">Secondary School</option>
                  <option value="nursery_primary_secondary">Primary &amp; Secondary (K-12)</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {/* State & LGA */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label htmlFor="school-state" className={LABEL_CLS}>
                    STATE <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                  </label>
                  <select
                    id="school-state"
                    value={data.state || ""}
                    onChange={(e) => onChange({ ...data, state: e.target.value, city: "" })}
                    className={SELECT_CLS}
                  >
                    <option value="" disabled>
                      Select state
                    </option>
                    {NIGERIA_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5 min-w-0">
                  <label htmlFor="school-lga" className={LABEL_CLS}>
                    LGA <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                  </label>
                  <select
                    id="school-lga"
                    value={data.city || ""}
                    onChange={(e) => onChange({ ...data, city: e.target.value })}
                    disabled={!data.state}
                    className={SELECT_CLS}
                  >
                    <option value="" disabled>
                      {data.state ? "Select LGA" : "State first"}
                    </option>
                    {legacyCity && <option value={legacyCity}>{legacyCity}</option>}
                    {lgas.map((lga) => (
                      <option key={lga} value={lga}>
                        {lga}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Referral Code (Optional) */}
              <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-4 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="referral-code" className={LABEL_CLS}>
                    REFERRAL CODE
                  </label>
                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Optional
                  </span>
                </div>
                <input
                  id="referral-code"
                  type="text"
                  value={data.referral_code || ""}
                  onChange={(e) =>
                    onChange({ ...data, referral_code: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g. SQP-NSA-2026"
                  maxLength={20}
                  style={FONT_MONO}
                  className="w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-semibold uppercase tracking-wider text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Referred by another school? Enter their code to claim 1 free month.
                </p>
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={!canContinue}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
                >
                  <span>Continue</span>
                  <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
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
          </section>
        </main>
      </div>
    </div>
  );
}
