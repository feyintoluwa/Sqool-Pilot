import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { sanitizeReturnTo } from "@/lib/safeRedirect";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };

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

export default function Login() {
  useStatusBarTint("#0A52D4");
  useEffect(() => {
    const prev = document.title;
    document.title = "Sign in | Sqool Pilot";
    return () => { document.title = prev; };
  }, []);
  const searchParams = new URLSearchParams(window.location.search);
  const [email, setEmail] = useState(() => searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [error, setError] = useState("");

  // The query string is attacker-controlled: only an in-app path is followed,
  // never a scheme (javascript:, https://…) or another origin.
  const returnTo = sanitizeReturnTo(
    searchParams.get("returnTo") || searchParams.get("from_url")
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await base44.auth.loginViaEmailPassword(email, password);
      // Sign-in never guesses a dashboard. The app resolves the account's
      // authorization context once and routes from that single source.
      window.location.href = returnTo;
    } catch (err) {
      setError(err?.message || "Could not sign in. Check your email and password.");
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (googlePending || loading) return;
    setError("");
    setGooglePending(true);
    try {
      await base44.auth.loginWithProvider("google", returnTo);
    } catch {
      setGooglePending(false);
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
            <Link to="/" className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <span className="text-[14px] leading-[18px] font-semibold tracking-tight">SP</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-white">
                  SQOOL PILOT
                </span>
                <span className="text-[14px] leading-[20px] text-white/95 truncate">
                  Portal Access
                </span>
              </div>
            </Link>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Sign in
            </h1>
            <p className="text-[14px] leading-[20px] text-white/90 text-pretty">
              Access your Administrator, Teacher, or Guardian portal.
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3">
          {/* Credentials Section */}
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                CREDENTIALS
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
              >
                Welcome back
              </h2>
            </div>

            {error && (
              <div className="p-3 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px] font-medium rounded-none">
                {error}
              </div>
            )}

            <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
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
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu.ng"
                  className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="password"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                  >
                    PASSWORD
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#0A52D4] hover:text-[#003CA4]"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full bg-transparent border-0 px-3 py-2.5 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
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
              </div>

              <button
                type="submit"
                disabled={loading || googlePending}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                  </>
                )}
              </button>
            </form>

            {/* Hairline Divider */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-[#C3C6D7] dark:bg-[#434654]" />
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                OR
              </span>
              <div className="flex-1 h-px bg-[#C3C6D7] dark:bg-[#434654]" />
            </div>

            {/* Sign in with Google */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googlePending || loading}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100 ease-out disabled:opacity-60"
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
              <span>Sign in with Google</span>
            </button>

            <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                New to Sqool Pilot?
              </span>
              <Link
                to="/create-account"
                className="text-[14px] leading-[18px] font-semibold text-[#0A52D4] hover:text-[#003CA4]"
              >
                Create account
              </Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
