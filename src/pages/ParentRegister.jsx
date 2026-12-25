import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import { formatNigerianPhone } from "@/lib/phone";
import { isValidEmail, suggestEmail } from "@/lib/email";
import { isEmailAlreadyRegistered, EMAIL_TAKEN_MESSAGE } from "@/lib/authErrors";
import ResendCodeButton from "@/components/shared/ResendCodeButton";
import { useAuth } from "@/lib/AuthContext";
import { upperName } from "@/lib/nameCase";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };
const INVITE_STORAGE_KEY = "sqoolpilot_parent_invite_code";
const DRAFT_STORAGE_KEY = "sqool_parent_onboarding_draft_v1";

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

function readInitialInviteCode(search) {
  try {
    const params = new URLSearchParams(search || "");
    const fromUrl = (params.get("code") || "").trim().toUpperCase();
    if (fromUrl) {
      sessionStorage.setItem(INVITE_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    return (sessionStorage.getItem(INVITE_STORAGE_KEY) || "").trim().toUpperCase();
  } catch {
    return "";
  }
}

function readDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeDraft(draft) {
  try {
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function displayLocalPhone(phone) {
  const raw = String(phone || "").trim();
  if (raw.startsWith("+234")) return raw.slice(4);
  if (raw.startsWith("234") && raw.length > 10) return raw.slice(3);
  if (raw.startsWith("0")) return raw.slice(1);
  return raw;
}

export default function ParentRegister() {
  useStatusBarTint("#0A52D4");
  const location = useLocation();
  const prefill = location.state?.prefill;
  const { isAuthenticated, user } = useAuth();
  const initialDraft = useRef(readDraft()).current;

  const initialNameParts = String(prefill?.fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const [inviteCode, setInviteCode] = useState(() => readInitialInviteCode(location.search));
  const [firstName, setFirstName] = useState(
    initialNameParts[0] || initialDraft?.firstName || ""
  );
  const [surname, setSurname] = useState(
    initialNameParts.slice(1).join(" ") || initialDraft?.surname || ""
  );
  const [phone, setPhone] = useState(initialDraft?.phone || "");
  const [email, setEmail] = useState(prefill?.email || initialDraft?.email || "");
  const [password, setPassword] = useState(prefill?.password || "");
  const [confirmPassword, setConfirmPassword] = useState(prefill?.password || "");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [error, setError] = useState("");
  const [emailTaken, setEmailTaken] = useState(false);
  const [otpSent, setOtpSent] = useState(Boolean(initialDraft?.otpSent));
  const [otp, setOtp] = useState("");
  const [otpPassword, setOtpPassword] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [googleUser, setGoogleUser] = useState(false);
  const [linkedChildren, setLinkedChildren] = useState([]);
  const [linkWarning, setLinkWarning] = useState("");

  useEffect(() => {
    const fromUrl = readInitialInviteCode(location.search);
    if (fromUrl && fromUrl !== inviteCode) setInviteCode(fromUrl);
  }, [location.search]);

  // Persist non-sensitive onboarding fields so mobile OTP app-switching never wipes progress.
  useEffect(() => {
    if (linkedChildren.length > 0) return;
    writeDraft({
      firstName,
      surname,
      phone,
      email,
      otpSent: otpSent && !googleUser,
    });
  }, [firstName, surname, phone, email, otpSent, googleUser, linkedChildren.length]);

  // Returning from Google sign-up or arriving already signed in:
  // - Existing parents go straight to /parent-connect (with code if present).
  // - Signed-in staff (teachers/admins) with a parent invite code go straight
  //   to /parent-connect?code=... so they can link their child without losing their staff role.
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (user.app_role === "parent") {
      if (linkedChildren.length > 0) return;
      const target = inviteCode
        ? `/parent-connect?code=${encodeURIComponent(inviteCode)}`
        : "/parent-connect";
      window.location.href = target;
      return;
    }
    if (user.app_role) {
      if (inviteCode) {
        window.location.href = `/parent-connect?code=${encodeURIComponent(inviteCode)}`;
        return;
      }
      window.location.href = "/";
      return;
    }
    const fullName = (user.full_name || `${user.first_name || ""} ${user.last_name || ""}`).trim();
    const parts = fullName.split(/\s+/).filter(Boolean);
    setFirstName((prev) => parts[0] || prev);
    setSurname((prev) => parts.slice(1).join(" ") || prev);
    setEmail(user.email || "");
    setGoogleUser(true);
    setOtpSent(false);
  }, [isAuthenticated, user, inviteCode, linkedChildren.length]);

  const handleLocalPhoneChange = (val) => {
    const digits = String(val || "").replace(/\D+/g, "");
    if (!digits) {
      setPhone("");
      return;
    }
    const stripped = digits.startsWith("234")
      ? digits.slice(3)
      : digits.startsWith("0")
        ? digits.slice(1)
        : digits;
    setPhone(formatNigerianPhone(`+234${stripped.slice(0, 10)}`));
  };

  const localPhone = displayLocalPhone(phone);
  const localDigits = localPhone.replace(/\D+/g, "");
  const isValidPhone = localDigits.length === 10;
  const incompletePhone = localDigits.length > 0 && localDigits.length < 10;

  const hasLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const clearInviteCode = () => {
    setInviteCode("");
    try {
      sessionStorage.removeItem(INVITE_STORAGE_KEY);
    } catch (_) {}
  };

  // After account verification (OTP or Google), redeem any invite code and/or
  // auto-link any children whose guardian email or phone matches.
  const finishParentLinking = async () => {
    clearDraft();
    const linked = [];
    let inviteNotice = "";

    if (inviteCode) {
      try {
        const res = await base44.functions.invoke("redeemParentInvite", { code: inviteCode });
        const data = res?.data || res;
        if (data?.success && data?.student) {
          linked.push({
            id: data.student.id,
            full_name: data.student.full_name,
            admission_number: data.student.admission_number || "",
            school_name: data.school?.name || "",
            source: "Invite code",
          });
        } else if (data?.error) {
          inviteNotice = data.error;
        }
      } catch (err) {
        inviteNotice = err?.message || "Invite code could not be redeemed.";
      } finally {
        try {
          sessionStorage.removeItem(INVITE_STORAGE_KEY);
        } catch (_) {}
      }
    }

    try {
      const autoRes = await base44.functions.invoke("autoLinkParentStudents", {});
      const autoData = autoRes?.data || autoRes;
      const autoList = Array.isArray(autoData?.linked_students) ? autoData.linked_students : [];
      for (const s of autoList) {
        if (!linked.some((item) => item.id === s.id)) {
          linked.push({
            id: s.id,
            full_name: s.full_name,
            admission_number: s.admission_number || "",
            school_name: s.school_name || "",
            source: s.matched_by === "email" ? "Matched by email" : "Matched by phone",
          });
        }
      }
    } catch (_) {
      // Non-fatal: parent can still link manually on /parent-connect
    }

    if (linked.length > 0) {
      setLinkedChildren(linked);
      if (inviteNotice) setLinkWarning(inviteNotice);
      setLoading(false);
      setVerifying(false);
      return;
    }

    window.location.href = "/parent-connect";
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setEmailTaken(false);
    const cleanEmail = email.trim().toLowerCase();

    if (!firstName.trim() || !surname.trim()) {
      setError("Please enter your first name and surname.");
      return;
    }
    if (!isValidPhone) {
      setError("Enter a valid 10-digit Nigerian phone number (e.g. 803 123 4567).");
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      const suggestion = suggestEmail(cleanEmail);
      setError(
        suggestion
          ? `That email looks incomplete. Did you mean ${suggestion}?`
          : "Add a full email address, like chukwu@gmail.com."
      );
      return;
    }
    if (!hasLen) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!hasLetter || !hasNumber || !hasSpecial) {
      setError("Password must include letters, numbers, and at least one special character (e.g. @, #, !).");
      return;
    }
    if (!passwordsMatch) {
      setError("Passwords do not match.");
      return;
    }
    setEmail(cleanEmail);
    setLoading(true);
    try {
      await base44.auth.register({
        email: cleanEmail,
        password,
        full_name: upperName(`${firstName} ${surname}`.trim()),
      });
      setOtpSent(true);
      setLoading(false);
    } catch (err) {
      if (isEmailAlreadyRegistered(err)) {
        setEmailTaken(true);
        setError(EMAIL_TAKEN_MESSAGE);
      } else {
        setError(err?.message || "Could not create account. Please try again.");
      }
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    if (googlePending || loading) return;
    setError("");
    setGooglePending(true);
    try {
      const returnPath = inviteCode
        ? `/parent-register?code=${encodeURIComponent(inviteCode)}`
        : "/parent-register";
      await base44.auth.loginWithProvider("google", returnPath);
    } catch {
      setGooglePending(false);
    }
  };

  const handleGoogleComplete = async (e) => {
    e.preventDefault();
    setError("");
    if (!isValidPhone) {
      setError("Enter a valid 10-digit Nigerian phone number (e.g. 803 123 4567).");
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
      await finishParentLinking();
    } catch (err) {
      setError(err?.message || "Could not finish your account. Please try again.");
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    const activePassword = password || otpPassword;
    if (otp.replace(/\D+/g, "").length !== 6) {
      setError("Enter the 6-digit verification code sent to your email.");
      return;
    }
    if (!activePassword) {
      setError("Please enter the password you created to finish signing in.");
      return;
    }
    setVerifying(true);
    try {
      await base44.auth.verifyOtp({ email: cleanEmail, otpCode: otp.trim() });
      await base44.auth.loginViaEmailPassword(cleanEmail, activePassword);
      await base44.functions.invoke("claimAppRole", { role: "parent" });
      if (phone.trim()) {
        await base44.auth.updateMe({ phone: phone.trim() });
      }
      let attempts = 0;
      let me = await base44.auth.me();
      while (me?.app_role !== "parent" && attempts < 5) {
        await new Promise((r) => setTimeout(r, 400));
        me = await base44.auth.me();
        attempts++;
      }
      await finishParentLinking();
    } catch (err) {
      setError(err?.message || "Invalid or expired verification code.");
      setVerifying(false);
    }
  };

  const signInReturnPath = inviteCode
    ? `/parent-connect?code=${encodeURIComponent(inviteCode)}`
    : "/parent-connect";
  const signInRecoveryUrl = `/signin?returnTo=${encodeURIComponent(signInReturnPath)}${
    email.trim() ? `&email=${encodeURIComponent(email.trim().toLowerCase())}` : ""
  }`;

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
              {linkedChildren.length > 0
                ? "You're all set"
                : otpSent && !googleUser
                ? "Verify your email"
                : googleUser
                ? "Finish your account"
                : "Join as a parent"}
            </h1>
            <p className="text-[14px] leading-[20px] text-white/90 text-pretty">
              {linkedChildren.length > 0
                ? `We automatically linked ${linkedChildren.length} child${linkedChildren.length !== 1 ? "ren" : ""} to your account.`
                : otpSent && !googleUser
                ? `We sent a 6-digit verification code to ${email}.`
                : googleUser
                ? "Your name and email come from Google. Add your phone number to continue."
                : "Create your guardian account to track attendance, grades, and tuition."}
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3 pb-8">
          {linkedChildren.length > 0 ? (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#D9E2FF] dark:bg-[#0A52D4]/20 border border-[#0A52D4]/30 flex items-center justify-center shrink-0 rounded-none">
                  <MatIcon name="verified" className="text-[#0A52D4]" style={{ fontSize: "22px" }} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4]">
                    LINKED AUTOMATICALLY
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
                  >
                    Your linked child{linkedChildren.length !== 1 ? "ren" : ""}
                  </h2>
                </div>
              </div>

              {linkWarning && (
                <div className="p-3 border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] text-[12px] text-[#434654] dark:text-[#C3C6D7] rounded-none">
                  {linkWarning}
                </div>
              )}

              <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654] bg-[#F4F7FC] dark:bg-[#191B23]">
                {linkedChildren.map((child) => (
                  <div key={child.id} className="px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                        {child.full_name}
                      </p>
                      <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] truncate">
                        {[child.school_name, child.admission_number].filter(Boolean).join(" · ") || "Student"}
                      </p>
                    </div>
                    <span
                      style={FONT_MONO}
                      className="text-[10px] font-semibold uppercase tracking-[0.5px] px-2 py-1 border border-[#0A52D4]/30 bg-[#D9E2FF]/60 dark:bg-[#0A52D4]/20 text-[#0A52D4] dark:text-[#9CB8FF] shrink-0 rounded-none"
                    >
                      {child.source}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  window.location.href = "/parent";
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
              >
                <span>Go to Parent Portal</span>
                <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
              </button>

              <Link
                to="/parent-connect"
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
              >
                <span>Link another child</span>
              </Link>
            </section>
          ) : otpSent && !googleUser ? (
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
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D+/g, "").slice(0, 6))}
                    required
                    style={FONT_MONO}
                    className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-center text-[18px] tracking-[0.35em] font-semibold text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  />
                </div>

                {!password && (
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="otp-password"
                      className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                    >
                      CONFIRM YOUR PASSWORD
                    </label>
                    <input
                      id="otp-password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="Re-enter the password you created"
                      value={otpPassword}
                      onChange={(e) => setOtpPassword(e.target.value)}
                      required
                      className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-60"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying & linking...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify and continue</span>
                      <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                    </>
                  )}
                </button>

                <ResendCodeButton email={email.trim().toLowerCase()} />
              </form>

              <div className="pt-3 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  Wrong email address?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp("");
                    setError("");
                  }}
                  className="text-[13px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
                >
                  Change email
                </button>
              </div>
            </section>
          ) : (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              {inviteCode && (
                <div className="border border-[#0A52D4]/40 bg-[#D9E2FF]/45 dark:bg-[#0A52D4]/15 px-3.5 py-2.5 flex items-center justify-between gap-2 rounded-none">
                  <div className="min-w-0">
                    <span className="text-[10px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#9CB8FF] block">
                      SCHOOL INVITE CODE APPLIED
                    </span>
                    <span
                      style={FONT_MONO}
                      className="text-[13px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                    >
                      {inviteCode}
                    </span>
                    <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7] block">
                      Your child will be linked instantly once you verify your account.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearInviteCode}
                    className="text-[11px] font-semibold text-[#434654] hover:text-[#191B23] dark:text-[#C3C6D7] shrink-0 underline"
                  >
                    Remove
                  </button>
                </div>
              )}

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

              {!googleUser && (
                <>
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
                    <span>Continue with Google</span>
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-px bg-[#C3C6D7] dark:bg-[#434654]" />
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      OR CONTINUE WITH EMAIL
                    </span>
                    <div className="flex-1 h-px bg-[#C3C6D7] dark:bg-[#434654]" />
                  </div>
                </>
              )}

              {error && (
                <div className="p-3 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px] font-medium rounded-none flex flex-col gap-2">
                  <span>{error}</span>
                  {emailTaken && (
                    <Link
                      to={signInRecoveryUrl}
                      className="text-[13px] font-semibold text-[#0A52D4] hover:underline"
                    >
                      Sign in and link your child
                    </Link>
                  )}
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
                      onChange={(e) => setFirstName(e.target.value)}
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
                      onChange={(e) => setSurname(e.target.value)}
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
                  <div className="flex items-stretch border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] focus-within:border-[#0A52D4]">
                    <span
                      style={FONT_MONO}
                      className="px-3 bg-[#EDEDF8] dark:bg-[#282A32] border-r border-[#C3C6D7] dark:border-[#434654] flex items-center text-[13px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums shrink-0"
                    >
                      +234
                    </span>
                    <input
                      id="phone-number"
                      type="tel"
                      inputMode="tel"
                      required
                      autoComplete="tel"
                      value={localPhone}
                      onChange={(e) => handleLocalPhoneChange(e.target.value)}
                      placeholder="803 123 4567"
                      style={FONT_MONO}
                      className="flex-1 min-w-0 bg-transparent border-0 px-3 py-2 text-[13px] leading-[18px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
                    />
                  </div>
                  {incompletePhone ? (
                    <span className="text-[11px] text-[#78350F] dark:text-amber-300">
                      Enter a valid 10-digit Nigerian number (e.g. 803 123 4567).
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                      Use the email or phone registered with your child's school for instant auto-linking.
                    </span>
                  )}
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
                    onBlur={() => setEmail((v) => v.trim().toLowerCase())}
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

                    <ul className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5 text-[11px]">
                      {[
                        { label: "8+ characters", ok: hasLen },
                        { label: "Letters & numbers", ok: hasLetter && hasNumber },
                        { label: "1 special character", ok: hasSpecial },
                        { label: "Passwords match", ok: passwordsMatch },
                      ].map((req) => (
                        <li
                          key={req.label}
                          className={`flex items-center gap-1 ${
                            req.ok
                              ? "text-[#15803D] dark:text-emerald-400 font-semibold"
                              : "text-[#434654] dark:text-[#C3C6D7]"
                          }`}
                        >
                          <MatIcon
                            name={req.ok ? "check_circle" : "radio_button_unchecked"}
                            style={{ fontSize: "14px" }}
                          />
                          <span>{req.label}</span>
                        </li>
                      ))}
                    </ul>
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

              <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
                <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  Already registered?
                </span>
                <Link
                  to={signInRecoveryUrl}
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
