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

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const returnTo = new URLSearchParams(window.location.search).get("returnTo") ||
    new URLSearchParams(window.location.search).get("from_url") || "/";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await base44.auth.loginViaEmailPassword(email, password);
      // If there's an explicit returnTo, respect it
      if (returnTo && returnTo !== "/") {
        window.location.href = returnTo;
        return;
      }
      // No returnTo — go straight to the user's dashboard based on their role
      const user = await base44.auth.me();
      const appRole = user?.app_role;
      if (appRole === "parent") {
        const links = await base44.entities.ParentStudentLink.filter({ parent_email: user.email });
        window.location.href = links.length > 0 ? "/parent" : "/parent-connect";
      } else if (appRole === "admin") {
        // Check if school setup is complete — if the school or academic year
        // is missing, resume onboarding instead of going to the dashboard
        if (user?.school_id) {
          const [schoolRes, yearRes] = await Promise.all([
            base44.entities.School.filter({ id: user.school_id }),
            base44.entities.AcademicYear.filter({ school_id: user.school_id }),
          ]);
          const school = schoolRes?.items?.[0] || schoolRes?.[0];
          const yearList = yearRes?.items || yearRes;
          if (!school || yearList.length === 0) {
            window.location.href = "/school-register";
            return;
          }
        }
        window.location.href = "/admin";
      } else if (appRole) {
        window.location.href = `/${appRole}`;
      } else {
        // Account exists but school setup was never completed — resume onboarding
        window.location.href = "/school-register";
      }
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
          <a href="/school-register" className="font-semibold text-primary hover:underline">
            Create a school account
          </a>
          {" or "}
          <a href="/parent-register" className="font-semibold text-primary hover:underline">
            join as a parent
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