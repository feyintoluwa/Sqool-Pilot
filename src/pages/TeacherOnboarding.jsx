import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import AppLoader from "@/components/shared/AppLoader";
import OnboardingShell from "@/components/onboarding/OnboardingShell";
import { Button } from "@/components/ui/button";
import { AlertCircle, Clock, Ban, CheckCircle2, KeyRound, LogIn } from "@/lib/icons";
import TeacherWelcomeStep from "@/components/teacher-onboarding/TeacherWelcomeStep";
import TeacherInviteCodeStep from "@/components/teacher-onboarding/TeacherInviteCodeStep";
import TeacherVerifiedStep from "@/components/teacher-onboarding/TeacherVerifiedStep";
import TeacherAccountStep from "@/components/teacher-onboarding/TeacherAccountStep";
import TeacherPasswordStep from "@/components/teacher-onboarding/TeacherPasswordStep";
import TeacherOtpStep from "@/components/teacher-onboarding/TeacherOtpStep";
import TeacherCompleteStep from "@/components/teacher-onboarding/TeacherCompleteStep";

const LINK_STATUS_META = {
  expired: {
    icon: Clock,
    badge: "Expired",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    title: "Registration link expired",
    fallback:
      "This temporary registration link has expired. Please ask your school administrator to generate a new link.",
  },
  revoked: {
    icon: Ban,
    badge: "Revoked",
    badgeCls: "bg-red-50 text-red-700 border-red-200",
    title: "Registration link revoked",
    fallback:
      "This registration link was revoked by your school administrator. Please request a new link.",
  },
  used: {
    icon: CheckCircle2,
    badge: "Already used",
    badgeCls: "bg-blue-50 text-blue-700 border-blue-200",
    title: "Registration link already used",
    fallback:
      "This one-time registration link has already been used. If you already created an account, sign in below; otherwise contact your school administrator.",
  },
  rate_limited: {
    icon: AlertCircle,
    badge: "Too many attempts",
    badgeCls: "bg-red-50 text-red-700 border-red-200",
    title: "Please wait before trying again",
    fallback: "Too many verification attempts. Please wait a few minutes and try again.",
  },
  invalid: {
    icon: AlertCircle,
    badge: "Invalid link",
    badgeCls: "bg-red-50 text-red-700 border-red-200",
    title: "Invalid registration link",
    fallback:
      "This registration link is not valid. Please check the link or ask your school administrator for a new one.",
  },
};

export default function TeacherOnboarding() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { refresh: refreshAuthz } = useAuthorization();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [linkErrorState, setLinkErrorState] = useState(null); // { reason, message }
  const [invitation, setInvitation] = useState({ school_name: "", teacher_name: "" });
  const [account, setAccount] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [passwords, setPasswords] = useState({ password: "", confirm: "" });
  const [linkedSchool, setLinkedSchool] = useState("");

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = (urlParams.get("invite") || urlParams.get("token") || "").trim();
    const codeFromUrl = (urlParams.get("code") || "").trim();

    if (tokenFromUrl) {
      setInviteToken(tokenFromUrl);
      if (isAuthenticated) {
        // Returning from login or already signed in — verify & link teacher directly
        linkTeacher({ inviteToken: tokenFromUrl });
        return;
      }
      verifyLinkToken(tokenFromUrl);
      return;
    }

    if (codeFromUrl) {
      setInviteCode(codeFromUrl.toUpperCase());
      if (isAuthenticated) {
        // Returning from login — link the teacher directly
        linkTeacher({ inviteCode: codeFromUrl.toUpperCase() });
        return;
      }
      // Not authed — pre-fill code and go to code entry
      setStep(1);
      return;
    }

    // Already signed in (for example with Google) before joining: skip the
    // welcome screen so the invitation links straight to this account.
    if (isAuthenticated) setStep(1);
  }, []);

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
        return;
      }
      await base44.functions.invoke("claimAppRole", { role: "teacher" });
      await refreshAuthz().catch(() => {});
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
  };

  const handleVerifyCode = async () => {
    setSubmitting(true);
    setError("");
    try {
      const res = await base44.functions.invoke("verifyTeacherInvitation", {
        inviteCode: inviteCode.trim(),
      });
      const data = res.data || res;
      setInvitation({ school_name: data.school_name, teacher_name: data.teacher_name });
      // Pre-fill teacher name from invitation if available (split into first/surname)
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
    setStep(4);
  };

  // A teacher who signed up with Google already has a verified account, so the
  // invitation is linked straight away — no password or email code needed.
  const handleVerifiedContinue = () => {
    if (isAuthenticated) {
      linkTeacher(
        inviteToken ? { inviteToken } : { inviteCode: inviteCode.trim() }
      );
      return;
    }
    setStep(3);
  };

  const handlePasswordNext = async () => {
    setSubmitting(true);
    setError("");
    try {
      await base44.auth.register({
        email: account.email.trim(),
        password: passwords.password,
        first_name: account.first_name.trim(),
        last_name: account.last_name.trim(),
      });
      setStep(5);
    } catch (err) {
      setError(err?.message || "Could not create your account.");
    }
    setSubmitting(false);
  };

  const handleOtpVerify = async (otpCode) => {
    setSubmitting(true);
    setError("");
    try {
      await base44.auth.verifyOtp({ email: account.email.trim(), otpCode });
      await base44.auth.loginViaEmailPassword(account.email.trim(), passwords.password);
      let attempts = 0;
      let me = await base44.auth.me();
      while (!me && attempts < 5) {
        await new Promise((r) => setTimeout(r, 400));
        me = await base44.auth.me();
        attempts++;
      }
      // Now authenticated — create teacher record and consume invitation
      const res = await base44.functions.invoke("registerTeacher", {
        ...(inviteToken ? { inviteToken } : { inviteCode: inviteCode.trim() }),
        firstName: account.first_name.trim(),
        lastName: account.last_name.trim(),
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

  const handleLoginRedirect = () => {
    const returnTo = inviteToken
      ? `/teacher-register?invite=${encodeURIComponent(inviteToken)}`
      : inviteCode.trim()
      ? `/teacher-register?code=${encodeURIComponent(inviteCode.trim())}`
      : "/teacher-register";
    navigate(`/signin?returnTo=${encodeURIComponent(returnTo)}`);
  };

  if (loading || (submitting && step === 0)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AppLoader className="h-auto" />
      </div>
    );
  }

  if (linkErrorState) {
    const meta = LINK_STATUS_META[linkErrorState.reason] || LINK_STATUS_META.invalid;
    const StatusIcon = meta.icon;
    return (
      <OnboardingShell>
        <div className="text-center py-4 space-y-4">
          <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center mx-auto">
            <StatusIcon className="h-7 w-7 text-foreground" />
          </div>
          <div>
            <span
              className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border ${meta.badgeCls}`}
            >
              {meta.badge}
            </span>
            <h1 className="text-2xl font-bold tracking-tight mt-3">{meta.title}</h1>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              {linkErrorState.message || meta.fallback}
            </p>
          </div>
          <div className="pt-2 space-y-2.5">
            <Button
              onClick={() => {
                setLinkErrorState(null);
                setInviteToken("");
                setError("");
                setStep(1);
              }}
              className="w-full h-11"
            >
              <KeyRound className="h-4 w-4 mr-2" />
              Enter an invitation code manually
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate("/signin")}
              className="w-full h-11"
            >
              <LogIn className="h-4 w-4 mr-2" />
              Sign in to an existing account
            </Button>
          </div>
        </div>
      </OnboardingShell>
    );
  }

  if (step === 0)
    return (
      <TeacherWelcomeStep
        onJoin={() => setStep(1)}
        onLogin={() => navigate("/signin")}
      />
    );
  if (step === 1)
    return (
      <TeacherInviteCodeStep
        inviteCode={inviteCode}
        onChange={setInviteCode}
        onVerify={handleVerifyCode}
        onBack={isAuthenticated ? undefined : () => setStep(0)}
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
        onBack={
          inviteToken
            ? undefined
            : () => setStep(1)
        }
      />
    );
  if (step === 3)
    return (
      <TeacherAccountStep
        account={account}
        onChange={setAccount}
        onNext={handleAccountNext}
        onBack={() => setStep(2)}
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
      />
    );
  if (step === 5)
    return (
      <TeacherOtpStep
        email={account.email}
        onVerify={handleOtpVerify}
        onBack={() => setStep(4)}
        loading={submitting}
        error={error}
      />
    );

  // Step 6 — completion (linkedSchool set by either new-account or existing-account path)
  return (
    <TeacherCompleteStep
      schoolName={linkedSchool || invitation.school_name}
      onGoToDashboard={() => {
        window.location.href = "/teacher";
      }}
    />
  );
}
