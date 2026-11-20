import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { UserPlus, CheckCircle2, Info } from "@/lib/icons";
import { formatNigerianPhone } from "@/lib/phone";
import { isValidEmail, suggestEmail } from "@/lib/email";
import EmailInput from "@/components/shared/EmailInput";
import AuthLayout from "@/components/AuthLayout";
import ResendCodeButton from "@/components/shared/ResendCodeButton";
import SocialAuthButtons from "@/components/auth/SocialAuthButtons";
import { useAuth } from "@/lib/AuthContext";
import { upperName } from "@/lib/nameCase";

export default function ParentRegister() {
  const { isAuthenticated, user } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [googleUser, setGoogleUser] = useState(false);

  // Returning from Google sign-up: the name and email come from the Google
  // account, so the parent only has to confirm their phone number.
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    // Already set up as a parent — carry on to connecting their child.
    if (user.app_role === "parent") {
      window.location.href = "/parent-connect";
      return;
    }
    // A staff account has its own dashboard; only parents register here.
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
    if (!firstName.trim() || !surname.trim()) { setError("Please enter your first name and surname."); return; }
    if (!phone.trim()) { setError("Please enter your phone number."); return; }
    if (!isValidEmail(email)) {
      const suggestion = suggestEmail(email);
      setError(suggestion ? `That email looks incomplete. Did you mean ${suggestion}?` : "Add a full email address, like chukwu@gmail.com.");
      return;
    }
    if (password !== confirmPassword) { setError("Passwords do not match."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    setLoading(true);
    try {
      await base44.auth.register({ email, password, full_name: upperName(`${firstName} ${surname}`.trim()) });
      setOtpSent(true);
      setLoading(false);
    } catch (err) {
      setError(err?.message || "Could not create account. Please try again.");
      setLoading(false);
    }
  };

  // Google account is already verified — claim the parent role and continue.
  const handleGoogleComplete = async (e) => {
    e.preventDefault();
    setError("");
    if (!phone.trim()) { setError("Please enter your phone number."); return; }
    setLoading(true);
    try {
      await base44.functions.invoke("claimAppRole", { role: "parent" });
      await base44.auth.updateMe({ phone: phone.trim() });
      // Wait for the parent role to propagate before redirecting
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
      await base44.auth.verifyOtp({ email, otpCode: otp });
      await base44.auth.loginViaEmailPassword(email, password);
      await base44.functions.invoke("claimAppRole", { role: "parent" });
      await base44.auth.updateMe({ phone: phone.trim() });
      // Wait for the parent role to propagate before redirecting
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

  if (otpSent && !googleUser) {
    return (
      <AuthLayout
        icon={CheckCircle2}
        title="Verify your email"
        subtitle={`We sent a 6-digit code to ${email}`}
        footer={
          <span>
            Already have an account?{" "}
            <a href="/login" className="font-semibold text-primary hover:underline">Sign in</a>
          </span>
        }
      >
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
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
      title={googleUser ? "Finish your parent account" : "Join as a parent"}
      subtitle={
        googleUser
          ? "Your name and email come from Google. Add your phone number to continue."
          : "Create your account to stay connected to your child's school"
      }
      footer={
        <span>
          Already have an account?{" "}
          <a href="/login" className="font-semibold text-primary hover:underline">Sign in</a>
        </span>
      }
    >
      <form onSubmit={googleUser ? handleGoogleComplete : handleRegister} className="space-y-4">
        {!googleUser && (
          <SocialAuthButtons
            returnTo="/parent-register"
            actionLabel="Sign up"
            dividerLabel="Or sign up with email"
            dividerPosition="below"
          />
        )}
        {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        {!googleUser && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-primary/5 border border-primary/20 text-xs text-muted-foreground">
            <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <p>Your password needs letters, numbers, and at least one special character (e.g. @, #, !).</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="firstName">First name</Label>
            <Input
              id="firstName"
              type="text"
              placeholder="Adaeze"
              value={firstName}
              onChange={(e) => setFirstName(upperName(e.target.value))}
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
              onChange={(e) => setSurname(upperName(e.target.value))}
              required
              autoComplete="family-name"
              className="h-11"
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Phone number</Label>
          <Input
            id="phone"
            type="tel"
            placeholder="+2348012345678"
            value={phone}
            onChange={(e) => setPhone(formatNigerianPhone(e.target.value))}
            required
            autoComplete="tel"
            className="h-11"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <EmailInput
            id="email"
            placeholder="you@example.com"
            value={email}
            onChange={setEmail}
            disabled={googleUser}
            className="h-11"
          />
        </div>
        {!googleUser && (
          <>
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
          </>
        )}
        <Button type="submit" className="w-full h-11" loading={loading}>
          {googleUser ? "Continue" : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  );
}