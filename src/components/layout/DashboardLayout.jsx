import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import Sidebar from "./Sidebar";
import PilotAIPanel from "@/components/pilot/PilotAIPanel";
import PilotAIButton from "@/components/pilot/PilotAIButton";
import { usePilotAI } from "@/components/pilot/usePilotAI";

export default function DashboardLayout({ role, userName, userEmail, displayName, schoolName, isPlatformOwner }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, isOpen, hasChecked, openAssistant, closeAssistant, markStepComplete, completeOnboarding } = usePilotAI();

  return (
    <div className="min-h-screen flex bg-background">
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
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 bg-card/80 backdrop-blur-lg border-b border-border px-4 py-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className={`transition-all duration-200 active:scale-90 ${sidebarOpen ? "bg-primary/10 text-primary" : "hover:bg-muted"}`}
            aria-label={sidebarOpen ? "Close menu" : "Open menu"}
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
          {/* Left: school branding */}
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm leading-tight truncate">{schoolName || "School"}</p>
            <p className="text-[10px] text-muted-foreground leading-tight">Sqool Pilot</p>
          </div>
          {/* Right: user info */}
          <div className="text-right shrink-0">
            <p className="font-semibold text-xs leading-tight">{displayName || userName || "User"}</p>
            <p className="text-[10px] text-muted-foreground capitalize leading-tight">{role}</p>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <Outlet />
        </main>
      </div>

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