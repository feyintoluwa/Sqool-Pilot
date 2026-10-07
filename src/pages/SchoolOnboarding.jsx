import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import AppLoader from "@/components/shared/AppLoader";
import { Button } from "@/components/ui/button";
import { Check, ArrowRight } from "@/lib/icons";
import OnboardingShell from "@/components/onboarding/OnboardingShell";
import SetupProgress from "@/components/onboarding/SetupProgress";
import WelcomeStep from "@/components/onboarding/WelcomeStep";
import SchoolDetailsStep from "@/components/onboarding/SchoolDetailsStep";
import UsernameStep from "@/components/onboarding/UsernameStep";
import AdminAccountStep from "@/components/onboarding/AdminAccountStep";
import SecureAccountStep from "@/components/onboarding/SecureAccountStep";
import OtpStep from "@/components/onboarding/OtpStep";
import AcademicSessionStep from "@/components/onboarding/AcademicSessionStep";
import ClassesStep from "@/components/onboarding/ClassesStep";
import TeachersStep from "@/components/onboarding/TeachersStep";
import StudentsStep from "@/components/onboarding/StudentsStep";
import CompleteStep from "@/components/onboarding/CompleteStep";
import { generateReferralCode, attributeReferral } from "@/lib/referral";

export default function SchoolOnboarding() {
  const navigate = useNavigate();
  const { isAuthenticated, user: authUser, checkUserAuth } = useAuth();
  const [step, setStep] = useState(0);
  const [isAuthed, setIsAuthed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [school, setSchool] = useState({ name: "", school_type: "", state: "", city: "" });
  const [username, setUsername] = useState("");
  const [admin, setAdmin] = useState({ first_name: "", surname: "", phone: "", email: "" });
  const [passwords, setPasswords] = useState({ password: "", confirm: "" });
  const [schoolId, setSchoolId] = useState(null);
  const [summary, setSummary] = useState({ classes: 0, teachers: 0, students: 0 });

  useEffect(() => {
    if (isAuthenticated && authUser) {
      if (authUser?.app_role === "admin" && authUser?.school_id) { navigate("/admin"); return; }
      setIsAuthed(true);
      const fullName = authUser?.full_name || `${authUser?.first_name || ""} ${authUser?.last_name || ""}`.trim();
      const parts = fullName.split(/\s+/);
      setAdmin((a) => ({ ...a, first_name: parts[0] || "", surname: parts.slice(1).join(" ") || "", email: authUser?.email || "" }));
      setStep(1);
    }
  }, [navigate]);

  const createSchoolAndAdmin = async () => {
    const user = await base44.auth.me();
    // Generate a unique referral code for this school
    let referralCode = generateReferralCode();
    let codeCheck = await base44.entities.School.filter({ referral_code: referralCode });
    while (codeCheck.length > 0) {
      referralCode = generateReferralCode();
      codeCheck = await base44.entities.School.filter({ referral_code: referralCode });
    }
    const newSchool = await base44.entities.School.create({
      name: school.name, username, school_type: school.school_type, state: school.state, city: school.city,
      admin_email: user.email, admin_user_id: user.id, admin_phone: admin.phone, referral_code: referralCode,
    });
    // Attribute referral if the user arrived via a referral link
    await attributeReferral(base44, newSchool.id, newSchool.name);
    await base44.auth.updateMe({ app_role: "admin", school_id: newSchool.id });
    await checkUserAuth();
    await base44.entities.SchoolAdmin.create({
      school_id: newSchool.id, user_id: user.id, full_name: `${admin.first_name} ${admin.surname}`.trim() || user.full_name || user.email,
      email: user.email, created_by: user.id, is_owner: true, status: "active",
      can_manage_teachers: true, can_manage_students: true, can_manage_parents: true,
      can_manage_fees: true, can_manage_reports: true, can_view_finance: true,
      can_delete_records: true, can_manage_admins: true,
    });
    const today = new Date().toISOString().split("T")[0];
    await base44.entities.Subscription.create({
      school_id: newSchool.id, current_plan: "basic", subscription_status: "trial",
      start_date: today, billing_mode: "monthly",
    });
    base44.analytics.track({ eventName: "school_registered" });
    setSchoolId(newSchool.id);
    return newSchool;
  };

  const handleSchoolDetailsNext = () => {
    if (!username) setUsername(school.name.toLowerCase().replace(/[^a-z0-9]/g, ""));
    setStep(2);
  };

  const handleAdminNext = async () => {
    if (isAuthed) {
      setSubmitting(true); setError("");
      try { await createSchoolAndAdmin(); setStep(6); }
      catch (err) { setError(err?.message || "Could not create your school."); }
      setSubmitting(false);
    } else { setStep(4); }
  };

  const handleSecureNext = async () => {
    setSubmitting(true); setError("");
    try {
      await base44.auth.register({ email: admin.email, password: passwords.password, full_name: `${admin.first_name} ${admin.surname}`.trim() });
      setStep(5);
    } catch (err) { setError(err?.message || "Could not create your account."); }
    setSubmitting(false);
  };

  const handleOtpVerify = async (otpCode) => {
    setSubmitting(true); setError("");
    try {
      await base44.auth.verifyOtp({ email: admin.email, otpCode });
      await base44.auth.loginViaEmailPassword(admin.email, passwords.password);
      let attempts = 0; let me = await base44.auth.me();
      while (!me && attempts < 5) { await new Promise((r) => setTimeout(r, 400)); me = await base44.auth.me(); attempts++; }
      await createSchoolAndAdmin();
      setStep(6);
    } catch (err) { setError(err?.message || "Invalid or expired verification code."); }
    setSubmitting(false);
  };

  const handleAcademicSessionNext = async (data) => {
    setSubmitting(true); setError("");
    try {
      await base44.entities.AcademicYear.create({
        name: data.academicYear, school_id: schoolId, is_current: true,
        terms: [
          { name: "First Term", start_date: "", end_date: "", is_active: data.activeTerm === "First Term" },
          { name: "Second Term", start_date: "", end_date: "", is_active: data.activeTerm === "Second Term" },
          { name: "Third Term", start_date: "", end_date: "", is_active: data.activeTerm === "Third Term" },
        ],
      });
      setStep(8);
    } catch (err) { setError(err?.message || "Could not save academic session."); }
    setSubmitting(false);
  };

  const handleClassesNext = async (classes) => {
    setSubmitting(true); setError("");
    try {
      if (classes.length > 0) {
        await base44.entities.Class.bulkCreate(classes.map((c) => ({ name: c.name, school_id: schoolId, level: c.level, capacity: 30 })));
      }
      setSummary((s) => ({ ...s, classes: classes.length }));
      setStep(9);
    } catch (err) { setError(err?.message || "Could not create classes."); }
    setSubmitting(false);
  };

  const handleTeachersNext = async (teachers) => {
    setSubmitting(true); setError("");
    try {
      if (teachers.length > 0) {
        await base44.entities.Teacher.bulkCreate(teachers.map((t) => ({ full_name: t.full_name, email: t.email, phone: t.phone, school_id: schoolId, status: "active" })));
      }
      setSummary((s) => ({ ...s, teachers: teachers.length }));
      setStep(10);
    } catch (err) { setError(err?.message || "Could not save teachers."); }
    setSubmitting(false);
  };

  const handleStudentsNext = async (students) => {
    setSubmitting(true); setError("");
    try {
      if (students.length > 0) {
        await base44.entities.Student.bulkCreate(students.map((s) => ({ full_name: s.full_name, school_id: schoolId, parent_name: s.parent_name, parent_email: s.parent_email, parent_phone: s.parent_phone })));
      }
      setSummary((s) => ({ ...s, students: students.length }));
      setStep(11);
    } catch (err) { setError(err?.message || "Could not save students."); }
    setSubmitting(false);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><AppLoader className="h-auto" /></div>;

  if (step === 0) return <WelcomeStep onCreate={() => setStep(1)} onLogin={() => navigate("/login")} />;
  if (step === 1) return <SchoolDetailsStep data={school} onChange={setSchool} onNext={handleSchoolDetailsNext} onBack={() => setStep(0)} />;
  if (step === 2) return <UsernameStep username={username} onChange={setUsername} onNext={() => setStep(3)} onBack={() => setStep(1)} />;
  if (step === 3) return <AdminAccountStep data={admin} onChange={setAdmin} onNext={handleAdminNext} onBack={() => setStep(2)} isAuthed={isAuthed} loading={submitting} error={error} />;
  if (step === 4) return <SecureAccountStep passwords={passwords} onChange={setPasswords} onNext={handleSecureNext} onBack={() => setStep(3)} loading={submitting} error={error} />;
  if (step === 5) return <OtpStep email={admin.email} onVerify={handleOtpVerify} onBack={() => setStep(4)} loading={submitting} error={error} />;

  if (step === 6) return (
    <OnboardingShell title="Let's set up your school" subtitle="We'll get the basics ready so you can start using Sqool Pilot.">
      <SetupProgress current="school" />
      <div className="space-y-3 mb-6">
        {["School information", "Academic session", "Classes", "Staff", "Students"].map((label, i) => (
          <div key={label} className="flex items-center gap-3">
            <div className={`h-7 w-7 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${i === 0 ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
              {i === 0 ? <Check className="h-4 w-4" /> : i + 1}
            </div>
            <span className={`text-sm ${i === 0 ? "font-semibold" : "text-muted-foreground"}`}>{label}{i === 0 && " ✓"}</span>
          </div>
        ))}
      </div>
      <Button onClick={() => setStep(7)} className="w-full h-11">Continue <ArrowRight className="ml-2 h-4 w-4" /></Button>
    </OnboardingShell>
  );

  if (step === 7) return <AcademicSessionStep onNext={handleAcademicSessionNext} onBack={() => setStep(6)} loading={submitting} error={error} />;
  if (step === 8) return <ClassesStep schoolType={school.school_type} onNext={handleClassesNext} onBack={() => setStep(7)} loading={submitting} error={error} />;
  if (step === 9) return <TeachersStep onNext={handleTeachersNext} onBack={() => setStep(8)} loading={submitting} error={error} />;
  if (step === 10) return <StudentsStep onNext={handleStudentsNext} onBack={() => setStep(9)} loading={submitting} error={error} />;
  if (step === 11) return <CompleteStep schoolName={school.name} username={username} summary={summary} onGoToDashboard={() => navigate("/admin")} />;

  return null;
}