import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import GoogleSignUpButton from "@/components/auth/GoogleSignUpButton";
import { formatNigerianPhone } from "@/lib/phone";
import { isValidEmail } from "@/lib/email";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";

function displayLocalPhone(phone) {
  const raw = String(phone || "").trim();
  if (raw.startsWith("+234")) return raw.slice(4);
  if (raw.startsWith("234") && raw.length > 10) return raw.slice(3);
  if (raw.startsWith("0")) return raw.slice(1);
  return raw;
}

export default function TeacherAccountStep({ account, onChange, onNext, onBack, googleReturnTo = "/teacher-register" }) {
  useStatusBarTint("#0A52D4");

  const handleLocalPhoneChange = (val) => {
    const digits = String(val || "").replace(/\D+/g, "");
    if (!digits) {
      onChange({ ...account, phone: "" });
      return;
    }
    const stripped = digits.startsWith("234")
      ? digits.slice(3)
      : digits.startsWith("0")
        ? digits.slice(1)
        : digits;
    onChange({ ...account, phone: formatNigerianPhone(`+234${stripped.slice(0, 10)}`) });
  };

  const localPhone = displayLocalPhone(account.phone);
  const localDigits = localPhone.replace(/\D+/g, "");
  const isValidPhone = localDigits.length === 10;
  const incompletePhone = localDigits.length > 0 && localDigits.length < 10;
  const emailValid = isValidEmail(String(account.email || "").trim());

  const canContinue = Boolean(
    account.first_name.trim() &&
      account.last_name.trim() &&
      isValidPhone &&
      emailValid
  );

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
              Step 2 · Account
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Create your teacher account
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Your account lets you securely access your classes, attendance, and grades.
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>TEACHER DETAILS</span>

            <GoogleSignUpButton
              returnTo={googleReturnTo}
              label="Continue with Google"
              dividerLabel="Or continue with email"
              surface="bg-white dark:bg-[#1D1F27]"
            />

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="teacher-first-name" className={LABEL_CLS}>
                    FIRST NAME <span className="text-[#BA1A1A]">*</span>
                  </label>
                  <input
                    id="teacher-first-name"
                    type="text"
                    required
                    autoComplete="given-name"
                    value={account.first_name}
                    onChange={(e) => onChange({ ...account, first_name: e.target.value })}
                    placeholder="e.g. Samuel"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="teacher-last-name" className={LABEL_CLS}>
                    SURNAME <span className="text-[#BA1A1A]">*</span>
                  </label>
                  <input
                    id="teacher-last-name"
                    type="text"
                    required
                    autoComplete="family-name"
                    value={account.last_name}
                    onChange={(e) => onChange({ ...account, last_name: e.target.value })}
                    placeholder="e.g. Adeyemi"
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="teacher-phone" className={LABEL_CLS}>
                  PHONE NUMBER <span className="text-[#BA1A1A]">*</span>
                </label>
                <div className="flex items-stretch border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] focus-within:border-[#0A52D4]">
                  <span
                    style={FONT_MONO}
                    className="px-3 bg-[#EDEDF8] dark:bg-[#282A32] border-r border-[#C3C6D7] dark:border-[#434654] flex items-center text-[13px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums shrink-0"
                  >
                    +234
                  </span>
                  <input
                    id="teacher-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    value={localPhone}
                    onChange={(e) => handleLocalPhoneChange(e.target.value)}
                    placeholder="803 123 4567"
                    style={FONT_MONO}
                    className="flex-1 min-w-0 min-h-[42px] bg-transparent border-0 px-3 py-2 text-[13px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
                  />
                </div>
                {incompletePhone && (
                  <p className="text-[12px] leading-[16px] text-[#78350F] dark:text-amber-300">
                    Enter a valid 10-digit Nigerian number (e.g. 803 123 4567).
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="teacher-email" className={LABEL_CLS}>
                  EMAIL ADDRESS <span className="text-[#BA1A1A]">*</span>
                </label>
                <input
                  id="teacher-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={account.email}
                  onChange={(e) => onChange({ ...account, email: e.target.value })}
                  onBlur={() =>
                    onChange({
                      ...account,
                      email: String(account.email || "").trim().toLowerCase(),
                    })
                  }
                  placeholder="teacher@example.com"
                  className={INPUT_CLS}
                />
              </div>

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
