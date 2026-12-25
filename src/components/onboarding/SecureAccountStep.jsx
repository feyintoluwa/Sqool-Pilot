import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";

export default function SecureAccountStep({
  email,
  passwords,
  onChange,
  onNext,
  onBack,
  loading,
  error,
  emailTaken,
}) {
  useStatusBarTint("#0A52D4");

  const [localError, setLocalError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const pw = passwords?.password || "";
  const confirm = passwords?.confirm || "";

  const hasLen = pw.length >= 8;
  const hasUpper = /[A-Z]/.test(pw);
  const hasNumOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>]/.test(pw);
  const matches = pw.length > 0 && pw === confirm;

  const requirements = [
    { label: "At least 8 characters", ok: hasLen },
    { label: "One uppercase letter", ok: hasUpper },
    { label: "One number or symbol", ok: hasNumOrSymbol },
    { label: "Passwords match", ok: matches },
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    if (!hasLen) {
      setLocalError("Password must be at least 8 characters.");
      return;
    }
    if (!hasUpper) {
      setLocalError("Password must include at least one uppercase letter.");
      return;
    }
    if (!hasNumOrSymbol) {
      setLocalError("Password must include at least one number or symbol.");
      return;
    }
    if (!matches) {
      setLocalError("Passwords do not match.");
      return;
    }
    setLocalError("");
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
              Security
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Secure your school account
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Create a strong password to protect your school portal.
            </p>
          </div>
        </header>

        {/* Form Surface */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>SET PASSWORD</span>

            {(localError || error) && (
              <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
                {localError || error}
              </div>
            )}

            {emailTaken && (
              <Link
                to={`/signin?returnTo=${encodeURIComponent("/school-register")}${
                  email ? `&email=${encodeURIComponent(String(email).trim().toLowerCase())}` : ""
                }`}
                className="block text-center text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
              >
                Log in and continue your school setup
              </Link>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {/* Password */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="account-password" className={LABEL_CLS}>
                  PASSWORD <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <div className="flex items-stretch border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] focus-within:border-[#0A52D4]">
                  <input
                    id="account-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={pw}
                    onChange={(e) => {
                      setLocalError("");
                      onChange({ ...passwords, password: e.target.value });
                    }}
                    placeholder="Enter password"
                    className="flex-1 min-w-0 min-h-[42px] bg-transparent border-0 px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="px-3 border-l border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white flex items-center justify-center rounded-none shrink-0"
                  >
                    <Icon
                      name={showPassword ? "visibility_off" : "visibility"}
                      style={{ fontSize: "18px" }}
                    />
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirm-password" className={LABEL_CLS}>
                  CONFIRM PASSWORD <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <div className="flex items-stretch border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] focus-within:border-[#0A52D4]">
                  <input
                    id="confirm-password"
                    type={showConfirm ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => {
                      setLocalError("");
                      onChange({ ...passwords, confirm: e.target.value });
                    }}
                    placeholder="Re-enter password"
                    className="flex-1 min-w-0 min-h-[42px] bg-transparent border-0 px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="px-3 border-l border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white flex items-center justify-center rounded-none shrink-0"
                  >
                    <Icon
                      name={showConfirm ? "visibility_off" : "visibility"}
                      style={{ fontSize: "18px" }}
                    />
                  </button>
                </div>
              </div>

              {/* Password Requirements Checklist */}
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-2">
                <span className={LABEL_CLS}>PASSWORD REQUIREMENTS</span>
                <ul className="flex flex-col gap-1.5">
                  {requirements.map((req) => (
                    <li key={req.label} className="flex items-center gap-2">
                      <Icon
                        name={req.ok ? "check_circle" : "radio_button_unchecked"}
                        style={{ fontSize: "16px" }}
                        className={
                          req.ok
                            ? "text-[#15803D] dark:text-emerald-400 shrink-0"
                            : "text-[#434654] dark:text-[#C3C6D7] shrink-0"
                        }
                      />
                      <span
                        className={`text-[12px] leading-[16px] ${
                          req.ok
                            ? "text-[#14532D] dark:text-emerald-200 font-semibold"
                            : "text-[#191B23] dark:text-[#E1E2ED]"
                        }`}
                      >
                        {req.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={loading || !pw || !confirm}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Icon name="lock" style={{ fontSize: "18px" }} />
                      <span>Secure account &amp; continue</span>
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
          </section>
        </main>
      </div>
    </div>
  );
}
