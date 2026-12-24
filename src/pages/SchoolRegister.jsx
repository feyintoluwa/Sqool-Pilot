import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, AlertCircle, Info } from "@/lib/icons";
import OnboardingShell from "@/components/onboarding/OnboardingShell";
import { generateReferralCode, attributeReferral } from "@/lib/referral";

export default function SchoolRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ schoolName: "", username: "" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [globalError, setGlobalError] = useState("");

  const validateUsername = (val) => {
    if (!val) return "Username is required";
    if (/[A-Z]/.test(val)) return "Must be lowercase only";
    if (/\s/.test(val)) return "No spaces allowed";
    if (!/^[a-z0-9_]+$/.test(val)) return "Only letters, numbers and underscores allowed";
    if (val.length < 5) return "At least 5 characters required";
    return "";
  };

  const handleUsernameChange = (val) => {
    // Auto-lowercase and strip spaces as they type
    const cleaned = val.toLowerCase().replace(/\s/g, "");
    setForm((f) => ({ ...f, username: cleaned }));
    setErrors((e) => ({ ...e, username: validateUsername(cleaned) }));
  };

  const handleSubmit = async () => {
    const usernameError = validateUsername(form.username);
    const nameError = !form.schoolName ? "School name is required" : "";
    if (usernameError || nameError) {
      setErrors({ username: usernameError, schoolName: nameError });
      return;
    }

    setLoading(true);
    setGlobalError("");

    // Check username uniqueness
    const existing = await base44.entities.School.filter({ username: form.username });
    if (existing.length > 0) {
      setErrors({ username: "This username is already taken" });
      setLoading(false);
      return;
    }

    // Get current user
    const user = await base44.auth.me();

    // Generate a unique referral code for this school
    let referralCode = generateReferralCode();
    let codeCheck = await base44.entities.School.filter({ referral_code: referralCode });
    while (codeCheck.length > 0) {
      referralCode = generateReferralCode();
      codeCheck = await base44.entities.School.filter({ referral_code: referralCode });
    }

    // Create school record
    const newSchool = await base44.entities.School.create({
      name: form.schoolName,
      username: form.username,
      admin_email: user.email,
      admin_user_id: user.id,
      referral_code: referralCode
    });

    // Attribute referral if the user arrived via a referral link
    await attributeReferral(base44, newSchool.id);

    // Store app role and school_id in user data for RLS (server-verified)
    await base44.functions.invoke("claimAppRole", { role: "admin" });

    // Create owner SchoolAdmin record
    await base44.entities.SchoolAdmin.create({
      school_id: newSchool.id,
      user_id: user.id,
      full_name: user.full_name || user.email,
      email: user.email,
      created_by: user.id,
      is_owner: true,
      status: "active",
      can_manage_teachers: true,
      can_manage_students: true,
      can_manage_parents: true,
      can_manage_fees: true,
      can_manage_reports: true,
      can_view_finance: true,
      can_delete_records: true,
      can_manage_admins: true
    });

    // Create a 7-day free trial subscription for the new school
    const now = new Date();
    const today = now.toISOString().split("T")[0];
    const trialExpiry = new Date(now.getTime() + 7 * 86400000).toISOString().split("T")[0];
    await base44.entities.Subscription.create({
      school_id: newSchool.id,
      current_plan: "basic",
      subscription_status: "trial",
      start_date: today,
      expiry_date: trialExpiry,
      billing_mode: "monthly"
    });

    // Create a default current academic year so the admin lands ready to work
    const yr = new Date().getFullYear();
    await base44.entities.AcademicYear.create({
      name: `${yr}/${yr + 1}`,
      school_id: newSchool.id,
      is_current: true,
      terms: [
      { name: "First Term", start_date: "", end_date: "", is_active: false },
      { name: "Second Term", start_date: "", end_date: "", is_active: false },
      { name: "Third Term", start_date: "", end_date: "", is_active: false }]

    });

    base44.analytics.track({ eventName: "school_registered" });

    // Wait for the admin role to propagate before redirecting, so the user
    // lands on the dashboard instead of being bounced back to the landing page.
    let attempts = 0;
    let me = await base44.auth.me();
    while (me?.app_role !== "admin" && attempts < 5) {
      await new Promise((r) => setTimeout(r, 400));
      me = await base44.auth.me();
      attempts++;
    }

    window.location.href = "/admin";
  };

  return (
    <OnboardingShell
      title="Register Your School"
      subtitle="Create a Sqool Pilot account for your school"
      footer={
        <>
          Are you a teacher?{" "}
          <Link to="/teacher-register" className="text-[#0A52D4] dark:text-[#B4C5FF] font-semibold hover:underline">
            Register with invite code
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        {/* Password requirements reminder */}
        <div className="flex items-start gap-2.5 p-3 rounded-none bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] border-l-[3px] border-l-[#0A52D4] text-xs text-[#434654] dark:text-[#C3C6D7]">
          <Info className="h-4 w-4 text-[#0A52D4] dark:text-[#B4C5FF] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#191B23] dark:text-[#E1E2ED] mb-1">Password Requirements</p>
            <p>Your account password must include: <strong>letters</strong>, <strong>numbers</strong>, and at least one <strong>special character</strong> (e.g. @, #, !, $).</p>
          </div>
        </div>

        {globalError &&
        <div className="flex items-center gap-2 p-3 rounded-none border border-[#BA1A1A]/30 bg-[#FFDAD6]/40 dark:bg-[#93000A]/30 text-[#93000A] dark:text-[#FFDAD6] text-sm">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {globalError}
          </div>
        }

        <div>
          <Label>School Name</Label>
          <Input
            value={form.schoolName}
            onChange={(e) => {
              setForm((f) => ({ ...f, schoolName: e.target.value }));
              setErrors((er) => ({ ...er, schoolName: "" }));
            }}
            placeholder="e.g. Springfield Academy"
            className="mt-1.5 h-10 rounded-none" />
          
          {errors.schoolName && <p className="text-[#BA1A1A] text-xs mt-1">{errors.schoolName}</p>}
        </div>

        <div>
          <Label>School Username</Label>
          <p className="text-xs text-[#434654] dark:text-[#C3C6D7] mb-1.5 mt-1">Min. 5 characters — lowercase letters, numbers and underscores only</p>
          <Input
            value={form.username}
            onChange={(e) => handleUsernameChange(e.target.value)}
            placeholder="e.g. spring_academy"
            className="mt-0 h-10 rounded-none font-mono" />
          
          {errors.username && <p className="text-[#BA1A1A] text-xs mt-1">{errors.username}</p>}
          {form.username && !errors.username &&
          <p className="text-[#15803D] text-xs mt-1">✓ Username looks good</p>
          }
        </div>

        <Button
          onClick={handleSubmit}
          disabled={loading || !!errors.username || !form.schoolName || !form.username}
          className="w-full h-11 rounded-none font-semibold">
          
          {loading ? "Creating school..." : "Register School"}
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </OnboardingShell>);

}