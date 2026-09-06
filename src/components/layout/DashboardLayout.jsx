import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import Sidebar from "./Sidebar";
import BottomTabBar from "./BottomTabBar";
import PilotAIPanel from "@/components/pilot/PilotAIPanel";
import PilotAIButton from "@/components/pilot/PilotAIButton";
import { usePilotAI } from "@/components/pilot/usePilotAI";
import GlobalSearch from "@/components/shared/GlobalSearch";
import AcademicYearSetupGate from "@/components/onboarding/AcademicYearSetupGate";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

export default function DashboardLayout({ role, userName, userEmail, displayName, schoolName, isPlatformOwner }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useRealtimeSync();
  const { user, isOpen, hasChecked, openAssistant, closeAssistant, markStepComplete, completeOnboarding } = usePilotAI();
  const location = useLocation();

  return (
    <div className="h-screen flex bg-background overflow-hidden">
      <Sidebar
        role={role}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(false)}
        userName={userName}
        userEmail={userEmail}
        displayName={displayName}
        schoolName={schoolName}
        isPlatformOwner={isPlatformOwner}
      />
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 px-3 pt-3 pb-1 bg-background" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
          <div className="bg-card rounded-2xl shadow-md border border-border px-3 py-2.5 flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className={`transition-all duration-200 active:scale-90 shrink-0 h-8 w-8 ${sidebarOpen ? "bg-primary/10 text-primary" : "hover:bg-muted"}`}
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </Button>
            {/* Left: school branding — shrinks horizontally with container */}
            <div className="flex-1 min-w-0 overflow-hidden">
              <p className="font-extrabold text-base leading-tight tracking-tight text-foreground whitespace-nowrap overflow-hidden" style={{ fontSize: "clamp(0.7rem, 3.5vw, 1rem)" }}>
                {schoolName || "School"}
              </p>
              <p className="text-[10px] text-primary font-semibold leading-tight">Sqool Pilot</p>
            </div>
            {/* Mobile search icon */}
            <GlobalSearch />
            {/* Right: compact user badge */}
            <div className="shrink-0 flex items-center gap-1.5 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1">
              <div className="h-6 w-6 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                {(displayName || userName || "U").charAt(0).toUpperCase()}
              </div>
              <div className="hidden xs:block">
                <p className="font-semibold text-xs leading-tight text-foreground max-w-[80px] truncate">{displayName || userName || "User"}</p>
                <p className="text-[10px] text-muted-foreground capitalize leading-tight">{role}</p>
              </div>
            </div>
          </div>
        </header>
        {/* Desktop search bar */}
        <div className="hidden lg:flex items-center px-8 pt-6 pb-0">
          <GlobalSearch />
        </div>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-8 min-h-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              {role === "admin" ? <AcademicYearSetupGate><Outlet /></AcademicYearSetupGate> : <Outlet />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Bottom tab bar — mobile only */}
      <BottomTabBar role={role} />

      {/* Pilot AI — floating button + panel */}
      {hasChecked && (
        <>
          <PilotAIButton onClick={openAssistant} hasUnread={!user?.has_completed_onboarding} />
          <PilotAIPanel
            user={user}
            isOpen={isOpen}
            onClose={closeAssistant}
            onComplete={completeOnboarding}
            markStepComplete={markStepComplete}
            schoolName={schoolName}
          />
        </>
      )}
    </div>
  );
}