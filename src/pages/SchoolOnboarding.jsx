import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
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
import SchoolModeStep from "@/components/onboarding/SchoolModeStep";
import CompleteStep from "@/components/onboarding/CompleteStep";
import ResumeSetupNotice from "@/components/onboarding/ResumeSetupNotice";
import { isEmailAlreadyRegistered, EMAIL_TAKEN_MESSAGE } from "@/lib/authErrors";
import { upperName } from "@/lib/nameCase";
import { generateReferralCode, attributeReferral, getStoredReferralCode } from "@/lib/referral";
import { generateSubjectRecordsForClasses } from "@/lib/nigerianCurriculum";
import { captureSelectedPlanFromUrl, readSelectedPlan } from "@/lib/planSelection";

export default function SchoolOnboarding() {
  const navigate = useNavigate();
  const { isAuthenticated, user: authUser, checkUserAuth } = useAuth();
  const { refresh: refreshAuthorization } = useAuthorization();
  const [step, setStep] = useState(0);
  const [isAuthed, setIsAuthed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [school, setSchool] = useState(() => ({
    name: "",
    school_type: "",
    state: "",
    city: "",
    referral_code: getStoredReferralCode() || "",
  }));
  const [username, setUsername] = useState("");
  const [admin, setAdmin] = useState({ first_name: "", surname: "", phone: "", email: "" });
  const [passwords, setPasswords] = useState({ password: "", confirm: "" });
  const [schoolId, setSchoolId] = useState(null);
  const [summary, setSummary] = useState({ classes: 0 });
  const [resumed, setResumed] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);
  const hasResumedRef = useRef(false);

  // Capture any plan chosen on the home page pricing section (?plan=...&billing=...)
  useEffect(() => {
    captureSelectedPlanFromUrl();
  }, []);

  // Resume detection: check what setup records already exist and jump to the
  // first unfinished step. This handles users whose account was created and
  // email verified but never completed school setup due to a network failure.
  useEffect(() => {
    if (!isAuthenticated || !authUser) return;
    if (hasResumedRef.current) return; // only run once — don't re-trigger when authUser updates mid-onboarding
    hasResumedRef.current = true;
    let cancelled = false;

    const checkAndResume = async () => {
      setLoading(true);
      const fullName = authUser?.full_name || `${authUser?.first_name || ""} ${authUser?.last_name || ""}`.trim();
      const parts = fullName.split(/\s+/);
      setAdmin((a) => ({ ...a, first_name: parts[0] || "", surname: parts.slice(1).join(" ") || "", email: authUser?.email || "" }));
      setIsAuthed(true);

      // Look for an existing school — try admin_user_id first (most reliable),
      // then school_id, then admin_email as fallback
      let existingSchool = null;
      const tryQueries = [
        { admin_user_id: authUser.id },
        ...(authUser?.school_id ? [{ id: authUser.school_id }] : []),
        { admin_email: authUser.email },
      ];
      for (const q of tryQueries) {
        const result = await base44.entities.School.filter(q);
        existingSchool = result?.items?.[0] || result?.[0];
        if (existingSchool) break;
      }

      if (cancelled) return;

      if (!existingSchool) {
        // No school found — start fresh at school details
        setStep(1);
        setLoading(false);
        return;
      }

      // School exists — hydrate state from the existing record
      setSchoolId(existingSchool.id);
      setSchool({ name: existingSchool.name || "", school_type: existingSchool.school_type || "", state: existingSchool.state || "", city: existingSchool.city || "" });
      setUsername(existingSchool.username || "");

      // Ensure app_role and school_id are set on the user (may be missing if
      // createSchoolAndAdmin was interrupted before updateMe completed)
      if (!authUser?.app_role || !authUser?.school_id) {
        await base44.functions.invoke("claimAppRole", { role: "admin" });
        await checkUserAuth();
      }

      // Attribute referral if a code is still stored (handles interrupted onboarding)
      await attributeReferral(base44, existingSchool.id);

      // Ensure SchoolAdmin record exists
      const adminRecords = await base44.entities.SchoolAdmin.filter({ school_id: existingSchool.id, user_id: authUser.id });
      const adminList = adminRecords?.items || adminRecords;
      if (adminList.length === 0) {
        await base44.entities.SchoolAdmin.create({
          school_id: existingSchool.id, user_id: authUser.id,
          full_name: upperName(`${parts[0]} ${parts.slice(1).join(" ")}`.trim() || authUser?.full_name || authUser?.email),
          email: authUser.email, created_by: authUser.id, is_owner: true, status: "active",
          can_manage_teachers: true, can_manage_students: true, can_manage_parents: true,
          can_manage_fees: true, can_manage_reports: true, can_view_finance: true,
          can_delete_records: true, can_manage_admins: true,
        });
      }

      // Ensure Subscription exists (7-day free trial)
      const subRecords = await base44.entities.Subscription.filter({ school_id: existingSchool.id });
      const subList = subRecords?.items || subRecords;
      if (subList.length === 0) {
        const now = new Date();
        const today = now.toISOString().split("T")[0];
        const trialExpiry = new Date(now.getTime() + 7 * 86400000).toISOString().split("T")[0];
        await base44.entities.Subscription.create({
          school_id: existingSchool.id, current_plan: "basic", subscription_status: "trial",
          start_date: today, expiry_date: trialExpiry, billing_mode: "monthly",
        });
      }

      const chosenPlan = readSelectedPlan();
      if (chosenPlan?.plan && !authUser?.preferred_plan) {
        base44.auth.updateMe({
          preferred_plan: chosenPlan.plan,
          preferred_billing_mode: chosenPlan.billing,
        }).catch(() => {});
      }

      if (cancelled) return;

      // Check if AcademicYear exists — that's the checkpoint for "essential setup done"
      const yearRecords = await base44.entities.AcademicYear.filter({ school_id: existingSchool.id });
      const yearList = yearRecords?.items || yearRecords;

      if (cancelled) return;

      if (yearList.length > 0) {
        // Academic year exists — essential setup is complete, go to dashboard.
        // Re-resolve first so the dashboard guard no longer sees an unfinished setup.
        await refreshAuthorization();
        navigate("/admin");
      } else {
        // Resume at academic session step (first unfinished after school creation)
        setResumed(true);
        setStep(7);
      }
      setLoading(false);
    };

    checkAndResume();
    return () => { cancelled = true; };
  }, [navigate, isAuthenticated, authUser]);

  const createSchoolAndAdmin = async () => {
    const user = await base44.auth.me();

    // Idempotency: if a school already exists for this user, reuse it instead
    // of creating a duplicate (happens when createSchoolAndAdmin is retried
    // after a partial failure or when resuming an interrupted onboarding)
    const existingResult = await base44.entities.School.filter({ admin_user_id: user.id });
    const existingSchool = existingResult?.items?.[0] || existingResult?.[0];

    let newSchool;
    if (existingSchool) {
      newSchool = existingSchool;
    } else {
      let referralCode = generateReferralCode();
      let codeCheck = await base44.entities.School.filter({ referral_code: referralCode });
      while (codeCheck.length > 0) {
        referralCode = generateReferralCode();
        codeCheck = await base44.entities.School.filter({ referral_code: referralCode });
      }
      newSchool = await base44.entities.School.create({
        name: upperName(school.name), username, school_type: school.school_type, state: school.state, city: school.city,
        admin_email: user.email, admin_user_id: user.id, admin_phone: admin.phone, referral_code: referralCode,
      });
    }

    await base44.functions.invoke("claimAppRole", { role: "admin" });
    await checkUserAuth();

    // Attribute referral AFTER app_role is set so RLS allows the Referral.create
    await attributeReferral(base44, newSchool.id, school.referral_code);

    // Ensure SchoolAdmin record exists (skip if already created)
    const adminRecords = await base44.entities.SchoolAdmin.filter({ school_id: newSchool.id, user_id: user.id });
    const adminList = adminRecords?.items || adminRecords;
    if (adminList.length === 0) {
      await base44.entities.SchoolAdmin.create({
        school_id: newSchool.id, user_id: user.id, full_name: upperName(`${admin.first_name} ${admin.surname}`.trim() || user.full_name || user.email),
        email: user.email, created_by: user.id, is_owner: true, status: "active",
        can_manage_teachers: true, can_manage_students: true, can_manage_parents: true,
        can_manage_fees: true, can_manage_reports: true, can_view_finance: true,
        can_delete_records: true, can_manage_admins: true,
      });
    }

    // Ensure Subscription exists (7-day free trial, skip if already created)
    const subRecords = await base44.entities.Subscription.filter({ school_id: newSchool.id });
    const subList = subRecords?.items || subRecords;
    if (subList.length === 0) {
      const now = new Date();
      const today = now.toISOString().split("T")[0];
      const trialExpiry = new Date(now.getTime() + 7 * 86400000).toISOString().split("T")[0];
      await base44.entities.Subscription.create({
        school_id: newSchool.id, current_plan: "basic", subscription_status: "trial",
        start_date: today, expiry_date: trialExpiry, billing_mode: "monthly",
      });
    }

    const chosenPlan = readSelectedPlan();
    if (chosenPlan?.plan) {
      base44.auth.updateMe({
        preferred_plan: chosenPlan.plan,
        preferred_billing_mode: chosenPlan.billing,
      }).catch(() => {});
    }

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
    setSubmitting(true); setError(""); setEmailTaken(false);
    try {
      await base44.auth.register({ email: admin.email, password: passwords.password, full_name: upperName(`${admin.first_name} ${admin.surname}`.trim()) });
      setStep(5);
    } catch (err) {
      if (isEmailAlreadyRegistered(err)) {
        setEmailTaken(true);
        setError(EMAIL_TAKEN_MESSAGE);
      } else {
        setError(err?.message || "Could not create your account.");
      }
    }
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
      let createdClasses = [];
      if (classes.length > 0) {
        const result = await base44.entities.Class.bulkCreate(classes.map((c) => ({ name: c.name, school_id: schoolId, level: c.level, capacity: 30 })));
        createdClasses = Array.isArray(result) ? result : (result?.records || result?.items || []);
      }
      // Auto-create Nigerian curriculum subjects for each new class
      const subjectRecords = generateSubjectRecordsForClasses(createdClasses, schoolId);
      if (subjectRecords.length > 0) {
        await base44.entities.Subject.bulkCreate(subjectRecords);
      }
      setSummary((s) => ({ ...s, classes: classes.length }));
      setStep(9);
    } catch (err) { setError(err?.message || "Could not create classes."); }
    setSubmitting(false);
  };

  // Setup is finished: refresh the resolved context before the dashboard opens,
  // otherwise its guard still reads the setup as incomplete and sends them back.
  const handleGoToDashboard = async () => {
    await refreshAuthorization();
    navigate("/admin");
  };

  const handleSchoolModeNext = async ({ school_mode, motto }) => {
    setSubmitting(true); setError("");
    try {
      await base44.entities.School.update(schoolId, { school_mode, motto });
      setSchool((s) => ({ ...s, school_mode, motto }));
      setStep(10);
    } catch (err) { setError(err?.message || "Could not save your school details."); }
    setSubmitting(false);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><AppLoader className="h-auto" /></div>;

  const resumeNotice = resumed ? <ResumeSetupNotice /> : null;

  if (step === 0) return <WelcomeStep onCreate={() => setStep(1)} onLogin={() => navigate("/login")} />;
  if (step === 1) return <SchoolDetailsStep data={school} onChange={setSchool} onNext={handleSchoolDetailsNext} onBack={isAuthed ? undefined : () => setStep(0)} />;
  if (step === 2) return <UsernameStep school={school} username={username} onChange={setUsername} onNext={() => setStep(3)} onBack={() => setStep(1)} />;
  if (step === 3) return <AdminAccountStep data={admin} onChange={setAdmin} onNext={handleAdminNext} onBack={() => setStep(2)} isAuthed={isAuthed} loading={submitting} error={error} />;
  if (step === 4) return <SecureAccountStep passwords={passwords} onChange={setPasswords} onNext={handleSecureNext} onBack={() => setStep(3)} loading={submitting} error={error} emailTaken={emailTaken} />;
  if (step === 5) return <OtpStep email={admin.email} onVerify={handleOtpVerify} onBack={() => setStep(4)} onChangeEmail={() => setStep(3)} loading={submitting} error={error} />;

  if (step === 6) return (
    <OnboardingShell title="Let's set up your school" subtitle="We'll get the basics ready so you can start using Sqool Pilot.">
      <SetupProgress current="school" />
      <div className="space-y-3 mb-6">
        {["School information", "Academic session", "Classes", "School type"].map((label, i) => (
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

  if (step === 7) return <AcademicSessionStep onNext={handleAcademicSessionNext} onBack={() => setStep(6)} loading={submitting} error={error} notice={resumeNotice} />;
  if (step === 8) return <ClassesStep schoolType={school.school_type} onNext={handleClassesNext} onBack={() => setStep(7)} loading={submitting} error={error} notice={resumeNotice} />;
  if (step === 9) return <SchoolModeStep data={school} onChange={setSchool} onNext={handleSchoolModeNext} onBack={() => setStep(8)} loading={submitting} error={error} notice={resumeNotice} />;
  if (step === 10) return <CompleteStep schoolName={school.name} username={username} summary={summary} schoolMode={school.school_mode} motto={school.motto} onGoToDashboard={handleGoToDashboard} />;

  return null;
}