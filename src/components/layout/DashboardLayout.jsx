import { useState, useEffect, useRef, Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";

import PageSkeleton from "@/components/shared/PageSkeleton";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import Icon from "@/components/ui/icon";
import Sidebar from "./Sidebar";
import BottomTabBar from "./BottomTabBar";
import AccessDenied from "@/components/admin/AccessDenied";
import GlobalSearch from "@/components/shared/GlobalSearch";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import SwipeToClockInBar from "@/components/teacher/SwipeToClockInBar";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { resolveRouteAccess, SCHOOL_ROLE_LABELS } from "@/lib/authorization/model";
import { useSubscription } from "@/hooks/useSubscription";
import SubscriptionBanner from "@/components/subscription/SubscriptionBanner";
import SubscriptionLockedScreen from "@/components/subscription/SubscriptionLockedScreen";
import SchoolLogoMark from "@/components/shared/SchoolLogoMark";

function getSchoolInitials(name) {
  const words = String(name || "SP")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mainRef = useRef(null);
  useRealtimeSync();
  const location = useLocation();
  const { context } = useAuthorization();

  // Lock outer html/body scroll while inside the authenticated app shell so iOS
  // Safari and standalone PWAs never rubber-band or shift the fixed header/bottom nav.
  useEffect(() => {
    document.documentElement.classList.add("app-shell-locked");
    return () => {
      document.documentElement.classList.remove("app-shell-locked");
    };
  }, []);

  // Reset independent scroll container to the top whenever the user switches pages.
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  // Shell, identity and permissions all come from the resolved context only.
  const isDualRole = context?.shell === "school" && Boolean(context?.teacher_id);
  const isOnTeacherPath =
    location.pathname === "/teacher" || location.pathname.startsWith("/teacher/");
  const role =
    context?.shell === "school"
      ? isDualRole && isOnTeacherPath
        ? "teacher"
        : "admin"
      : context?.shell === "teacher"
        ? "teacher"
        : context?.shell === "parent"
          ? "parent"
          : context?.shell === "platform"
            ? "platform"
            : "parent";
  const schoolName =
    context?.account_type === "platform_admin" ? "Sqool Pilot" : context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);

  // Sub-admins only reach the areas granted to them — direct links included
  const access = resolveRouteAccess(context, location.pathname);

  // Real-time subscription enforcement (7-day trial, 3-day grace on paid plans)
  const isPlatform = role === "platform" || context?.account_type === "platform_admin";
  const { subscription, isLocked: subLocked } = useSubscription(isPlatform ? null : context?.school_id);
  const isSchoolOwner = role === "admin" && context?.role === "owner";
  const isBillingOrSupportRoute =
    location.pathname === "/admin/subscription" ||
    location.pathname === "/admin/support" ||
    location.pathname === "/teacher/support" ||
    location.pathname === "/parent/support";
  const showLockedWall = !isPlatform && subLocked && !isBillingOrSupportRoute;
  const showSubBanner =
    role === "admin" && !isPlatform && !showLockedWall && location.pathname !== "/admin/subscription";
  const isAdminDashboard =
    (role === "admin" &&
      (location.pathname === "/admin" ||
        location.pathname === "/admin/executive-brief" ||
        location.pathname === "/admin/students" ||
        location.pathname.startsWith("/admin/students/") ||
        location.pathname === "/admin/admissions" ||
        location.pathname === "/admin/id-cards" ||
        location.pathname === "/admin/pickup" ||
        location.pathname === "/admin/classes" ||
        location.pathname === "/admin/parent-links" ||
        location.pathname === "/admin/alerts" ||
        location.pathname === "/admin/attendance" ||
        location.pathname === "/admin/grades" ||
        location.pathname === "/admin/cbt" ||
        location.pathname === "/admin/teachers" ||
        location.pathname === "/admin/hr" ||
        location.pathname.startsWith("/admin/hr/") ||
        location.pathname === "/admin/teacher-attendance" ||
        location.pathname === "/admin/teacher-attendance-config" ||
        location.pathname.startsWith("/admin/teachers/") ||
        location.pathname === "/admin/subjects" ||
        location.pathname === "/admin/departments" ||
        location.pathname === "/admin/report-card-settings" ||
        location.pathname === "/admin/settings" ||
        location.pathname === "/admin/academic-years" ||
        location.pathname === "/admin/calendar" ||
        location.pathname === "/admin/fee-structure" ||
        location.pathname === "/admin/fee-records" ||
        location.pathname === "/admin/ai-usage" ||
        location.pathname === "/admin/subscription" ||
        location.pathname === "/admin/refer" ||
        location.pathname === "/admin/recycle-bin" ||
        location.pathname === "/admin/archive" ||
        location.pathname === "/admin/support")) ||
    (role === "teacher" &&
      (location.pathname === "/teacher" ||
        location.pathname === "/teacher/ai-assistant" ||
        location.pathname === "/teacher/cbt" ||
        location.pathname === "/teacher/pickup" ||
        location.pathname === "/teacher/support")) ||
    (role === "parent" &&
      (location.pathname === "/parent" ||
        location.pathname === "/parent/attendance" ||
        location.pathname === "/parent/grades" ||
        location.pathname === "/parent/cbt" ||
        location.pathname === "/parent/fees" ||
        location.pathname === "/parent/notices" ||
        location.pathname === "/parent/pickup" ||
        location.pathname === "/parent/support"));

  // Always paint the iOS status bar & Dynamic Island solid Sqool Pilot Royal Blue (#0A52D4)
  // across every authenticated dashboard so it blends seamlessly with the fixed mobile header.
  useStatusBarTint("#0A52D4");

  const roleLabel =
    role === "admin"
      ? SCHOOL_ROLE_LABELS[context?.role] || "Administration"
      : role === "teacher"
        ? "Faculty"
        : role === "platform"
          ? "Platform"
          : "Guardian Portal";

  const portalSubtitle =
    role === "admin"
      ? "Administration"
      : role === "teacher"
        ? "Faculty"
        : role === "platform"
          ? "Platform Admin"
          : "Guardian Portal";

  // Small colored dot identifies the current portal (hidden for school owner)
  const roleDotClass =
    role === "admin"
      ? "bg-sky-300"
      : role === "teacher"
        ? "bg-emerald-300"
        : role === "platform"
          ? "bg-purple-300"
          : "bg-amber-300";

  return (
    <>
    <div className="app-shell-root flex bg-[#F4F7FC] dark:bg-[#11131B] overflow-hidden">
      {/* Opaque solid #0A52D4 backing for the iOS status bar / Dynamic Island */}
      <div className="status-bar-surface" aria-hidden="true" />

      <Sidebar role={role} isOpen={sidebarOpen} onToggle={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full">
        {/* Permanently fixed solid Royal Blue mobile top bar across ALL portals (zero blur/transparency) */}
        <header
          aria-label="Application header"
          className={`lg:hidden fixed top-0 left-0 right-0 z-40 bg-[#0A52D4] text-white ${
            isAdminDashboard || location.pathname === "/teacher/my-attendance"
              ? ""
              : "border-b border-[#003CA4]"
          }`}
          style={{
            backgroundColor: "#0A52D4",
            paddingTop: "var(--mobile-header-top-pad)",
            paddingLeft: "env(safe-area-inset-left, 0px)",
            paddingRight: "env(safe-area-inset-right, 0px)",
            fontFamily: '"Instrument Sans", var(--font-inter), sans-serif',
          }}
        >
          <div className="h-14 px-3.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <SchoolLogoMark
                schoolId={isPlatform ? null : context?.school_id}
                schoolName={schoolName}
                sizeClass="w-8 h-8"
                fallbackClassName="bg-white text-[#0A52D4]"
                textClassName="text-[13px] leading-[16px] tracking-tight font-bold"
              />
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                    {schoolName}
                  </span>
                  {!(role === "admin" && context?.role === "owner") && (
                    <span
                      className={`shrink-0 h-2 w-2 rounded-full ${roleDotClass}`}
                      title={`${roleLabel} Portal`}
                      aria-label={`${roleLabel} Portal`}
                      role="img"
                    />
                  )}
                </div>
                <span className="text-[13px] leading-[18px] font-normal text-white truncate">
                  {portalSubtitle}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <GlobalSearch
                disableShortcut
                renderTrigger={({ openSearch }) => (
                  <button
                    type="button"
                    onClick={openSearch}
                    aria-label="Search"
                    className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] active:bg-[#003CA4] transition-colors duration-100 touch-manipulation shrink-0"
                  >
                    <Icon name="search" style={{ fontSize: "20px" }} />
                  </button>
                )}
              />

              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-label={sidebarOpen ? "Close menu" : "Open menu"}
                className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] active:bg-[#003CA4] transition-colors duration-100 touch-manipulation shrink-0"
              >
                <Icon name={sidebarOpen ? "close" : "menu"} style={{ fontSize: "20px" }} />
              </button>
            </div>
          </div>
        </header>

        {/* Desktop header (unchanged) */}
        <header className="hidden lg:flex items-center px-8 py-3 border-b border-border bg-card gap-4 shrink-0">
          <div className="shrink-0">
            <AppHeaderLogo className="w-64 h-auto" />
          </div>
          <div className="flex-1 max-w-md">
            <GlobalSearch />
          </div>
        </header>

        {/* Independent page scroll container between fixed top header and fixed bottom nav */}
        <main
          ref={mainRef}
          data-mobile-fixed-shell="true"
          data-standard-page={!isAdminDashboard ? "true" : undefined}
          className={`flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain lg:pt-8 lg:pb-8 min-h-0 scrollbar-thin ${
            isAdminDashboard
              ? "px-0 lg:px-8 bg-[#F4F7FC] dark:bg-[#11131B]"
              : "px-4 sm:px-6 lg:px-8 bg-background"
          }`}
        >
          {/* No exit animation: the next page mounts immediately on navigation */}
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0.7 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
          >
            {showSubBanner && (
              <SubscriptionBanner subscription={subscription} isOwner={isSchoolOwner} />
            )}
            <Suspense fallback={<PageSkeleton variant={isAdminDashboard ? "band" : "plain"} />}>
              {showLockedWall ? (
                <SubscriptionLockedScreen
                  subscription={subscription}
                  role={role}
                  isOwner={isSchoolOwner}
                  schoolName={schoolName}
                />
              ) : access.allowed ? (
                <Outlet context={{ toggleSidebar: () => setSidebarOpen((prev) => !prev), sidebarOpen }} />
              ) : (
                <AccessDenied reason={access.reason} />
              )}
            </Suspense>
          </motion.div>
        </main>
      </div>
    </div>

    {/* Permanently fixed bottom tab bar — mounted outside overflow-hidden shell for iOS PWA */}
    <BottomTabBar role={role} />

    {/* Teacher swipe-to-clock-in bar */}
    {role === "teacher" && <SwipeToClockInBar />}
    </>
  );
}
