import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import AppLoader from "@/components/shared/AppLoader";
import TeacherWelcomeStep from "@/components/teacher-onboarding/TeacherWelcomeStep";
import TeacherInviteCodeStep from "@/components/teacher-onboarding/TeacherInviteCodeStep";
import TeacherVerifiedStep from "@/components/teacher-onboarding/TeacherVerifiedStep";
import TeacherAccountStep from "@/components/teacher-onboarding/TeacherAccountStep";
import TeacherPasswordStep from "@/components/teacher-onboarding/TeacherPasswordStep";
import TeacherOtpStep from "@/components/teacher-onboarding/TeacherOtpStep";
import TeacherCompleteStep from "@/components/teacher-onboarding/TeacherCompleteStep";

export default function TeacherOnboarding() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [invitation, setInvitation] = useState({ school_name: "", teacher_name: "" });
  const [account, setAccount] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [passwords, setPasswords] = useState({ password: "", confirm: "" });
  const [linkedSchool, setLinkedSchool] = useState("");

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const codeFromUrl = urlParams.get("code");

    if (codeFromUrl) {
      setInviteCode(codeFromUrl.toUpperCase());
      if (isAuthenticated) {
        // Returning from login — link the teacher directly
        linkTeacher(codeFromUrl.toUpperCase());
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

  const linkTeacher = async (code) => {
    setSubmitting(true);
    setError("");
    try {
      const res = await base44.functions.invoke("registerTeacher", { inviteCode: code });
      const data = res.data || res;
      await base44.functions.invoke("claimAppRole", { role: "teacher" });
      setLinkedSchool(data.school_name);
      setStep(6);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not link your account to the school.");
      setStep(1);
    }
    setSubmitting(false);
  };

  const handleVerifyCode = async () => {
    setSubmitting(true);
    setError("");
    try {
      const res = await base44.functions.invoke("verifyTeacherInvitation", { inviteCode: inviteCode.trim() });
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
      setError(err?.response?.data?.error || err?.message || "Could not verify this invitation code.");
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
      linkTeacher(inviteCode.trim());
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
        inviteCode: inviteCode.trim(),
        firstName: account.first_name.trim(),
        lastName: account.last_name.trim(),
        phone: account.phone.trim(),
      });
      const data = res.data || res;
      await base44.functions.invoke("claimAppRole", { role: "teacher" });
      setLinkedSchool(data.school_name);
      setStep(6);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Invalid or expired verification code.");
    }
    setSubmitting(false);
  };

  const handleLoginRedirect = () => {
    const code = inviteCode.trim();
    const returnTo = code ? `/teacher-register?code=${encodeURIComponent(code)}` : "/teacher-register";
    navigate(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AppLoader className="h-auto" />
      </div>
    );
  }

  if (submitting && step === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AppLoader className="h-auto" />
      </div>
    );
  }

  if (step === 0) return <TeacherWelcomeStep onJoin={() => setStep(1)} onLogin={() => navigate("/login")} />;
  if (step === 1) return <TeacherInviteCodeStep inviteCode={inviteCode} onChange={setInviteCode} onVerify={handleVerifyCode} onBack={isAuthenticated ? undefined : () => setStep(0)} loading={submitting} error={error} />;
  if (step === 2) return <TeacherVerifiedStep schoolName={invitation.school_name} teacherName={invitation.teacher_name} onContinue={handleVerifiedContinue} onLogin={handleLoginRedirect} onBack={() => setStep(1)} />;
  if (step === 3) return <TeacherAccountStep account={account} onChange={setAccount} onNext={handleAccountNext} onBack={() => setStep(2)} />;
  if (step === 4) return <TeacherPasswordStep passwords={passwords} onChange={setPasswords} onNext={handlePasswordNext} onBack={() => setStep(3)} loading={submitting} error={error} />;
  if (step === 5) return <TeacherOtpStep email={account.email} onVerify={handleOtpVerify} onBack={() => setStep(4)} loading={submitting} error={error} />;

  // Step 6 — completion (linkedSchool set by either new-account or existing-account path)
  return <TeacherCompleteStep schoolName={linkedSchool || invitation.school_name} onGoToDashboard={() => { window.location.href = "/teacher"; }} />;
}