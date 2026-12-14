import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import { formatNigerianPhone } from "@/lib/phone";
import { isValidEmail, suggestEmail } from "@/lib/email";
import ResendCodeButton from "@/components/shared/ResendCodeButton";
import { useAuth } from "@/lib/AuthContext";
import { upperName } from "@/lib/nameCase";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

function MatIcon({ name, className = "", style = {} }) {
  return (
    <span
      className={`material-symbols-outlined select-none leading-none ${className}`}
      style={{
        fontVariationSettings: "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
        ...style,
      }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

export default function ParentRegister() {
  useStatusBarTint("#0A52D4");
  const location = useLocation();
  const prefill = location.state?.prefill;
  const { isAuthenticated, user } = useAuth();

  const initialNameParts = String(prefill?.fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const [firstName, setFirstName] = useState(upperName(initialNameParts[0] || ""));
  const [surname, setSurname] = useState(upperName(initialNameParts.slice(1).join(" ") || ""));
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(prefill?.email || "");
  const [password, setPassword] = useState(prefill?.password || "");
  const [confirmPassword, setConfirmPassword] = useState(prefill?.password || "");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [error, setError] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [googleUser, setGoogleUser] = useState(false);

  // Returning from Google sign-up: the name and email come from the Google
  // account, so the parent only has to confirm their phone number.
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (user.app_role === "parent") {
      window.location.href = "/parent-connect";
      return;
    }
    if (user.app_role) {
      window.location.href = "/";
      return;
    }
    const fullName = (user.full_name || `${user.first_name || ""} ${user.last_name || ""}`).trim();
    const parts = fullName.split(/\s+/).filter(Boolean);
    setFirstName(upperName(parts[0] || ""));
    setSurname(upperName(parts.slice(1).join(" ") || ""));
    setEmail(user.email || "");
    setGoogleUser(true);
  }, [isAuthenticated, user]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    if (!firstName.trim() || !surname.trim()) {
      setError("Please enter your first name and surname.");
      return;
    }
    if (!phone.trim()) {
      setError("Please enter your phone number.");
      return;
    }
    if (!isValidEmail(email)) {
      const suggestion = suggestEmail(email);
      setError(
        suggestion
          ? `That email looks incomplete. Did you mean ${suggestion}?`
          : "Add a full email address, like chukwu@gmail.com."
      );
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      await base44.auth.register({
        email: email.trim(),
        password,
        full_name: upperName(`${firstName} ${surname}`.trim()),
      });
      setOtpSent(true);
      setLoading(false);
    } catch (err) {
      setError(err?.message || "Could not create account. Please try again.");
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    if (googlePending || loading) return;
    setError("");
    setGooglePending(true);
    try {
      await base44.auth.loginWithProvider("google", "/parent-register");
    } catch {
      setGooglePending(false);
    }
  };

  const handleGoogleComplete = async (e) => {
    e.preventDefault();
    setError("");
    if (!phone.trim()) {
      setError("Please enter your phone number.");
      return;
    }
    setLoading(true);
    try {
      await base44.functions.invoke("claimAppRole", { role: "parent" });
      await base44.auth.updateMe({ phone: phone.trim() });
      let attempts = 0;
      let me = await base44.auth.me();
      while (me?.app_role !== "parent" && attempts < 5) {
        await new Promise((r) => setTimeout(r, 400));
        me = await base44.auth.me();
        attempts++;
      }
      window.location.href = "/parent-connect";
    } catch (err) {
      setError(err?.message || "Could not finish your account. Please try again.");
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setVerifying(true);
    try {
      await base44.auth.verifyOtp({ email: email.trim(), otpCode: otp.trim() });
      await base44.auth.loginViaEmailPassword(email.trim(), password);
      await base44.functions.invoke("claimAppRole", { role: "parent" });
      await base44.auth.updateMe({ phone: phone.trim() });
      let attempts = 0;
      let me = await base44.auth.me();
      while (me?.app_role !== "parent" && attempts < 5) {
        await new Promise((r) => setTimeout(r, 400));
        me = await base44.auth.me();
        attempts++;
      }
      window.location.href = "/parent-connect";
    } catch (err) {
      setError(err?.message || "Invalid or expired verification code.");
      setVerifying(false);
    }
  };

  return (
    <div
      className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] antialiased flex flex-col items-center"
      style={FONT_BODY}
    >
      <div className="min-h-[100dvh] w-full max-w-[480px] bg-[#F4F7FC] dark:bg-[#11131B] lg:border-x lg:border-[#C3C6D7] dark:lg:border-[#434654] flex flex-col">
        {/* Royal Blue Brand Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 sm:px-5 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="flex flex-col min-w-0">
              <span className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-white">
                SQOOL PILOT
              </span>
              <span className="text-[14px] leading-[20px] text-white/95 truncate">
                Parent Portal
              </span>
            </Link>
            <Link
              to="/create-account"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
            >
              <MatIcon name="arrow_back" style={{ fontSize: "16px" }} />
              <span>Roles</span>
            </Link>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              {otpSent && !googleUser
                ? "Verify your email"
                : googleUser
                ? "Finish your account"
                : "Join as a parent"}
            </h1>
            <p className="text-[14px] leading-[20px] text-white/90 text-pretty">
              {otpSent && !googleUser
                ? `We sent a 6-digit verification code to ${email}.`
                : googleUser
                ? "Your name and email come from Google. Add your phone number to continue."
                : "Create your guardian account to track attendance, grades, and tuition."}
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3 pb-8">
          {otpSent && !googleUser ? (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  EMAIL VERIFICATION
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
                >
                  Enter 6-digit code
                </h2>
              </div>

              {error && (
                <div className="p-3 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px] font-medium rounded-none">
                  {error}
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="otp"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                  >
                    VERIFICATION CODE
                  </label>
                  <input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    required
                    style={FONT_MONO}
                    className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-center text-[18px] tracking-[0.35em] font-semibold text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-60"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify and continue</span>
                      <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                    </>
                  )}
                </button>

                <ResendCodeButton email={email} />
              </form>
            </section>
          ) : (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  GUARDIAN DETAILS
                </span>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
                >
                  Parent or guardian sign up
                </h2>
              </div>

              {error && (
                <div className="p-3 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px] font-medium rounded-none">
                  {error}
                </div>
              )}

              <form
                onSubmit={googleUser ? handleGoogleComplete : handleRegister}
                className="flex flex-col gap-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="first-name"
                      className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                    >
                      FIRST NAME
                    </label>
                    <input
                      id="first-name"
                      type="text"
                      required
                      autoComplete="given-name"
                      value={firstName}
                      onChange={(e) => setFirstName(upperName(e.target.value))}
                      placeholder="Adaeze"
                      className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="surname"
                      className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                    >
                      SURNAME
                    </label>
                    <input
                      id="surname"
                      type="text"
                      required
                      autoComplete="family-name"
                      value={surname}
                      onChange={(e) => setSurname(upperName(e.target.value))}
                      placeholder="Okonkwo"
                      className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="phone-number"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                  >
                    PHONE NUMBER
                  </label>
                  <input
                    id="phone-number"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(formatNigerianPhone(e.target.value))}
                    placeholder="+2348012345678"
                    style={FONT_MONO}
                    className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="email-address"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                  >
                    EMAIL ADDRESS
                  </label>
                  <input
                    id="email-address"
                    type="email"
                    required
                    disabled={googleUser}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none disabled:opacity-60 rounded-none"
                  />
                </div>

                {!googleUser && (
                  <>
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="password"
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                      >
                        PASSWORD
                      </label>
                      <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
                        <input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          required
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                          className="w-full bg-transparent border-0 px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="px-3 py-2 text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white shrink-0"
                        >
                          <MatIcon
                            name={showPassword ? "visibility_off" : "visibility"}
                            style={{ fontSize: "18px" }}
                          />
                        </button>
                      </div>
                      <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                        Include letters, numbers, and at least one special character (e.g. @, #, !).
                      </span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="confirm-password"
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                      >
                        CONFIRM PASSWORD
                      </label>
                      <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
                        <input
                          id="confirm-password"
                          type={showConfirm ? "text" : "password"}
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full bg-transparent border-0 px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirm((v) => !v)}
                          aria-label={showConfirm ? "Hide password" : "Show password"}
                          className="px-3 py-2 text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white shrink-0"
                        >
                          <MatIcon
                            name={showConfirm ? "visibility_off" : "visibility"}
                            style={{ fontSize: "18px" }}
                          />
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading || googlePending}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out disabled:opacity-60 mt-1"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Please wait...</span>
                    </>
                  ) : (
                    <>
                      <span>{googleUser ? "Continue" : "Create guardian account"}</span>
                      <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                    </>
                  )}
                </button>
              </form>

              {!googleUser && (
                <>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-[#C3C6D7] dark:bg-[#434654]" />
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      OR
                    </span>
                    <div className="flex-1 h-px bg-[#C3C6D7] dark:bg-[#434654]" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleSignUp}
                    disabled={googlePending || loading}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 disabled:opacity-60"
                  >
                    {googlePending ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                    )}
                    <span>Sign up with Google</span>
                  </button>
                </>
              )}

              <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Already registered?
                </span>
                <Link
                  to="/login"
                  className="text-[14px] leading-[18px] font-semibold text-[#0A52D4] hover:text-[#003CA4]"
                >
                  Sign in
                </Link>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
