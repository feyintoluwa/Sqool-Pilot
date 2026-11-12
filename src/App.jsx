import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "sonner";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClientInstance } from "@/lib/query-client";
import { BrowserRouter as Router, Route, Routes, Navigate } from "react-router-dom";
import PageNotFound from "./lib/PageNotFound";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import UserNotRegisteredError from "@/components/UserNotRegisteredError";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { base44 } from "@/api/base44Client";
import NetworkStatusToast from "@/components/shared/NetworkStatusToast";
import CookieConsentBanner from "@/components/shared/CookieConsentBanner";
import { ThemeProvider } from "@/lib/ThemeContext";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import { isTrustedAdminRecord, resolveIsSchoolOwner } from "@/lib/adminPermissions";
import { Loader2 } from "@/lib/icons";

// Pages — lazy-loaded so the initial bundle stays small and the first screen renders fast
const Landing = lazy(() => import("./pages/Landing"));
const SchoolOnboarding = lazy(() => import("./pages/SchoolOnboarding"));
const TeacherOnboarding = lazy(() => import("./pages/TeacherOnboarding"));

// Admin
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const Teachers = lazy(() => import("./pages/admin/Teachers"));
const Students = lazy(() => import("./pages/admin/Students"));
const Classes = lazy(() => import("./pages/admin/Classes"));
const AdminAttendance = lazy(() => import("./pages/admin/Attendance"));
const AdminGrades = lazy(() => import("./pages/admin/Grades"));
const AdminNotices = lazy(() => import("./pages/admin/Notices"));
const AdminSettings = lazy(() => import("./pages/admin/Settings"));
const InviteCodes = lazy(() => import("./pages/admin/InviteCodes"));
const AcademicYears = lazy(() => import("./pages/admin/AcademicYears"));
const Subjects = lazy(() => import("./pages/admin/Subjects"));
const SchoolCalendar = lazy(() => import("./pages/admin/SchoolCalendar"));
const FeeStructure = lazy(() => import("./pages/admin/FeeStructure"));
const FeeRecords = lazy(() => import("./pages/admin/FeeRecords"));
const AdminTeacherAttendance = lazy(() => import("./pages/admin/TeacherAttendance"));
const TeacherAttendanceConfig = lazy(() => import("./pages/admin/TeacherAttendanceConfig"));
const ParentLinks = lazy(() => import("./pages/admin/ParentLinks"));
const AdminManagement = lazy(() => import("./pages/admin/AdminManagement"));
const AdminSubscription = lazy(() => import("./pages/admin/Subscription"));
const PlatformSubscriptions = lazy(() => import("./pages/admin/PlatformSubscriptions"));
const ReferSchool = lazy(() => import("./pages/admin/ReferSchool"));
const Referrals = lazy(() => import("./pages/admin/Referrals"));
const RecycleBin = lazy(() => import("./pages/admin/RecycleBin"));
const StudentProfile = lazy(() => import("./pages/admin/StudentProfile"));
const TeacherProfile = lazy(() => import("./pages/admin/TeacherProfile"));

// Public pages
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));

// Auth
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const CreateAccount = lazy(() => import("./pages/CreateAccount"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ParentRegister = lazy(() => import("./pages/ParentRegister"));
const ParentConnect = lazy(() => import("./pages/ParentConnect"));
const PaymentCallback = lazy(() => import("./pages/PaymentCallback"));

// Teacher
const TeacherAttendancePage = lazy(() => import("./pages/teacher/TeacherAttendance"));
const TeacherDashboard = lazy(() => import("./pages/teacher/Dashboard"));
const MyClass = lazy(() => import("./pages/teacher/MyClass"));
const TeacherAttendance = lazy(() => import("./pages/teacher/Attendance"));
const TeacherGrades = lazy(() => import("./pages/teacher/Grades"));
const TeacherNotices = lazy(() => import("./pages/teacher/Notices"));
const TeacherSettings = lazy(() => import("./pages/teacher/Settings"));

// Parent
const ParentDashboard = lazy(() => import("./pages/parent/Dashboard"));
const ParentAttendance = lazy(() => import("./pages/parent/Attendance"));
const ParentGrades = lazy(() => import("./pages/parent/Grades"));
const ParentNotices = lazy(() => import("./pages/parent/Notices"));
const ParentFees = lazy(() => import("./pages/parent/Fees"));
const ParentSettings = lazy(() => import("./pages/parent/Settings"));

// Layout
const DashboardLayout = lazy(() => import("./components/layout/DashboardLayout"));

function DefaultSpinner() {
  return (
    <div className="flex items-center justify-center min-h-[100dvh]">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

function StartupScreen() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-background">
      <AppHeaderLogo className="w-64 h-auto" />
    </div>
  );
}

function RoleRouter() {
  const { user: authUser, isAuthenticated } = useAuth();
  const [role, setRole] = useState(null);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [isPlatformOwner, setIsPlatformOwner] = useState(false);
  const [hasTeacherRole, setHasTeacherRole] = useState(false);
  const [adminRecord, setAdminRecord] = useState(null);
  const [adminTitle, setAdminTitle] = useState("");
  const [isSchoolOwner, setIsSchoolOwner] = useState(false);
  const [hasLinkedChildren, setHasLinkedChildren] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [loading, setLoading] = useState(true);
  const adminRecordIdRef = useRef(null);
  const userIdRef = useRef(null);

  useEffect(() => {
    let cleanedUp = false;
    let unsubscribeRef = null;

    const load = async () => {
      if (!isAuthenticated || !authUser) {
        setLoading(false);
        return;
      }
      const user = authUser;
      const appRole = user?.app_role || null;
      setRole(appRole);
      const composedName = (user?.first_name || user?.last_name) ? `${user.first_name || ""} ${user.last_name || ""}`.trim() : (user?.full_name || "");
      setUserName(composedName);
      setUserEmail(user?.email || "");
      setIsPlatformOwner(user?.role === "admin");

      try {
        if (appRole === "admin" && user?.school_id) {
          // These three queries are independent — run them in parallel
          const [schools, myTeachers, schoolAdmins, academicYears] = await Promise.all([
            base44.entities.School.filter({ id: user.school_id }),
            base44.entities.Teacher.filter({ user_id: user.id }),
            base44.entities.SchoolAdmin.filter({ school_id: user.school_id }),
            base44.entities.AcademicYear.filter({ school_id: user.school_id }),
          ]);
          const school = (schools?.items?.[0] || schools?.[0]);
          setSchoolName(school?.name || "");
          setDisplayName(composedName);
          const teacherList = myTeachers?.items || myTeachers;
          setHasTeacherRole(teacherList.length > 0);
          const adminList = schoolAdmins?.items || schoolAdmins || [];
          const myEmail = (user.email || "").toLowerCase();
          const myAdminRecord =
            adminList.find((a) => a.user_id === user.id) ||
            adminList.find((a) => (a.email || "").toLowerCase() === myEmail) ||
            null;
          // Only owner-issued grants carry permissions
          const trustedAdminRecord = isTrustedAdminRecord(myAdminRecord, school);
          setAdminRecord(trustedAdminRecord);
          setAdminTitle(trustedAdminRecord?.title || "");
          adminRecordIdRef.current = myAdminRecord?.id || null;
          setIsSchoolOwner(resolveIsSchoolOwner(school, trustedAdminRecord, user));
          // Detect incomplete onboarding — school missing or no academic year
          const yearList = academicYears?.items || academicYears;
          setNeedsOnboarding(!school || yearList.length === 0);
        } else if (appRole === "admin") {
          // Admin with no school_id — onboarding was interrupted before the school was created
          setNeedsOnboarding(true);
          setDisplayName(composedName);
        } else if (appRole === "teacher" && user?.teacher_id) {
          const [teachers, schools] = await Promise.all([
            base44.entities.Teacher.filter({ id: user.teacher_id }),
            user?.school_id ? base44.entities.School.filter({ id: user.school_id }) : Promise.resolve([]),
          ]);
          const teacher = teachers?.items?.[0] || teachers?.[0];
          setDisplayName(teacher?.full_name || user?.full_name || "");
          const school = schools?.items?.[0] || schools?.[0];
          setSchoolName(school?.name || "");
        } else if (appRole === "parent" && user?.email) {
          const links = await base44.entities.ParentStudentLink.filter({ parent_email: user.email });
          const linkList = links?.items || links;
          setHasLinkedChildren(linkList.length > 0);
          if (linkList[0]?.school_id) {
            const schools = await base44.entities.School.filter({ id: linkList[0].school_id });
            const school = schools?.items?.[0] || schools?.[0];
            setSchoolName(school?.name || "");
          }
          setDisplayName(composedName);
        }
      } catch (err) {
        console.error("RoleRouter data load failed:", err);
      }

      userIdRef.current = user?.id || null;
      setLoading(false);

      // Realtime sync: react immediately to promotion / suspension / demotion
      // Only reload on update/delete — NOT create — to avoid reload loops
      // when the user's own SchoolAdmin record was just created during onboarding
      if (user?.id && !cleanedUp) {
        unsubscribeRef = base44.entities.SchoolAdmin.subscribe((event) => {
          if (event.type === "create") return;
          const evtUserId = event.data?.user_id;
          const evtRecordId = event.data?.id;
          const myId = userIdRef.current;
          const myAdminId = adminRecordIdRef.current;
          if (evtUserId === myId || (event.type === "delete" && evtRecordId === myAdminId)) {
            window.location.reload();
          }
        });
      }
    };

    load();

    return () => {
      cleanedUp = true;
      if (unsubscribeRef) {
        try { unsubscribeRef(); } catch { /* noop */ }
      }
    };
  }, [isAuthenticated, authUser?.id, authUser?.app_role, authUser?.school_id]);

  if (loading) {
    return <DefaultSpinner />;
  }

  return (
    <Suspense fallback={<DefaultSpinner />}>
      <Routes>
        <Route path="/" element={role ? <Navigate to={role === "parent" && !hasLinkedChildren ? "/parent-connect" : needsOnboarding ? "/school-register" : `/${role}`} /> : <Landing />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/create-account" element={<CreateAccount />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/parent-register" element={<ParentRegister />} />
        <Route path="/parent-connect" element={<ParentConnect />} />
        <Route path="/signup" element={<Navigate to={`/register${window.location.search}`} replace />} />
        <Route path="/payment/callback" element={<PaymentCallback />} />
        <Route path="/school-register" element={<SchoolOnboarding />} />
        <Route path="/teacher-register" element={<TeacherOnboarding />} />

        {/* Admin routes */}
        <Route element={<DashboardLayout role="admin" userName={userName} userEmail={userEmail} displayName={displayName} schoolName={schoolName} isPlatformOwner={isPlatformOwner} hasTeacherRole={hasTeacherRole} adminRecord={adminRecord} isSchoolOwner={isSchoolOwner} adminTitle={adminTitle} />}>
          <Route path="/admin" element={role === "admin" ? <AdminDashboard /> : <Navigate to="/" />} />
          <Route path="/admin/teachers" element={role === "admin" ? <Teachers /> : <Navigate to="/" />} />
          <Route path="/admin/students" element={role === "admin" ? <Students /> : <Navigate to="/" />} />
          <Route path="/admin/classes" element={role === "admin" ? <Classes /> : <Navigate to="/" />} />
          <Route path="/admin/attendance" element={role === "admin" ? <AdminAttendance /> : <Navigate to="/" />} />
          <Route path="/admin/grades" element={role === "admin" ? <AdminGrades /> : <Navigate to="/" />} />
          <Route path="/admin/notices" element={role === "admin" ? <AdminNotices /> : <Navigate to="/" />} />
          <Route path="/admin/settings" element={role === "admin" ? <AdminSettings /> : <Navigate to="/" />} />
          <Route path="/admin/invite-codes" element={role === "admin" ? <InviteCodes /> : <Navigate to="/" />} />
          <Route path="/admin/academic-years" element={role === "admin" ? <AcademicYears /> : <Navigate to="/" />} />
          <Route path="/admin/subjects" element={role === "admin" ? <Subjects /> : <Navigate to="/" />} />
          <Route path="/admin/calendar" element={role === "admin" ? <SchoolCalendar /> : <Navigate to="/" />} />
          <Route path="/admin/fee-structure" element={role === "admin" ? <FeeStructure /> : <Navigate to="/" />} />
          <Route path="/admin/fee-records" element={role === "admin" ? <FeeRecords /> : <Navigate to="/" />} />
          <Route path="/admin/teacher-attendance" element={role === "admin" ? <AdminTeacherAttendance /> : <Navigate to="/" />} />
          <Route path="/admin/teacher-attendance-config" element={role === "admin" ? <TeacherAttendanceConfig /> : <Navigate to="/" />} />
          <Route path="/admin/parent-links" element={role === "admin" ? <ParentLinks /> : <Navigate to="/" />} />
          <Route path="/admin/admin-management" element={role === "admin" ? <AdminManagement /> : <Navigate to="/" />} />
          <Route path="/admin/subscription" element={role === "admin" ? <AdminSubscription /> : <Navigate to="/" />} />
          <Route path="/admin/platform-subscriptions" element={role === "admin" ? <PlatformSubscriptions /> : <Navigate to="/" />} />
          <Route path="/admin/refer" element={role === "admin" ? <ReferSchool /> : <Navigate to="/" />} />
          <Route path="/admin/referrals" element={role === "admin" ? <Referrals /> : <Navigate to="/" />} />
          <Route path="/admin/recycle-bin" element={role === "admin" ? <RecycleBin /> : <Navigate to="/" />} />
          <Route path="/admin/students/:id" element={role === "admin" ? <StudentProfile /> : <Navigate to="/" />} />
          <Route path="/admin/teachers/:id" element={role === "admin" ? <TeacherProfile /> : <Navigate to="/" />} />
        </Route>

        {/* Teacher routes */}
        <Route element={<DashboardLayout role="teacher" userName={userName} userEmail={userEmail} displayName={displayName} schoolName={schoolName} adminTitle={adminTitle} />}>
          <Route path="/teacher" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherDashboard /> : <Navigate to="/" />} />
          <Route path="/teacher/class" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <MyClass /> : <Navigate to="/" />} />
          <Route path="/teacher/attendance" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherAttendance /> : <Navigate to="/" />} />
          <Route path="/teacher/grades" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherGrades /> : <Navigate to="/" />} />
          <Route path="/teacher/my-attendance" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherAttendancePage /> : <Navigate to="/" />} />
          <Route path="/teacher/notices" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherNotices /> : <Navigate to="/" />} />
          <Route path="/teacher/settings" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherSettings /> : <Navigate to="/" />} />
        </Route>

        {/* Parent routes */}
        <Route element={<DashboardLayout role="parent" userName={userName} userEmail={userEmail} displayName={displayName} schoolName={schoolName} adminTitle={adminTitle} />}>
          <Route path="/parent" element={role === "parent" ? (hasLinkedChildren ? <ParentDashboard /> : <Navigate to="/parent-connect" />) : <Navigate to="/" />} />
          <Route path="/parent/attendance" element={role === "parent" ? <ParentAttendance /> : <Navigate to="/" />} />
          <Route path="/parent/grades" element={role === "parent" ? <ParentGrades /> : <Navigate to="/" />} />
          <Route path="/parent/notices" element={role === "parent" ? <ParentNotices /> : <Navigate to="/" />} />
          <Route path="/parent/fees" element={role === "parent" ? <ParentFees /> : <Navigate to="/" />} />
          <Route path="/parent/settings" element={role === "parent" ? <ParentSettings /> : <Navigate to="/" />} />
        </Route>

        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Suspense>
  );
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return <StartupScreen />;
  }

  if (authError) {
    if (authError.type === "user_not_registered") {
      return <UserNotRegisteredError />;
    } else if (authError.type === "auth_required") {
      navigateToLogin();
      return null;
    }
  }

  return <RoleRouter />;
};

function App() {
  return (
    <ThemeProvider>
      <Router>
        <AuthProvider>
          <QueryClientProvider client={queryClientInstance}>
            <AuthenticatedApp />
            <Toaster />
            <SonnerToaster position="top-right" richColors closeButton />
            <NetworkStatusToast />
            <CookieConsentBanner />
          </QueryClientProvider>
        </AuthProvider>
      </Router>
    </ThemeProvider>
  );
}

export default App;