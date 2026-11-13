import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Loader2, LogIn } from "@/lib/icons";
import AuthLayout from "@/components/AuthLayout";
import SocialAuthButtons from "@/components/auth/SocialAuthButtons";
import { sanitizeReturnTo } from "@/lib/safeRedirect";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // The query string is attacker-controlled: only an in-app path is followed,
  // never a scheme (javascript:, https://…) or another origin.
  const searchParams = new URLSearchParams(window.location.search);
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo") || searchParams.get("from_url"));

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

  return (
    <AuthLayout
      icon={LogIn}
      title="Sign in to Sqool Pilot"
      subtitle="Enter your credentials to access your dashboard"
      footer={
        <span>
          New to Sqool Pilot?{" "}
          <a href="/create-account" className="font-semibold text-primary hover:underline">
            Create an account
          </a>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <a
              href="/forgot-password"
              className="text-xs text-primary hover:underline font-medium"
            >
              Forgot password?
            </a>
          </div>
          <PasswordInput
            id="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className="h-11"
          />
        </div>
        <Button type="submit" className="w-full h-11" loading={loading}>
          Sign in
        </Button>
        <SocialAuthButtons returnTo={returnTo} />
      </form>
    </AuthLayout>
  );
}