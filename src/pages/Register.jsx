import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Loader2, UserPlus, CheckCircle2 } from "@/lib/icons";
import AuthLayout from "@/components/AuthLayout";
import SocialAuthButtons from "@/components/auth/SocialAuthButtons";
import { captureReferralCode } from "@/lib/referral";
import { isValidEmail, suggestEmail } from "@/lib/email";
import EmailInput from "@/components/shared/EmailInput";
import ResendCodeButton from "@/components/shared/ResendCodeButton";
import { isEmailAlreadyRegistered, EMAIL_TAKEN_MESSAGE } from "@/lib/authErrors";

export default function Register() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);

  // Capture referral code from URL on mount
  useEffect(() => {
    captureReferralCode();
  }, []);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    if (!firstName.trim() || !surname.trim()) {
      setError("Please enter your first name and surname.");
      return;
    }
    if (!isValidEmail(email)) {
      const suggestion = suggestEmail(email);
      setError(suggestion ? `That email looks incomplete. Did you mean ${suggestion}?` : "Add a full email address, like chukwu@gmail.com.");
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
    setEmailTaken(false);
    try {
      await base44.auth.register({ email, password, full_name: `${firstName} ${surname}`.trim() });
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

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setVerifying(true);
    try {
      await base44.auth.verifyOtp({ email, otpCode: otp });
      await base44.auth.loginViaEmailPassword(email, password);
      // SPA navigation — faster and survives flaky networks better than a full reload
      navigate("/school-register");
    } catch (err) {
      setError(err?.message || "Invalid or expired verification code.");
      setVerifying(false);
    }
  };

  if (otpSent) {
    return (
      <AuthLayout
        icon={CheckCircle2}
        title="Verify your email"
        subtitle={`We sent a 6-digit code to ${email}`}
        footer={
          <span>
            Already have an account?{" "}
            <a href="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </a>
          </span>
        }
      >
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
              {error}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="otp">Verification code</Label>
            <Input
              id="otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              required
              className="h-11 text-center text-lg tracking-widest font-mono"
            />
          </div>
          <Button type="submit" className="w-full h-11" loading={verifying}>
            Verify and continue
          </Button>
          <ResendCodeButton email={email} />
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title="Create your Sqool Pilot account"
      subtitle="Register to manage your school on one platform"
      footer={
        <span>
          Already have an account?{" "}
          <a href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </a>
        </span>
      }
    >
      <form onSubmit={handleRegister} className="space-y-4">
        <SocialAuthButtons
          returnTo="/school-register"
          dividerLabel="Or sign up with email"
          dividerPosition="below"
        />
        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        {emailTaken && (
          <a href="/login" className="block text-center text-sm font-semibold text-primary hover:underline">
            Log in and continue your school setup
          </a>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="firstName">First name</Label>
            <Input
              id="firstName"
              type="text"
              placeholder="Adaeze"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              autoComplete="given-name"
              className="h-11"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="surname">Surname</Label>
            <Input
              id="surname"
              type="text"
              placeholder="Okonkwo"
              value={surname}
              onChange={(e) => setSurname(e.target.value)}
              required
              autoComplete="family-name"
              className="h-11"
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <EmailInput
            id="email"
            placeholder="you@school.edu.ng"
            value={email}
            onChange={setEmail}
            className="h-11"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
            className="h-11"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <PasswordInput
            id="confirmPassword"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
            className="h-11"
          />
        </div>
        <Button type="submit" className="w-full h-11" loading={loading}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}