import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import { Menu, X, Calendar } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import Sidebar from "./Sidebar";
import BottomTabBar from "./BottomTabBar";
import PilotAIPanel from "@/components/pilot/PilotAIPanel";
import PilotAIButton from "@/components/pilot/PilotAIButton";
import { usePilotAI } from "@/components/pilot/usePilotAI";
import GlobalSearch from "@/components/shared/GlobalSearch";
import AcademicYearSetupGate from "@/components/onboarding/AcademicYearSetupGate";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import SwipeToClockInBar from "@/components/teacher/SwipeToClockInBar";

export default function DashboardLayout({ role, userName, userEmail, displayName, schoolName, isPlatformOwner, hasTeacherRole, adminRecord, isSchoolOwner, adminTitle }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useRealtimeSync();
  const { user, isOpen, hasChecked, openAssistant, closeAssistant, markStepComplete, completeOnboarding } = usePilotAI();
  const location = useLocation();

  const _now = new Date();
  const _hour = _now.getHours();
  const greeting = _hour < 5 ? "Good evening" : _hour < 12 ? "Good morning" : _hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (displayName || userName || "").trim().split(/\s+/)[0] || "there";
  const todayStr = format(_now, "MMM d, yyyy");
  const roleLabel = role === "admin" ?
  adminTitle ? adminTitle : "Admin" :
  role === "teacher" ? "Teacher" : "Parent";
  const rolePillClass =
  role === "admin" ?
  "bg-primary/10 text-primary" :
  role === "teacher" ?
  "bg-success/10 text-success" :
  "bg-warning/15 text-warning";

  return (
    <div className="h-[100dvh] flex bg-background overflow-hidden">
      <Sidebar
        role={role}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(false)}
        userName={userName}
        userEmail={userEmail}
        displayName={displayName}
        schoolName={schoolName}
        isPlatformOwner={isPlatformOwner}
        hasTeacherRole={hasTeacherRole}
        adminRecord={adminRecord}
        isSchoolOwner={isSchoolOwner} />
      
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 bg-card border-b border-border" style={{ paddingTop: "max(0.625rem, env(safe-area-inset-top))", paddingBottom: "0.75rem" }}>
          <div className="flex items-center gap-2 px-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className={`transition-colors shrink-0 h-11 w-11 -ml-2 touch-manipulation active:scale-95 ${sidebarOpen ? "text-primary" : "hover:bg-muted"}`}
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}>
              
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <div className="flex-1 min-w-0 overflow-hidden flex items-center gap-2">
              <img
                src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png"
                alt="Sqool Pilot"
                className="h-7 w-7 rounded-md object-cover shrink-0" />
              
              <p className="text-base leading-none text-primary truncate font-bold [font-family:'IBM_Plex_Sans',_sans-serif]">
                Sqool Pilot
              </p>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none ${rolePillClass}`}>
                {roleLabel} Portal
              </span>
            </div>
            <GlobalSearch />
            <img
              src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/7a1c556f8_icons8-user-female.svg"
              alt="Profile"
              className="h-7 w-7 rounded-full shrink-0 object-cover" />
            
          </div>
          <div className="px-3 pt-2">
            <p className="text-2xl font-bold leading-tight text-foreground truncate">
              {greeting}, {firstName}
            </p>
            <div className="flex items-center gap-1.5 mt-1 text-sm text-muted-foreground">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>Today, {todayStr}</span>
            </div>
          </div>
        </header>
        {/* Desktop header */}
        <header className="hidden lg:flex items-center px-8 py-3 border-b border-border bg-card gap-4">
          <div className="shrink-0 flex items-center gap-2.5">
            <img
              src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png"
              alt="Sqool Pilot"
              className="h-8 w-8 rounded-md object-cover shrink-0" />
            
            <p className="font-bold text-2xl leading-none text-primary">Sqool Pilot</p>
          </div>
          <div className="flex-1 max-w-md">
            <GlobalSearch />
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto overflow-x-hidden overscroll-y-none pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-8 min-h-0 scrollbar-thin">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15, ease: "easeOut" }}>
              
              {role === "admin" ? <AcademicYearSetupGate><Outlet /></AcademicYearSetupGate> : <Outlet />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Bottom tab bar — mobile only */}
      <BottomTabBar role={role} adminRecord={adminRecord} isSchoolOwner={isSchoolOwner} />

      {/* Teacher swipe-to-clock-in bar */}
      {role === "teacher" && <SwipeToClockInBar />}

      {/* Pilot AI — floating button + panel */}
      {hasChecked &&
      <>
          <PilotAIButton onClick={openAssistant} hasUnread={!user?.has_completed_onboarding} />
          <PilotAIPanel
          user={user}
          isOpen={isOpen}
          onClose={closeAssistant}
          onComplete={completeOnboarding}
          markStepComplete={markStepComplete}
          schoolName={schoolName} />
        
        </>
      }
    </div>);

}