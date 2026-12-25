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

export default function ResetPassword() {
  useStatusBarTint("#0A52D4");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  // Token comes from the URL (added by the platform's reset email link)
  const resetToken = new URLSearchParams(window.location.search).get("token") || "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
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
      await base44.auth.resetPassword({ resetToken, newPassword: password });
      setDone(true);
    } catch (err) {
      setError(err?.message || "Could not reset password. The link may have expired.");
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
              {done ? "Password updated" : "Set a new password"}
            </h1>
            <p className="text-[14px] leading-[20px] text-white/90 text-pretty">
              {done
                ? "Your password has been updated. You can now sign in to your portal."
                : "Enter a new password for your Sqool Pilot account."}
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
            {done ? (
              <>
                <div className="border border-[#15803D] bg-[#DCFCE7]/60 p-4 flex flex-col gap-1.5 rounded-none">
                  <div className="flex items-center gap-2">
                    <MatIcon
                      name="check_circle"
                      className="text-[#15803D] shrink-0"
                      style={{ fontSize: "20px" }}
                    />
                    <span
                      style={FONT_HEADLINE}
                      className="text-[16px] leading-[22px] font-semibold text-[#14532D]"
                    >
                      Password reset complete
                    </span>
                  </div>
                  <p className="text-[12px] leading-[16px] text-[#14532D]">
                    You can now sign in to Sqool Pilot using your new password.
                  </p>
                </div>

                <Link
                  to="/signin"
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
                >
                  <span>Sign in with new password</span>
                  <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                </Link>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    NEW CREDENTIALS
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
                  >
                    Create a new password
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
                      htmlFor="new-password"
                      className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                    >
                      NEW PASSWORD
                    </label>
                    <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
                      <input
                        id="new-password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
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

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="confirm-password"
                      className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                    >
                      CONFIRM NEW PASSWORD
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
                        className="w-full bg-transparent border-0 px-3 py-2.5 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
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

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <>
                        <span>Reset password</span>
                        <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                      </>
                    )}
                  </button>
                </form>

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
              </>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
