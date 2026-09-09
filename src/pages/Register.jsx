import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, UserPlus, CheckCircle2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { ILLUSTRATED_ICONS } from "@/lib/illustratedIcons";
import SocialAuthButtons from "@/components/auth/SocialAuthButtons";

export default function Register() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim()) {
      setError("Please enter your full name.");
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
      await base44.auth.register({ email, password, full_name: fullName.trim() });
      setOtpSent(true);
      setLoading(false);
    } catch (err) {
      setError(err?.message || "Could not create account. Please try again.");
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setVerifying(true);
    try {
      await base44.auth.verifyOtp({ email, otpCode: otp });
      const { access_token } = await base44.auth.loginViaEmailPassword(email, password);
      window.location.href = "/setup";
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
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      illustration={ILLUSTRATED_ICONS.authHero}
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
        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            type="text"
            placeholder="e.g. Adaeze Okonkwo"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            autoComplete="name"
            className="h-11"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="you@school.edu.ng"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="h-11"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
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
          <Input
            id="confirmPassword"
            type="password"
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
        <SocialAuthButtons returnTo="/setup" />
      </form>
    </AuthLayout>
  );
}