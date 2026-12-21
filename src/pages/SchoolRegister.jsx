import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { School, ArrowRight, AlertCircle, Info } from "@/lib/icons";
import { motion } from "framer-motion";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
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
    await attributeReferral(base44, newSchool.id, newSchool.name);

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
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-primary/10 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="text-center mb-8">
          <AppHeaderLogo className="w-64 h-auto mb-4" />
          <h1 className="text-2xl font-bold">Register Your School</h1>
          <p className="text-muted-foreground mt-2">Create a Sqool Pilot account for your school</p>
        </div>

        <Card className="p-6 border-0 shadow-lg space-y-5">
          {/* Password requirements reminder */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs text-muted-foreground">
            <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-foreground mb-1">Password Requirements</p>
              <p>Your account password must include: <strong>letters</strong>, <strong>numbers</strong>, and at least one <strong>special character</strong> (e.g. @, #, !, $).</p>
            </div>
          </div>

          {globalError &&
          <div className="flex items-center gap-2 p-3 rounded-xl bg-destructive/10 text-destructive text-sm">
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
              className="mt-1.5 h-10 rounded-xl" />
            
            {errors.schoolName && <p className="text-destructive text-xs mt-1">{errors.schoolName}</p>}
          </div>

          <div>
            <Label>School Username</Label>
            <p className="text-xs text-muted-foreground mb-1.5">Min. 5 characters — lowercase letters, numbers and underscores only</p>
            <Input
              value={form.username}
              onChange={(e) => handleUsernameChange(e.target.value)}
              placeholder="e.g. spring_academy"
              className="mt-0 h-10 rounded-xl font-mono" />
            
            {errors.username && <p className="text-destructive text-xs mt-1">{errors.username}</p>}
            {form.username && !errors.username &&
            <p className="text-success text-xs mt-1">✓ Username looks good</p>
            }
          </div>

          <Button
            onClick={handleSubmit}
            disabled={loading || !!errors.username || !form.schoolName || !form.username}
            className="w-full h-11 rounded-xl font-semibold">
            
            {loading ? "Creating school..." : "Register School"}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Are you a teacher?{" "}
            <Link to="/teacher-register" className="text-primary font-medium hover:underline">
              Register with invite code
            </Link>
          </p>
        </Card>
      </motion.div>
    </div>);

}