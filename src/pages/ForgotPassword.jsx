import { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import useStatusBarTint from "@/hooks/useStatusBarTint";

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

export default function ForgotPassword() {
  useStatusBarTint("#0A52D4");
  const [email, setEmail] = useState("");
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned) return;
    setError("");
    setLoading(true);
    try {
      await base44.auth.resetPasswordRequest(cleaned);
      setConfirmedEmail(cleaned);
      setSent(true);
    } catch (err) {
      setError(err?.message || "Could not send reset email. Please try again.");
    } finally {
      setLoading(false);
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
                Account Recovery
              </span>
            </Link>
            <Link
              to="/signin"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
            >
              <MatIcon name="arrow_back" style={{ fontSize: "16px" }} />
              <span>Sign in</span>
            </Link>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Forgot password
            </h1>
            <p className="text-[14px] leading-[20px] text-white/90 text-pretty">
              Enter your school email address and we&apos;ll send you a reset link.
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3">
          {/* Password Reset Request Section */}
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                RESET LINK
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
              >
                Verify your email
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
                  htmlFor="reset-email"
                  className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                >
                  EMAIL ADDRESS
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu.ng"
                  className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <span>{sent ? "Resend reset link" : "Send reset link"}</span>
                    <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                  </>
                )}
              </button>
            </form>

            {/* Confirmation Banner */}
            {sent && (
              <div className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1 rounded-none">
                <div className="flex items-center gap-2">
                  <MatIcon
                    name="mark_email_read"
                    className="text-[#0A52D4] shrink-0"
                    style={{ fontSize: "20px" }}
                  />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[16px] leading-[22px] font-semibold"
                  >
                    Reset link sent
                  </span>
                </div>
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] text-pretty">
                  We sent password reset instructions to{" "}
                  <span className="font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    {confirmedEmail}
                  </span>
                  . Check your inbox and spam folder.
                </p>
              </div>
            )}

            <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Remember your password?
              </span>
              <Link
                to="/signin"
                className="text-[14px] leading-[18px] font-semibold text-[#0A52D4] hover:text-[#003CA4]"
              >
                Back to sign in
              </Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
