import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClientInstance } from "@/lib/query-client";
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from "react-router-dom";
import PageNotFound from "./lib/PageNotFound";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import { AuthorizationProvider, useAuthorization } from "@/lib/authorization/AuthorizationContext";
import UserNotRegisteredError from "@/components/UserNotRegisteredError";
import { lazy, Suspense, useEffect } from "react";
import { registerPushServiceWorker } from "@/lib/webPush";
import { captureReferralCode } from "@/lib/referral";
import NetworkStatusToast from "@/components/shared/NetworkStatusToast";
import AddToHomeScreenPrompt from "@/components/shared/AddToHomeScreenPrompt";
import CookieConsentBanner from "@/components/shared/CookieConsentBanner";
import { ThemeProvider } from "@/lib/ThemeContext";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import BrandSpinner from "@/components/shared/BrandSpinner";
import { Loader2 } from "@/lib/icons";
import ShellGuard from "@/components/authz/ShellGuard";
import AuthorizationErrorScreen from "@/components/authz/AuthorizationErrorScreen";

// Pages — lazy-loaded so the initial bundle stays small and the first screen renders fast
const Landing = lazy(() => import("./pages/Landing"));
const SchoolOnboarding = lazy(() => import("./pages/SchoolOnboarding"));
const TeacherOnboarding = lazy(() => import("./pages/TeacherOnboarding"));

// Admin
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const ExecutiveBrief = lazy(() => import("./pages/admin/ExecutiveBrief"));
const Teachers = lazy(() => import("./pages/admin/Teachers"));
const SchoolHR = lazy(() => import("./pages/admin/SchoolHR"));
const StaffRecordsCredentials = lazy(() => import("./pages/admin/StaffRecordsCredentials"));
const TimetableManagement = lazy(() => import("./pages/admin/TimetableManagement"));
const Students = lazy(() => import("./pages/admin/Students"));
const AdminAdmissions = lazy(() => import("./pages/admin/Admissions"));
const AdminIdCards = lazy(() => import("./pages/admin/IdCards"));
const EnrollStudent = lazy(() => import("./pages/admin/EnrollStudent"));
const Classes = lazy(() => import("./pages/admin/Classes"));
const AdminAttendance = lazy(() => import("./pages/admin/Attendance"));
const AdminGrades = lazy(() => import("./pages/admin/Grades"));
const AdminNotices = lazy(() => import("./pages/admin/Notices"));
const AdminAlerts = lazy(() => import("./pages/admin/Alerts"));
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
const AdminAiUsage = lazy(() => import("./pages/admin/AiUsage"));
const PlatformAiCredits = lazy(() => import("./pages/platform/AiCredits"));
const PlatformSubscriptions = lazy(() => import("./pages/admin/PlatformSubscriptions"));
const PlatformOverview = lazy(() => import("./pages/platform/Overview"));
const PlatformSchools = lazy(() => import("./pages/platform/Schools"));
const PlatformSchoolDetail = lazy(() => import("./pages/platform/SchoolDetail"));
const PlatformAuditLog = lazy(() => import("./pages/platform/AuditLog"));
const PlatformFlaggedVacancies = lazy(() => import("./pages/platform/FlaggedVacancies"));
const PlatformSupportInbox = lazy(() => import("./pages/platform/SupportInbox"));
const SupportCenter = lazy(() => import("./pages/shared/SupportCenter"));
const PickupGate = lazy(() => import("./pages/shared/PickupGate"));
const CbtManager = lazy(() => import("./pages/shared/CbtManager"));
const ReferSchool = lazy(() => import("./pages/admin/ReferSchool"));
const Referrals = lazy(() => import("./pages/admin/Referrals"));
const RecycleBin = lazy(() => import("./pages/admin/RecycleBin"));
const SchoolArchive = lazy(() => import("./pages/admin/SchoolArchive"));
const StudentProfile = lazy(() => import("./pages/admin/StudentProfile"));
const TeacherProfile = lazy(() => import("./pages/admin/TeacherProfile"));
const ReportCardSettings = lazy(() => import("./pages/admin/ReportCardSettings"));

// Public pages
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));
const PublicCareersIndex = lazy(() => import("./pages/public/PublicCareersIndex"));
const SchoolCareers = lazy(() => import("./pages/public/SchoolCareers"));
const VacancyDetail = lazy(() => import("./pages/public/VacancyDetail"));
const EmbedCareers = lazy(() => import("./pages/public/EmbedCareers"));
const JobBoard = lazy(() => import("./pages/public/JobBoard"));
const ApplicationStatus = lazy(() => import("./pages/public/ApplicationStatus"));
const PublicAdmissionsForm = lazy(() => import("./pages/public/PublicAdmissionsForm"));
const VerifyIdCard = lazy(() => import("./pages/public/VerifyIdCard"));

// Auth
const Login = lazy(() => import("./pages/Login"));
const CreateAccount = lazy(() => import("./pages/CreateAccount"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ParentRegister = lazy(() => import("./pages/ParentRegister"));
const ParentConnect = lazy(() => import("./pages/ParentConnect"));
const PaymentCallback = lazy(() => import("./pages/PaymentCallback"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));

// Teacher
const TeacherAttendancePage = lazy(() => import("./pages/teacher/TeacherAttendance"));
const TeacherDashboard = lazy(() => import("./pages/teacher/Dashboard"));
const MyClass = lazy(() => import("./pages/teacher/MyClass"));
const TeacherAttendance = lazy(() => import("./pages/teacher/Attendance"));
const TeacherGrades = lazy(() => import("./pages/teacher/Grades"));
const TeacherNotices = lazy(() => import("./pages/teacher/Notices"));
const TeacherSettings = lazy(() => import("./pages/teacher/Settings"));
const TeacherMyOnboarding = lazy(() => import("./pages/teacher/MyOnboarding"));
const TeacherTimetable = lazy(() => import("./pages/teacher/Timetable"));
const TeacherAiAssistant = lazy(() => import("./pages/teacher/AiAssistant"));

// Parent
const ParentDashboard = lazy(() => import("./pages/parent/Dashboard"));
const ParentAttendance = lazy(() => import("./pages/parent/Attendance"));
const ParentGrades = lazy(() => import("./pages/parent/Grades"));
const ParentNotices = lazy(() => import("./pages/parent/Notices"));
const ParentFees = lazy(() => import("./pages/parent/Fees"));
const ParentSettings = lazy(() => import("./pages/parent/Settings"));
const ParentTimetable = lazy(() => import("./pages/parent/Timetable"));
const ParentSafePickup = lazy(() => import("./pages/parent/SafePickup"));
const ParentCbtPortal = lazy(() => import("./pages/parent/CbtPortal"));

// Student
const StudentDashboard = lazy(() => import("./pages/student/Dashboard"));

// Layout
const DashboardLayout = lazy(() => import("./components/layout/DashboardLayout"));

function DefaultSpinner() {
  return (
    <div className="flex items-center justify-center min-h-[100dvh]">
      <BrandSpinner size={32} />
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

// "/" sends a signed-in account to the route its resolved context names.
function HomeRoute() {
  const { isAuthenticated } = useAuth();
  const { status, context } = useAuthorization();

  if (!isAuthenticated) return <Landing />;
  if (status === "loading" || status === "refreshing") return <StartupScreen />;
  if (status === "error") return <AuthorizationErrorScreen />;
  if (context?.home_route) return <Navigate to={context.home_route} replace />;

  // Signed in with no school relationship yet: resume school onboarding.
  if (context && !context.account_type) return <Navigate to="/school-register" replace />;
  return <Landing />;
}

// A hybrid school admin who also teaches may open the teacher shell.
const allowTeachingStaff = (context) => !!context?.teacher_id;

// A promoted teacher (in the Teacher shell with sub-admin permissions) may open
// permitted /admin/* pages; DashboardLayout's resolveRouteAccess blocks ungranted ones.
const allowPermittedSubAdmin = (context) =>
  context?.shell === "teacher" &&
  Array.isArray(context?.permissions) &&
  context.permissions.length > 0;

// Staff (teachers/admins) who also have linked children may open the Parent Portal.
const allowParentAccess = (context) => Boolean(context?.has_linked_children);

function AppRoutes() {
  const { status } = useAuthorization();

  // Capture ?ref=SQP-XXXXX on ANY landing URL (including /).
  useEffect(() => {
    captureReferralCode();
  }, []);

  // Fail closed: no shell is rendered until the authorization context resolves.
  if (status === "loading") return <StartupScreen />;
  if (status === "error") return <AuthorizationErrorScreen />;

  return (
    <Suspense fallback={<DefaultSpinner />}>
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/login" element={<Navigate to={`/signin${window.location.search}`} replace />} />
        <Route path="/signin" element={<Login />} />
        <Route path="/register" element={<Navigate to={`/create-account${window.location.search}`} replace />} />
        <Route path="/create-account" element={<CreateAccount />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/parent-register" element={<ParentRegister />} />
        <Route path="/parent-connect" element={<ParentConnect />} />
        <Route path="/signup" element={<Navigate to={`/create-account${window.location.search}`} replace />} />
        <Route path="/payment/callback" element={<PaymentCallback />} />
        {/* MCP consent page — must stay outside every auth guard */}
        <Route path="/oauth/consent" element={<OAuthConsent />} />
        <Route path="/school-register" element={<SchoolOnboarding />} />
        <Route path="/teacher-register" element={<TeacherOnboarding />} />

        {/* Platform admin routes moved off the school shell */}
        <Route path="/admin/platform-subscriptions" element={<Navigate to="/platform/subscriptions" replace />} />
        <Route path="/admin/referrals" element={<Navigate to="/platform/referrals" replace />} />

        {/* Platform Admin Shell — Sqool Pilot staff only */}
        <Route element={<ShellGuard shell="platform"><DashboardLayout /></ShellGuard>}>
          <Route path="/platform" element={<PlatformOverview />} />
          <Route path="/platform/schools" element={<PlatformSchools />} />
          <Route path="/platform/schools/:id" element={<PlatformSchoolDetail />} />
          <Route path="/platform/audit" element={<PlatformAuditLog />} />
          <Route path="/platform/flagged-vacancies" element={<PlatformFlaggedVacancies />} />
          <Route path="/platform/subscriptions" element={<PlatformSubscriptions />} />
          <Route path="/platform/ai-credits" element={<PlatformAiCredits />} />
          <Route path="/platform/referrals" element={<Referrals />} />
          <Route path="/platform/support" element={<PlatformSupportInbox />} />
        </Route>

        {/* School Admin/Management Shell — owners, sub-admins, and promoted staff with Admin Duties */}
        <Route element={<ShellGuard shell="school" allow={allowPermittedSubAdmin}><DashboardLayout /></ShellGuard>}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/executive-brief" element={<ExecutiveBrief />} />
          <Route path="/admin/teachers" element={<Teachers />} />
          <Route path="/admin/hr" element={<SchoolHR />} />
          <Route path="/admin/hr/staff-records" element={<StaffRecordsCredentials />} />
          <Route path="/admin/hr/staff-records/:staffId" element={<StaffRecordsCredentials />} />
          <Route path="/admin/hr/timetable" element={<TimetableManagement />} />
          <Route path="/admin/students" element={<Students />} />
          <Route path="/admin/admissions" element={<AdminAdmissions />} />
          <Route path="/admin/id-cards" element={<AdminIdCards />} />
          <Route path="/admin/pickup" element={<PickupGate />} />
          <Route path="/admin/classes" element={<Classes />} />
          <Route path="/admin/attendance" element={<AdminAttendance />} />
          <Route path="/admin/grades" element={<AdminGrades />} />
          <Route path="/admin/cbt" element={<CbtManager />} />
          <Route path="/admin/notices" element={<AdminNotices />} />
          <Route path="/admin/alerts" element={<AdminAlerts />} />
          <Route path="/admin/settings" element={<AdminSettings />} />
          <Route path="/admin/report-card-settings" element={<ReportCardSettings />} />
          <Route path="/admin/invite-codes" element={<InviteCodes />} />
          <Route path="/admin/academic-years" element={<AcademicYears />} />
          <Route path="/admin/subjects" element={<Subjects />} />
          <Route path="/admin/departments" element={<Subjects />} />
          <Route path="/admin/calendar" element={<SchoolCalendar />} />
          <Route path="/admin/fee-structure" element={<FeeStructure />} />
          <Route path="/admin/fee-records" element={<FeeRecords />} />
          <Route path="/admin/teacher-attendance" element={<AdminTeacherAttendance />} />
          <Route path="/admin/teacher-attendance-config" element={<TeacherAttendanceConfig />} />
          <Route path="/admin/parent-links" element={<ParentLinks />} />
          <Route path="/admin/admin-management" element={<AdminManagement />} />
          <Route path="/admin/subscription" element={<AdminSubscription />} />
          <Route path="/admin/ai-usage" element={<AdminAiUsage />} />
          <Route path="/admin/refer" element={<ReferSchool />} />
          <Route path="/admin/recycle-bin" element={<RecycleBin />} />
          <Route path="/admin/archive" element={<SchoolArchive />} />
          <Route path="/admin/support" element={<SupportCenter />} />
          <Route path="/admin/students/enroll" element={<EnrollStudent />} />
          <Route path="/admin/students/:id" element={<StudentProfile />} />
          <Route path="/admin/teachers/:id" element={<TeacherProfile />} />
        </Route>

        {/* Teacher Shell */}
        <Route element={<ShellGuard shell="teacher" allow={allowTeachingStaff}><DashboardLayout /></ShellGuard>}>
          <Route path="/teacher" element={<TeacherDashboard />} />
          <Route path="/teacher/class" element={<MyClass />} />
          <Route path="/teacher/attendance" element={<TeacherAttendance />} />
          <Route path="/teacher/grades" element={<TeacherGrades />} />
          <Route path="/teacher/cbt" element={<CbtManager />} />
          <Route path="/teacher/my-attendance" element={<TeacherAttendancePage />} />
          <Route path="/teacher/onboarding" element={<TeacherMyOnboarding />} />
          <Route path="/teacher/timetable" element={<TeacherTimetable />} />
          <Route path="/teacher/ai-assistant" element={<TeacherAiAssistant />} />
          <Route path="/teacher/notices" element={<TeacherNotices />} />
          <Route path="/teacher/settings" element={<TeacherSettings />} />
          <Route path="/teacher/pickup" element={<PickupGate />} />
          <Route path="/teacher/support" element={<SupportCenter />} />
        </Route>

        {/* Parent Shell — parents, and staff who also have linked children */}
        <Route element={<ShellGuard shell="parent" allow={allowParentAccess}><DashboardLayout /></ShellGuard>}>
          <Route path="/parent" element={<ParentDashboard />} />
          <Route path="/parent/attendance" element={<ParentAttendance />} />
          <Route path="/parent/grades" element={<ParentGrades />} />
          <Route path="/parent/cbt" element={<ParentCbtPortal />} />
          <Route path="/parent/timetable" element={<ParentTimetable />} />
          <Route path="/parent/notices" element={<ParentNotices />} />
          <Route path="/parent/fees" element={<ParentFees />} />
          <Route path="/parent/pickup" element={<ParentSafePickup />} />
          <Route path="/parent/settings" element={<ParentSettings />} />
          <Route path="/parent/support" element={<SupportCenter />} />
        </Route>

        {/* Student Shell */}
        <Route element={<ShellGuard shell="student"><DashboardLayout /></ShellGuard>}>
          <Route path="/student" element={<StudentDashboard />} />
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

  return (
    <AuthorizationProvider>
      <AppRoutes />
      <AddToHomeScreenPrompt />
    </AuthorizationProvider>
  );
};

function EmbedSpinner() {
  return (
    <div className="flex items-center justify-center p-8 bg-white">
      <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
    </div>
  );
}

function AppShellRouter() {
  const { pathname } = useLocation();

  // Minimal embed route: no auth waterfall, no Sqool Pilot nav, no cookie banner
  if (pathname.startsWith("/embed/careers/")) {
    return (
      <Suspense fallback={<EmbedSpinner />}>
        <Routes>
          <Route path="/embed/careers/:schoolSlug" element={<EmbedCareers />} />
          <Route path="*" element={<PageNotFound />} />
        </Routes>
      </Suspense>
    );
  }

  // Public careers, job board, admissions & application status routes: fast first paint without waiting on auth
  if (
    pathname === "/jobs" ||
    pathname === "/careers" ||
    pathname.startsWith("/careers/") ||
    pathname.startsWith("/apply/") ||
    pathname.startsWith("/verify-id/") ||
    pathname.startsWith("/application-status/")
  ) {
    return (
      <>
        <Suspense fallback={<DefaultSpinner />}>
          <Routes>
            <Route path="/jobs" element={<JobBoard />} />
            <Route path="/careers" element={<PublicCareersIndex />} />
            <Route path="/careers/:schoolSlug" element={<SchoolCareers />} />
            <Route path="/careers/:schoolSlug/:vacancyId" element={<VacancyDetail />} />
            <Route path="/apply/:schoolSlug" element={<PublicAdmissionsForm />} />
            <Route path="/verify-id/:type/:id" element={<VerifyIdCard />} />
            <Route path="/application-status/:token" element={<ApplicationStatus />} />
            <Route path="*" element={<PageNotFound />} />
          </Routes>
        </Suspense>
        <NetworkStatusToast />
        <CookieConsentBanner />
      </>
    );
  }

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <AuthenticatedApp />
        <Toaster />
        <SonnerToaster />
        <NetworkStatusToast />
        <CookieConsentBanner />
      </QueryClientProvider>
    </AuthProvider>
  );
}

function App() {
  useEffect(() => {
    registerPushServiceWorker().catch(() => {});
  }, []);

  return (
    <ThemeProvider>
      <Router>
        <AppShellRouter />
      </Router>
    </ThemeProvider>
  );
}

export default App;