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
import { useParentSelection } from "@/lib/parentActiveChild";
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

const STANDARD_ADMIN_PATHS = new Set([
  "/admin/admin-management",
  "/admin/notices",
  "/admin/invite-codes",
]);

const FULLBLEED_TEACHER_PATHS = new Set([
  "/teacher",
  "/teacher/my-attendance",
  "/teacher/ai-assistant",
  "/teacher/cbt",
  "/teacher/pickup",
  "/teacher/support",
]);

const FULLBLEED_PARENT_PATHS = new Set([
  "/parent",
  "/parent/attendance",
  "/parent/grades",
  "/parent/cbt",
  "/parent/fees",
  "/parent/notices",
  "/parent/pickup",
  "/parent/support",
]);

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mainRef = useRef(null);
  const sidebarPushedRef = useRef(false);
  useRealtimeSync();
  const location = useLocation();
  const { context } = useAuthorization();
  const parentSelection = useParentSelection();

  // Android back button / gesture closes the mobile sidebar drawer instead of
  // navigating away from the current page.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (sidebarOpen && window.innerWidth < 1024 && !sidebarPushedRef.current) {
      window.history.pushState({ sqoolSidebar: true }, "");
      sidebarPushedRef.current = true;
    } else if (!sidebarOpen && sidebarPushedRef.current) {
      sidebarPushedRef.current = false;
      if (window.history.state?.sqoolSidebar) {
        window.history.back();
      }
    }
    const onPopState = () => {
      if (sidebarPushedRef.current) {
        sidebarPushedRef.current = false;
        setSidebarOpen(false);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [sidebarOpen]);

  // Lock outer html/body scroll while inside the authenticated app shell so iOS
  // Safari and standalone PWAs never rubber-band or shift the fixed header/bottom nav.
  useEffect(() => {
    document.documentElement.classList.add("app-shell-locked");
    return () => {
      document.documentElement.classList.remove("app-shell-locked");
    };
  }, []);

  // Reset scroll position to the top whenever the user switches pages.
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Shell, identity and permissions all come from the resolved context only.
  // Promoted teachers stay inside the Teacher shell with an "Admin Duties" menu.
  // Staff who also have linked children switch to the Parent nav while on /parent/*.
  const isStaffViewingParent =
    Boolean(context?.has_linked_children) &&
    context?.shell !== "parent" &&
    (location.pathname === "/parent" || location.pathname.startsWith("/parent/"));
  const role = isStaffViewingParent
    ? "parent"
    : context?.shell === "school"
      ? "admin"
      : context?.shell === "teacher"
        ? "teacher"
        : context?.shell === "parent"
          ? "parent"
          : context?.shell === "platform"
            ? "platform"
            : "parent";
  const effectiveSchoolId =
    role === "parent" && parentSelection.schoolId
      ? parentSelection.schoolId
      : context?.school_id;
  const schoolName =
    context?.account_type === "platform_admin"
      ? "Sqool Pilot"
      : role === "parent" && parentSelection.schoolName
        ? parentSelection.schoolName
        : context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);

  // Sub-admins only reach the areas granted to them — direct links included
  const access = resolveRouteAccess(context, location.pathname);

  // Real-time subscription enforcement (7-day trial, 3-day grace on paid plans)
  // For multi-school parents, check subscription against the active child's school.
  const isPlatform = role === "platform" || context?.account_type === "platform_admin";
  const { subscription, isLocked: subLocked } = useSubscription(isPlatform ? null : effectiveSchoolId);
  const isSchoolOwner = role === "admin" && context?.role === "owner";
  const isBillingOrSupportRoute =
    location.pathname === "/admin/subscription" ||
    location.pathname === "/admin/support" ||
    location.pathname === "/teacher/support" ||
    location.pathname === "/parent/support";
  const showLockedWall = !isPlatform && subLocked && !isBillingOrSupportRoute;
  const showSubBanner =
    role === "admin" && !isPlatform && !showLockedWall && location.pathname !== "/admin/subscription";
  const pathname = location.pathname;
  const isFullBleedPage =
    ((pathname === "/admin" || pathname.startsWith("/admin/")) &&
      !STANDARD_ADMIN_PATHS.has(pathname)) ||
    FULLBLEED_TEACHER_PATHS.has(pathname) ||
    FULLBLEED_PARENT_PATHS.has(pathname);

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
    <div className="app-shell-root flex bg-[#F4F7FC] dark:bg-[#11131B] lg:overflow-hidden">
      {/* Opaque solid #0A52D4 backing for the iOS status bar / Dynamic Island */}
      <div className="status-bar-surface" aria-hidden="true" />

      <Sidebar role={role} isOpen={sidebarOpen} onToggle={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 lg:h-full">
        {/* Permanently fixed solid Royal Blue mobile top bar across ALL portals (zero blur/transparency) */}
        <header
          aria-label="Application header"
          className={`lg:hidden fixed top-0 left-0 right-0 z-40 bg-[#0A52D4] text-white ${
            isFullBleedPage ? "" : "border-b border-[#003CA4]"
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
                schoolId={isPlatform ? null : effectiveSchoolId}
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
          data-standard-page={!isFullBleedPage ? "true" : undefined}
          className={`flex-1 lg:overflow-y-auto overflow-x-clip lg:overscroll-y-contain lg:pt-8 lg:pb-8 min-h-0 scrollbar-thin ${
            isFullBleedPage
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
            <Suspense fallback={<PageSkeleton variant={isFullBleedPage ? "band" : "plain"} />}>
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
