import { useState, Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";

import { Menu, X, Calendar } from "@/lib/icons";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import Sidebar from "./Sidebar";
import BottomTabBar from "./BottomTabBar";
import AccessDenied from "@/components/admin/AccessDenied";
import GlobalSearch from "@/components/shared/GlobalSearch";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { useTheme } from "@/lib/ThemeContext";
import SwipeToClockInBar from "@/components/teacher/SwipeToClockInBar";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { resolveRouteAccess, SCHOOL_ROLE_LABELS } from "@/lib/authorization/model";

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useRealtimeSync();
  const location = useLocation();
  const { context } = useAuthorization();
  const { theme } = useTheme();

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
  const displayName = context?.display_name || "";
  const userName = context?.display_name || "";
  const userEmail = context?.email || "";
  const schoolName =
    context?.account_type === "platform_admin" ? "Sqool Pilot" : context?.school_name || "School";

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

  // Synchronize the iOS status bar & safe-area backing surface with the active
  // mobile header so there is zero visible seam on any authenticated route.
  const statusBarColor = isAdminDashboard
    ? "#0A52D4"
    : theme === "dark"
      ? "#0c1322"
      : "#ffffff";
  useStatusBarTint(statusBarColor);

  const _now = new Date();
  const _hour = _now.getHours();
  const greeting = _hour < 5 ? "Good evening" : _hour < 12 ? "Good morning" : _hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (displayName || userName || "").trim().split(/\s+/)[0] || "there";
  const todayStr = format(_now, "MMM d, yyyy");
  const roleLabel = role === "admin" ?
  SCHOOL_ROLE_LABELS[context?.role] || "Admin" :
  role === "teacher" ? "Teacher" : role === "platform" ? "Platform" : "Parent";
  // Small colored dot identifies the current portal
  const roleDotClass =
  role === "admin" ? "bg-blue-500" :
  role === "teacher" ? "bg-emerald-500" :
  role === "platform" ? "bg-purple-500" :
  "bg-amber-500";

  return (
    <div className="h-[100dvh] flex bg-background overflow-hidden">
      {/* Opaque backing for the iOS status bar / Dynamic Island. It is painted with
          the same colour as the header directly beneath it, so the app reads as one
          continuous surface instead of a page sitting inside a separate container. */}
      <div className="status-bar-surface" aria-hidden="true" />

      <Sidebar role={role} isOpen={sidebarOpen} onToggle={() => setSidebarOpen(false)} />
      
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full">
        {/* Mobile header (suppressed on Stitch Royal Blue pages which render their own full-bleed header) */}
        {!isAdminDashboard && (
        <header
          className="lg:hidden sticky top-0 z-30 bg-card border-b border-border"
          style={{
            paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.625rem)",
            paddingBottom: "0.75rem",
            paddingLeft: "env(safe-area-inset-left, 0px)",
            paddingRight: "env(safe-area-inset-right, 0px)",
          }}
        >
          <div className="flex items-center gap-2 px-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className={`transition-colors shrink-0 h-11 w-11 -ml-2 touch-manipulation active:scale-95 ${sidebarOpen ? "text-primary" : "hover:bg-muted"}`}
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}>
              
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <div className="flex-1 min-w-0 flex items-center gap-2">
              <AppHeaderLogo className="w-[42vw] max-w-56 h-auto shrink-0" />
              {!(role === "admin" && context?.role === "owner") && (
              <span
                className={`shrink-0 h-2 w-2 rounded-full ${roleDotClass}`}
                title={`${roleLabel} Portal`}
                aria-label={`${roleLabel} Portal`}
                role="img" />
              )}
            </div>
            <GlobalSearch />
            <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/9012c0d60_generated_image.png"

            alt="Profile"
            className="h-7 w-7 rounded-full shrink-0 object-cover" />
            
          </div>
          <div className="px-3 pt-2">
            <p className="text-2xl font-bold leading-tight text-foreground truncate">
              {greeting}, <span className="uppercase">{firstName}</span>
            </p>
            <div className="flex items-center gap-1.5 mt-1 text-sm text-muted-foreground">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>Today, {todayStr}</span>
            </div>
          </div>
        </header>
        )}
        {/* Desktop header */}
        <header className="hidden lg:flex items-center px-8 py-3 border-b border-border bg-card gap-4">
          <div className="shrink-0">
            <AppHeaderLogo className="w-64 h-auto" />
          </div>
          <div className="flex-1 max-w-md">
            <GlobalSearch />
          </div>
        </header>
        <main className={`flex-1 overflow-y-auto overflow-x-hidden overscroll-y-none pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-8 min-h-0 scrollbar-thin ${isAdminDashboard ? "p-0 lg:p-8 bg-[#F4F7FC] dark:bg-[#11131B]" : "p-4 sm:p-6 lg:p-8"}`}>
          {/* No exit animation: the next page mounts immediately on navigation instead of
              waiting for the previous one to fade out. */}
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0.7 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}>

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

      {/* Bottom tab bar — mobile only */}
      <BottomTabBar role={role} />

      {/* Teacher swipe-to-clock-in bar */}
      {role === "teacher" && <SwipeToClockInBar />}

    </div>);

}