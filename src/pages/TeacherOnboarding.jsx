import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import AppLoader from "@/components/shared/AppLoader";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { AlertCircle, Clock, Ban, CheckCircle2, KeyRound, LogIn } from "@/lib/icons";
import { isEmailAlreadyRegistered, EMAIL_TAKEN_MESSAGE } from "@/lib/authErrors";
import { upperName } from "@/lib/nameCase";
import TeacherInviteCodeStep from "@/components/teacher-onboarding/TeacherInviteCodeStep";
import TeacherVerifiedStep from "@/components/teacher-onboarding/TeacherVerifiedStep";
import TeacherAccountStep from "@/components/teacher-onboarding/TeacherAccountStep";
import TeacherPasswordStep from "@/components/teacher-onboarding/TeacherPasswordStep";
import TeacherOtpStep from "@/components/teacher-onboarding/TeacherOtpStep";
import TeacherCompleteStep from "@/components/teacher-onboarding/TeacherCompleteStep";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const DRAFT_KEY = "sqool_teacher_onboarding_draft_v1";

function readDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeDraft(draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

const LINK_STATUS_META = {
  expired: {
    icon: Clock,
    badge: "Expired",
    badgeCls: "bg-[#FEF3C7] text-[#78350F] border-[#D97706]/40",
    title: "Registration link expired",
    fallback:
      "This temporary registration link has expired. Please ask your school administrator to generate a new link.",
  },
  revoked: {
    icon: Ban,
    badge: "Revoked",
    badgeCls: "bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]/40",
    title: "Registration link revoked",
    fallback:
      "This registration link was revoked by your school administrator. Please request a new link.",
  },
  used: {
    icon: CheckCircle2,
    badge: "Already used",
    badgeCls: "bg-[#DBE1FF] text-[#1B2E5F] border-[#0A52D4]/30",
    title: "Registration link already used",
    fallback:
      "This one-time registration link has already been used. If you already created an account, sign in below; otherwise contact your school administrator.",
  },
  rate_limited: {
    icon: AlertCircle,
    badge: "Too many attempts",
    badgeCls: "bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]/40",
    title: "Please wait before trying again",
    fallback: "Too many verification attempts. Please wait a few minutes and try again.",
  },
  invalid: {
    icon: AlertCircle,
    badge: "Invalid link",
    badgeCls: "bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]/40",
    title: "Invalid registration link",
    fallback:
      "This registration link is not valid. Please check the link or ask your school administrator for a new one.",
  },
};

export default function TeacherOnboarding() {
  useStatusBarTint("#0A52D4");
  const navigate = useNavigate();
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const { refresh: refreshAuthz } = useAuthorization();
  const initialDraft = useRef(readDraft()).current;
  const hasInitializedRef = useRef(false);

  const [step, setStep] = useState(() => {
    const saved = Number(initialDraft?.step);
    return saved >= 1 && saved <= 5 ? saved : 1;
  });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [emailTaken, setEmailTaken] = useState(false);
  const [inviteCode, setInviteCode] = useState(() => initialDraft?.inviteCode || "");
  const [inviteToken, setInviteToken] = useState(() => initialDraft?.inviteToken || "");
  const [linkErrorState, setLinkErrorState] = useState(null); // { reason, message }
  const [invitation, setInvitation] = useState(
    () => initialDraft?.invitation || { school_name: "", teacher_name: "" }
  );
  const [account, setAccount] = useState(
    () => initialDraft?.account || { first_name: "", last_name: "", email: "", phone: "" }
  );
  const [passwords, setPasswords] = useState({ password: "", confirm: "" });
  const [linkedSchool, setLinkedSchool] = useState("");

  // Persist non-sensitive onboarding draft so mobile OTP app-switching or Google OAuth
  // never wipes invitation or account details.
  useEffect(() => {
    if (step >= 1 && step <= 5) {
      writeDraft({
        step,
        inviteCode,
        inviteToken,
        invitation,
        account,
      });
    }
  }, [step, inviteCode, inviteToken, invitation, account]);

  // Wait until AuthProvider finishes resolving the session before running invite/resume logic.
  useEffect(() => {
    if (isLoadingAuth) return;
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = (urlParams.get("invite") || urlParams.get("token") || "").trim();
    const codeFromUrl = (urlParams.get("code") || "").trim().toUpperCase();

    if (tokenFromUrl) {
      setInviteToken(tokenFromUrl);
      if (isAuthenticated) {
        linkTeacher({ inviteToken: tokenFromUrl });
        return;
      }
      verifyLinkToken(tokenFromUrl);
      return;
    }

    if (codeFromUrl) {
      setInviteCode(codeFromUrl);
      if (isAuthenticated) {
        linkTeacher({ inviteCode: codeFromUrl });
        return;
      }
      setStep(1);
      return;
    }

    // Returning from Google OAuth using a saved invite draft
    if (isAuthenticated && (inviteToken || inviteCode)) {
      linkTeacher(inviteToken ? { inviteToken } : { inviteCode: inviteCode.trim() });
    }
  }, [isLoadingAuth, isAuthenticated]);

  const verifyLinkToken = async (token) => {
    setLoading(true);
    setError("");
    setLinkErrorState(null);
    try {
      const res = await base44.functions.invoke("verifyTeacherInvitation", {
        inviteToken: token,
      });
      const data = res.data || res;
      if (data?.error) {
        setLinkErrorState({
          reason: data.status_reason || "invalid",
          message: data.error,
        });
        setLoading(false);
        return;
      }
      setInvitation({
        school_name: data.school_name,
        teacher_name: data.teacher_name || "",
      });
      if (data.teacher_name) {
        const parts = data.teacher_name.trim().split(/\s+/);
        setAccount((a) => ({
          ...a,
          first_name: parts[0] || "",
          last_name: parts.slice(1).join(" ") || "",
        }));
      }
      setStep(2);
    } catch (err) {
      const errData = err?.response?.data || {};
      setLinkErrorState({
        reason: errData.status_reason || "invalid",
        message:
          errData.error ||
          err?.message ||
          "This registration link is not valid. Please ask your school administrator for a new link.",
      });
    }
    setLoading(false);
  };

  const linkTeacher = async (payload) => {
    setSubmitting(true);
    setLoading(true);
    setError("");
    setLinkErrorState(null);
    try {
      const res = await base44.functions.invoke("registerTeacher", payload);
      const data = res.data || res;
      if (data?.error) {
        if (payload.inviteToken && data.status_reason) {
          setLinkErrorState({ reason: data.status_reason, message: data.error });
        } else {
          setError(data.error);
          setStep(1);
        }
        setSubmitting(false);
        setLoading(false);
        return;
      }
      await base44.functions.invoke("claimAppRole", { role: "teacher" });
      await refreshAuthz().catch(() => {});
      clearDraft();
      setLinkedSchool(data.school_name);
      setStep(6);
    } catch (err) {
      const errData = err?.response?.data || {};
      if (payload.inviteToken && errData.status_reason) {
        setLinkErrorState({
          reason: errData.status_reason,
          message: errData.error || err?.message || "Could not verify this registration link.",
        });
      } else {
        setError(
          errData.error || err?.message || "Could not link your account to the school."
        );
        setStep(1);
      }
    }
    setSubmitting(false);
    setLoading(false);
  };

  const handleVerifyCode = async () => {
    setSubmitting(true);
    setError("");
    try {
      const res = await base44.functions.invoke("verifyTeacherInvitation", {
        inviteCode: inviteCode.trim(),
      });
      const data = res.data || res;
      if (data?.error) {
        setError(data.error);
        setSubmitting(false);
        return;
      }
      setInvitation({ school_name: data.school_name, teacher_name: data.teacher_name || "" });
      if (data.teacher_name) {
        const parts = data.teacher_name.trim().split(/\s+/);
        setAccount((a) => ({
          ...a,
          first_name: parts[0] || "",
          last_name: parts.slice(1).join(" ") || "",
        }));
      }
      setStep(2);
    } catch (err) {
      setError(
        err?.response?.data?.error || err?.message || "Could not verify this invitation code."
      );
    }
    setSubmitting(false);
  };

  const handleAccountNext = () => {
    const cleanEmail = String(account.email || "").trim().toLowerCase();
    if (cleanEmail !== account.email) {
      setAccount((a) => ({ ...a, email: cleanEmail }));
    }
    setError("");
    setEmailTaken(false);
    setStep(4);
  };

  const handleVerifiedContinue = () => {
    if (isAuthenticated) {
      linkTeacher(inviteToken ? { inviteToken } : { inviteCode: inviteCode.trim() });
      return;
    }
    setStep(3);
  };

  const handlePasswordNext = async () => {
    setSubmitting(true);
    setError("");
    setEmailTaken(false);
    const cleanEmail = String(account.email || "").trim().toLowerCase();
    try {
      await base44.auth.register({
        email: cleanEmail,
        password: passwords.password,
        first_name: upperName(account.first_name.trim()),
        last_name: upperName(account.last_name.trim()),
        full_name: upperName(`${account.first_name} ${account.last_name}`.trim()),
      });
      setAccount((a) => ({ ...a, email: cleanEmail }));
      setStep(5);
    } catch (err) {
      if (isEmailAlreadyRegistered(err)) {
        setEmailTaken(true);
        setError(EMAIL_TAKEN_MESSAGE);
      } else {
        setError(err?.message || "Could not create your account.");
      }
    }
    setSubmitting(false);
  };

  const handleOtpVerify = async (otpCode, fallbackPassword) => {
    setSubmitting(true);
    setError("");
    const cleanEmail = String(account.email || "").trim().toLowerCase();
    const activePassword = passwords.password || fallbackPassword;
    try {
      await base44.auth.verifyOtp({ email: cleanEmail, otpCode });
      await base44.auth.loginViaEmailPassword(cleanEmail, activePassword);
      let attempts = 0;
      let me = await base44.auth.me();
      while (!me && attempts < 5) {
        await new Promise((r) => setTimeout(r, 400));
        me = await base44.auth.me();
        attempts++;
      }
      const res = await base44.functions.invoke("registerTeacher", {
        ...(inviteToken ? { inviteToken } : { inviteCode: inviteCode.trim() }),
        firstName: upperName(account.first_name.trim()),
        lastName: upperName(account.last_name.trim()),
        phone: account.phone.trim(),
      });
      const data = res.data || res;
      if (data?.error) {
        if (inviteToken && data.status_reason) {
          setLinkErrorState({ reason: data.status_reason, message: data.error });
        } else {
          setError(data.error);
        }
        setSubmitting(false);
        return;
      }
      await base44.functions.invoke("claimAppRole", { role: "teacher" });
      await refreshAuthz().catch(() => {});
      clearDraft();
      setLinkedSchool(data.school_name);
      setStep(6);
    } catch (err) {
      const errData = err?.response?.data || {};
      if (inviteToken && errData.status_reason) {
        setLinkErrorState({
          reason: errData.status_reason,
          message: errData.error || err?.message || "This registration link is no longer valid.",
        });
      } else {
        setError(
          errData.error || err?.message || "Invalid or expired verification code."
        );
      }
    }
    setSubmitting(false);
  };

  const googleReturnTo = inviteToken
    ? `/teacher-register?invite=${encodeURIComponent(inviteToken)}`
    : inviteCode.trim()
      ? `/teacher-register?code=${encodeURIComponent(inviteCode.trim())}`
      : "/teacher-register";

  const signInRecoveryUrl = `/signin?returnTo=${encodeURIComponent(googleReturnTo)}${
    account.email.trim() ? `&email=${encodeURIComponent(account.email.trim().toLowerCase())}` : ""
  }`;

  const handleLoginRedirect = () => {
    navigate(signInRecoveryUrl);
  };

  if (isLoadingAuth || loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#F4F7FC] dark:bg-[#11131B]">
        <AppLoader className="h-auto" />
      </div>
    );
  }

  if (linkErrorState) {
    const meta = LINK_STATUS_META[linkErrorState.reason] || LINK_STATUS_META.invalid;
    const StatusIcon = meta.icon;
    return (
      <div
        style={FONT_BODY}
        className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col sm:items-center sm:justify-center sm:py-8"
      >
        <div className="w-full sm:max-w-[440px] flex-1 sm:flex-none flex flex-col bg-[#F4F7FC] dark:bg-[#11131B] sm:border sm:border-[#C3C6D7] sm:dark:border-[#434654]">
          <header
            className="bg-[#0A52D4] text-white px-4 sm:px-6 pb-6 flex flex-col gap-5"
            style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1.25rem)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
                SQOOL PILOT · TEACHER
              </span>
              <span className={`px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.5px] border rounded-none ${meta.badgeCls}`}>
                {meta.badge}
              </span>
            </div>
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-none bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
                <StatusIcon className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 style={FONT_HEADLINE} className="text-[22px] leading-[28px] font-bold text-white">
                  {meta.title}
                </h1>
              </div>
            </div>
          </header>

          <main className="flex-1 flex flex-col pb-6">
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
              <p className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
                {linkErrorState.message || meta.fallback}
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setLinkErrorState(null);
                    setInviteToken("");
                    setError("");
                    setStep(1);
                  }}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] font-semibold rounded-none transition-colors duration-100"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Enter an invitation code manually</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/signin")}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] transition-colors duration-100"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign in to an existing account</span>
                </button>
              </div>
            </section>
          </main>
        </div>
      </div>
    );
  }

  if (step === 1)
    return (
      <TeacherInviteCodeStep
        inviteCode={inviteCode}
        onChange={setInviteCode}
        onVerify={handleVerifyCode}
        onBack={isAuthenticated ? undefined : () => navigate("/create-account")}
        loading={submitting}
        error={error}
      />
    );
  if (step === 2)
    return (
      <TeacherVerifiedStep
        schoolName={invitation.school_name}
        teacherName={invitation.teacher_name}
        onContinue={handleVerifiedContinue}
        onLogin={handleLoginRedirect}
        onBack={inviteToken ? undefined : () => setStep(1)}
      />
    );
  if (step === 3)
    return (
      <TeacherAccountStep
        account={account}
        onChange={setAccount}
        onNext={handleAccountNext}
        onBack={() => setStep(2)}
        googleReturnTo={googleReturnTo}
      />
    );
  if (step === 4)
    return (
      <TeacherPasswordStep
        passwords={passwords}
        onChange={setPasswords}
        onNext={handlePasswordNext}
        onBack={() => setStep(3)}
        loading={submitting}
        error={error}
        emailTaken={emailTaken}
        signInRecoveryUrl={signInRecoveryUrl}
      />
    );
  if (step === 5)
    return (
      <TeacherOtpStep
        email={account.email}
        onVerify={handleOtpVerify}
        onBack={() => setStep(4)}
        onChangeEmail={() => {
          setError("");
          setStep(3);
        }}
        needsPassword={!passwords.password}
        loading={submitting}
        error={error}
      />
    );

  return (
    <TeacherCompleteStep
      schoolName={linkedSchool || invitation.school_name}
      onGoToDashboard={() => {
        clearDraft();
        window.location.href = "/teacher";
      }}
    />
  );
}
