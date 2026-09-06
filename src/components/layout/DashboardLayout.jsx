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
        <header className="lg:hidden sticky top-0 z-30 bg-card border-b border-border" style={{ paddingTop: "max(0.625rem, env(safe-area-inset-top))", paddingBottom: "0.625rem" }}>
          <div className="flex items-center gap-2 px-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className={`transition-colors shrink-0 h-8 w-8 ${sidebarOpen ? "text-primary" : "hover:bg-muted"}`}
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </Button>
            <div className="flex-1 min-w-0 overflow-hidden flex items-center gap-2">
              <img
                src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png"
                alt="Sqool Pilot"
                className="h-7 w-7 rounded-md object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="font-bold text-2xl leading-none text-primary truncate">
                  Sqool Pilot
                </p>
                <p className="text-xs text-muted-foreground leading-tight truncate mt-0.5">
                  {schoolName || "School"}
                </p>
              </div>
            </div>
            <GlobalSearch />
            <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-xs shrink-0">
              {(displayName || userName || "U").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>
        {/* Desktop header */}
        <header className="hidden lg:flex items-center px-8 py-3 border-b border-border bg-card gap-4">
          <div className="shrink-0 flex items-center gap-2.5">
            <img
              src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png"
              alt="Sqool Pilot"
              className="h-8 w-8 rounded-md object-cover shrink-0"
            />
            <div>
              <p className="font-bold text-2xl leading-none text-primary">Sqool Pilot</p>
              <p className="text-xs text-muted-foreground leading-tight truncate mt-0.5">{schoolName || "School"}</p>
            </div>
          </div>
          <div className="flex-1 max-w-md">
            <GlobalSearch />
          </div>
        </header>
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