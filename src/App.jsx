import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "sonner";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClientInstance } from "@/lib/query-client";
import { BrowserRouter as Router, Route, Routes, Navigate } from "react-router-dom";
import PageNotFound from "./lib/PageNotFound";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import UserNotRegisteredError from "@/components/UserNotRegisteredError";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { base44 } from "@/api/base44Client";
import NetworkStatusToast from "@/components/shared/NetworkStatusToast";
import { ThemeProvider } from "@/lib/ThemeContext";

// Pages
import Landing from "./pages/Landing";
import RoleSetup from "./pages/RoleSetup";
import SchoolOnboarding from "./pages/SchoolOnboarding";
import TeacherOnboarding from "./pages/TeacherOnboarding";

// Admin
import AdminDashboard from "./pages/admin/Dashboard";
import Teachers from "./pages/admin/Teachers";
import Students from "./pages/admin/Students";
import Classes from "./pages/admin/Classes";
import AdminAttendance from "./pages/admin/Attendance";
import AdminGrades from "./pages/admin/Grades";
import AdminNotices from "./pages/admin/Notices";
import AdminSettings from "./pages/admin/Settings";
import InviteCodes from "./pages/admin/InviteCodes";
import AcademicYears from "./pages/admin/AcademicYears";
import Subjects from "./pages/admin/Subjects";
import SchoolCalendar from "./pages/admin/SchoolCalendar";
import FeeStructure from "./pages/admin/FeeStructure";
import FeeRecords from "./pages/admin/FeeRecords";
import AdminTeacherAttendance from "./pages/admin/TeacherAttendance";
import TeacherAttendanceConfig from "./pages/admin/TeacherAttendanceConfig";
import ParentLinks from "./pages/admin/ParentLinks";
import AdminManagement from "./pages/admin/AdminManagement";
import AdminSubscription from "./pages/admin/Subscription";
import PlatformSubscriptions from "./pages/admin/PlatformSubscriptions";

// Auth
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import ParentRegister from "./pages/ParentRegister";
import ParentConnect from "./pages/ParentConnect";
import PaymentCallback from "./pages/PaymentCallback";

// Teacher
import TeacherAttendancePage from "./pages/teacher/TeacherAttendance";
import TeacherDashboard from "./pages/teacher/Dashboard";
import MyClass from "./pages/teacher/MyClass";
import TeacherAttendance from "./pages/teacher/Attendance";
import TeacherGrades from "./pages/teacher/Grades";
import TeacherNotices from "./pages/teacher/Notices";

// Parent
import ParentDashboard from "./pages/parent/Dashboard";
import ParentAttendance from "./pages/parent/Attendance";
import ParentGrades from "./pages/parent/Grades";
import ParentNotices from "./pages/parent/Notices";
import ParentFees from "./pages/parent/Fees";

// Layout
import DashboardLayout from "./components/layout/DashboardLayout";

function RoleRouter() {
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
  const [loading, setLoading] = useState(true);
  const adminRecordIdRef = useRef(null);
  const userIdRef = useRef(null);

  useEffect(() => {
    const load = async () => {
      const isAuth = await base44.auth.isAuthenticated();
      if (!isAuth) {
        setLoading(false);
        return;
      }
      const user = await base44.auth.me();
      const appRole = user?.app_role || null;
      setRole(appRole);
      const composedName = (user?.first_name || user?.last_name) ? `${user.first_name || ""} ${user.last_name || ""}`.trim() : (user?.full_name || "");
      setUserName(composedName);
      setUserEmail(user?.email || "");
      setIsPlatformOwner(user?.role === "admin"); // Base44 platform-level admin

      // Fetch role-specific display name and school name
      if (appRole === "admin" && user?.school_id) {
        const schools = await base44.entities.School.filter({ id: user.school_id });
        const school = schools[0];
        setSchoolName(school?.name || "");
        setDisplayName(composedName);
        const myTeachers = await base44.entities.Teacher.filter({ user_id: user.id });
        setHasTeacherRole(myTeachers.length > 0);
        // Fetch SchoolAdmin record for permissions + title
        const adminRecords = await base44.entities.SchoolAdmin.filter({ school_id: user.school_id, user_id: user.id });
        const myAdminRecord = adminRecords[0] || null;
        setAdminRecord(myAdminRecord);
        setAdminTitle(myAdminRecord?.title || "");
        adminRecordIdRef.current = myAdminRecord?.id || null;
        setIsSchoolOwner(school?.admin_user_id === user.id || myAdminRecord?.is_owner === true);
      } else if (appRole === "teacher" && user?.teacher_id) {
        const teachers = await base44.entities.Teacher.filter({ id: user.teacher_id });
        const teacher = teachers[0];
        setDisplayName(teacher?.full_name || user?.full_name || "");
        if (user?.school_id) {
          const schools = await base44.entities.School.filter({ id: user.school_id });
          setSchoolName(schools[0]?.name || "");
        }
      } else if (appRole === "parent" && user?.email) {
        const links = await base44.entities.ParentStudentLink.filter({ parent_email: user.email });
        setHasLinkedChildren(links.length > 0);
        if (links[0]?.school_id) {
          const schools = await base44.entities.School.filter({ id: links[0].school_id });
          setSchoolName(schools[0]?.name || "");
        }
        setDisplayName(composedName);
      }

      userIdRef.current = user?.id || null;
      setLoading(false);

      // Realtime sync: react immediately to promotion / suspension / demotion
      if (user?.id) {
        const unsubscribe = base44.entities.SchoolAdmin.subscribe((event) => {
          const evtUserId = event.data?.user_id;
          const evtRecordId = event.data?.id;
          const myId = userIdRef.current;
          const myAdminId = adminRecordIdRef.current;
          // Reload if the event affects the current user's admin record
          if (evtUserId === myId || (event.type === "delete" && evtRecordId === myAdminId)) {
            window.location.reload();
          }
        });
        return unsubscribe;
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <motion.img
          src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png"
          alt="Loading"
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          className="w-20 h-20"
        />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={role ? <Navigate to={role === "parent" && !hasLinkedChildren ? "/parent-connect" : `/${role}`} /> : <Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/parent-register" element={<ParentRegister />} />
      <Route path="/parent-connect" element={<ParentConnect />} />
      <Route path="/payment/callback" element={<PaymentCallback />} />
      <Route path="/setup" element={<RoleSetup />} />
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
      </Route>

      {/* Teacher routes */}
      <Route element={<DashboardLayout role="teacher" userName={userName} userEmail={userEmail} displayName={displayName} schoolName={schoolName} adminTitle={adminTitle} />}>
        <Route path="/teacher" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherDashboard /> : <Navigate to="/" />} />
        <Route path="/teacher/class" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <MyClass /> : <Navigate to="/" />} />
        <Route path="/teacher/attendance" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherAttendance /> : <Navigate to="/" />} />
        <Route path="/teacher/grades" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherGrades /> : <Navigate to="/" />} />
        <Route path="/teacher/my-attendance" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherAttendancePage /> : <Navigate to="/" />} />
        <Route path="/teacher/notices" element={(role === "teacher" || (role === "admin" && hasTeacherRole)) ? <TeacherNotices /> : <Navigate to="/" />} />
      </Route>

      {/* Parent routes */}
      <Route element={<DashboardLayout role="parent" userName={userName} userEmail={userEmail} displayName={displayName} schoolName={schoolName} adminTitle={adminTitle} />}>
        <Route path="/parent" element={role === "parent" ? (hasLinkedChildren ? <ParentDashboard /> : <Navigate to="/parent-connect" />) : <Navigate to="/" />} />
        <Route path="/parent/attendance" element={role === "parent" ? <ParentAttendance /> : <Navigate to="/" />} />
        <Route path="/parent/grades" element={role === "parent" ? <ParentGrades /> : <Navigate to="/" />} />
        <Route path="/parent/notices" element={role === "parent" ? <ParentNotices /> : <Navigate to="/" />} />
        <Route path="/parent/fees" element={role === "parent" ? <ParentFees /> : <Navigate to="/" />} />
      </Route>

      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <motion.img
          src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png"
          alt="Loading"
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          className="w-20 h-20"
        />
      </div>
    );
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
          </QueryClientProvider>
        </AuthProvider>
      </Router>
    </ThemeProvider>
  );
}

export default App;