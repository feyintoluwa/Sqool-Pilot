import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "@/lib/icons";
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
  "w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none disabled:opacity-60";

function composeFullName(first, last) {
  return [first || "", last || ""].filter(Boolean).join(" ").trim();
}

function splitFullName(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { first_name: "", surname: "" };
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return { first_name: parts[0], surname: "" };
  return {
    first_name: parts[0],
    surname: parts.slice(1).join(" "),
  };
}

function displayLocalPhone(phone) {
  const raw = String(phone || "").trim();
  if (raw.startsWith("+234")) return raw.slice(4);
  if (raw.startsWith("234") && raw.length > 10) return raw.slice(3);
  if (raw.startsWith("0")) return raw.slice(1);
  return raw;
}

export default function AdminAccountStep({
  data,
  onChange,
  onNext,
  onBack,
  isAuthed,
  loading,
  error,
}) {
  useStatusBarTint("#0A52D4");

  const [fullNameText, setFullNameText] = useState(() =>
    composeFullName(data.first_name, data.surname)
  );

  useEffect(() => {
    const incoming = composeFullName(data.first_name, data.surname);
    if (incoming && !fullNameText) {
      setFullNameText(incoming);
    }
  }, [data.first_name, data.surname, fullNameText]);

  const handleFullNameChange = (val) => {
    setFullNameText(val);
    const { first_name, surname } = splitFullName(val);
    onChange({ ...data, first_name, surname });
  };

  const handleLocalPhoneChange = (val) => {
    const digits = String(val || "").replace(/\D+/g, "");
    if (!digits) {
      onChange({ ...data, phone: "" });
      return;
    }
    const stripped = digits.startsWith("234")
      ? digits.slice(3)
      : digits.startsWith("0")
        ? digits.slice(1)
        : digits;
    const formatted = formatNigerianPhone(`+234${stripped.slice(0, 10)}`);
    onChange({ ...data, phone: formatted });
  };

  const localPhone = displayLocalPhone(data.phone);
  const localDigits = localPhone.replace(/\D+/g, "");
  const isValidPhone = localDigits.length === 10;
  const incompletePhone = localDigits.length > 0 && localDigits.length < 10;
  const canContinue = Boolean(
    data.first_name &&
      data.surname &&
      isValidPhone &&
      isValidEmail(String(data.email || "").trim())
  );
  const needsSurname = Boolean(fullNameText.trim() && !data.surname);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canContinue || loading) return;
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
              Administrator
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              {isAuthed
                ? "Confirm your administrator details"
                : "Create your administrator account"}
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Enter your details to manage your school on Sqool Pilot.
            </p>
          </div>
        </header>

        {/* Form Surface */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>ADMINISTRATOR DETAILS</span>

            {error && (
              <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
                {error}
              </div>
            )}

            {isAuthed && (
              <div className="border border-[#15803D]/40 bg-[#DCFCE7]/45 dark:bg-emerald-950/30 px-3 py-2.5 flex items-start gap-2 rounded-none">
                <Icon
                  name="check_circle"
                  style={{ fontSize: "18px" }}
                  className="text-[#15803D] dark:text-emerald-400 shrink-0 mt-0.5"
                />
                <p className="text-[12px] leading-[16px] text-[#14532D] dark:text-emerald-200">
                  Your name and email are already verified. Add your phone number to continue.
                </p>
              </div>
            )}

            {!isAuthed && (
              <GoogleSignUpButton
                returnTo="/school-register"
                label="Continue with Google"
                dividerLabel="Or continue with email"
                surface="bg-white dark:bg-[#1D1F27]"
              />
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {/* Full Name */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="admin-name" className={LABEL_CLS}>
                  FULL NAME <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullNameText}
                  onChange={(e) => handleFullNameChange(e.target.value)}
                  placeholder="e.g. Dr. Chidi Okafor"
                  className={INPUT_CLS}
                />
                {needsSurname && (
                  <p className="text-[12px] leading-[16px] text-[#78350F] dark:text-amber-300">
                    Enter both your first name and surname.
                  </p>
                )}
              </div>

              {/* Phone Number */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="admin-phone" className={LABEL_CLS}>
                  PHONE NUMBER <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <div className="flex items-stretch border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] focus-within:border-[#0A52D4]">
                  <span
                    style={FONT_MONO}
                    className="px-3 bg-[#EDEDF8] dark:bg-[#282A32] border-r border-[#C3C6D7] dark:border-[#434654] flex items-center text-[13px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums shrink-0"
                  >
                    +234
                  </span>
                  <input
                    id="admin-phone"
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

              {/* Email Address */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="admin-email" className={LABEL_CLS}>
                  EMAIL ADDRESS <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  disabled={isAuthed}
                  value={data.email || ""}
                  onChange={(e) => onChange({ ...data, email: e.target.value })}
                  onBlur={() =>
                    onChange({
                      ...data,
                      email: String(data.email || "").trim().toLowerCase(),
                    })
                  }
                  placeholder="e.g. principal@oakridge.edu"
                  className={INPUT_CLS}
                />
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] text-pretty">
                  {isAuthed
                    ? "Your email address is already verified."
                    : "We will send a 6-digit verification code to this email address."}
                </p>
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={!canContinue || loading}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Continue</span>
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

            {!isAuthed && (
              <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-4 text-center">
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Already have an account?{" "}
                  <Link
                    to="/signin?returnTo=%2Fschool-register"
                    className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
                  >
                    Sign in
                  </Link>
                </p>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
