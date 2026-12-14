import { useState, useEffect, useRef, Suspense } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

import PageSkeleton from "@/components/shared/PageSkeleton";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import Icon from "@/components/ui/icon";
import Sidebar from "./Sidebar";
import BottomTabBar from "./BottomTabBar";
import AccessDenied from "@/components/admin/AccessDenied";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useNotifications } from "@/hooks/useNotifications";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import SwipeToClockInBar from "@/components/teacher/SwipeToClockInBar";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { resolveRouteAccess, SCHOOL_ROLE_LABELS } from "@/lib/authorization/model";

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
  const [notifOpen, setNotifOpen] = useState(false);
  const mainRef = useRef(null);
  useRealtimeSync();
  const location = useLocation();
  const navigate = useNavigate();
  const { context } = useAuthorization();
  const { totalUnread } = useNotifications();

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
  const role =
    context?.shell === "school"
      ? "admin"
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
  const isAdminDashboard =
    (role === "admin" &&
      (location.pathname === "/admin" ||
        location.pathname === "/admin/students" ||
        location.pathname.startsWith("/admin/students/") ||
        location.pathname === "/admin/classes" ||
        location.pathname === "/admin/parent-links" ||
        location.pathname === "/admin/attendance" ||
        location.pathname === "/admin/teachers" ||
        location.pathname === "/admin/hr" ||
        location.pathname.startsWith("/admin/hr/") ||
        location.pathname === "/admin/teacher-attendance" ||
        location.pathname.startsWith("/admin/teachers/") ||
        location.pathname === "/admin/subjects" ||
        location.pathname === "/admin/departments" ||
        location.pathname === "/admin/report-card-settings")) ||
    (role === "teacher" && location.pathname === "/teacher") ||
    (role === "parent" &&
      (location.pathname === "/parent" ||
        location.pathname === "/parent/attendance" ||
        location.pathname === "/parent/grades" ||
        location.pathname === "/parent/fees" ||
        location.pathname === "/parent/notices"));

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

  const handleHeaderNotifications = () => {
    if (role === "parent") {
      navigate("/parent/notices");
    } else {
      setNotifOpen(true);
    }
  };

  return (
    <div className="fixed inset-0 flex bg-[#F4F7FC] dark:bg-[#11131B] overflow-hidden">
      {/* Opaque solid #0A52D4 backing for the iOS status bar / Dynamic Island */}
      <div className="status-bar-surface" aria-hidden="true" />

      <Sidebar role={role} isOpen={sidebarOpen} onToggle={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full">
        {/* Permanently fixed solid Royal Blue mobile top bar across ALL portals (zero blur/transparency) */}
        <header
          aria-label="Application header"
          className={`lg:hidden fixed top-0 left-0 right-0 z-40 bg-[#0A52D4] text-white ${
            isAdminDashboard ? "" : "border-b border-[#003CA4]"
          }`}
          style={{
            backgroundColor: "#0A52D4",
            paddingTop: "env(safe-area-inset-top, 0px)",
            paddingLeft: "env(safe-area-inset-left, 0px)",
            paddingRight: "env(safe-area-inset-right, 0px)",
            transform: "translate3d(0, 0, 0)",
            WebkitTransform: "translate3d(0, 0, 0)",
            backfaceVisibility: "hidden",
            fontFamily: '"Instrument Sans", var(--font-inter), sans-serif',
          }}
        >
          <div className="h-14 px-3.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <span className="text-[13px] leading-[16px] tracking-tight font-bold">
                  {schoolInitials}
                </span>
              </div>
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

            <div className="flex items-center gap-1.5 shrink-0">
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

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={handleHeaderNotifications}
                  aria-label={totalUnread > 0 ? `Notifications, ${totalUnread} unread` : "Notifications"}
                  className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] active:bg-[#003CA4] transition-colors duration-100 touch-manipulation shrink-0"
                >
                  <Icon name="notifications" style={{ fontSize: "20px" }} />
                </button>
                {totalUnread > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#D97706] rounded-none pointer-events-none"
                  />
                )}
              </div>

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
            <Suspense fallback={<PageSkeleton variant={isAdminDashboard ? "band" : "plain"} />}>
              {access.allowed ? (
                <Outlet context={{ toggleSidebar: () => setSidebarOpen((prev) => !prev), sidebarOpen }} />
              ) : (
                <AccessDenied reason={access.reason} />
              )}
            </Suspense>
          </motion.div>
        </main>
      </div>

      {/* Permanently fixed bottom tab bar — mobile only */}
      <BottomTabBar role={role} />

      {/* Mobile header notifications drawer */}
      {role !== "parent" && (
        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      )}

      {/* Teacher swipe-to-clock-in bar */}
      {role === "teacher" && <SwipeToClockInBar />}
    </div>
  );
}
