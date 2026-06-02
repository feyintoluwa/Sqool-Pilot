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
        <header className="lg:hidden sticky top-0 z-30 px-3 pt-3 pb-1 bg-background">
          <div className="bg-card rounded-2xl shadow-md border border-border px-4 py-3 flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className={`transition-all duration-200 active:scale-90 shrink-0 ${sidebarOpen ? "bg-primary/10 text-primary" : "hover:bg-muted"}`}
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}
            >
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            {/* Left: school branding */}
            <div className="flex-1 min-w-0">
              <p className={`font-extrabold leading-tight tracking-tight text-foreground ${
                schoolName?.length > 25 ? "text-sm" : schoolName?.length > 15 ? "text-base" : "text-lg"
              }`}>{schoolName || "School"}</p>
              <p className="text-xs text-primary font-semibold leading-tight">Sqool Pilot</p>
            </div>
            {/* Right: user info */}
            <div className="shrink-0 flex items-center gap-2.5 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
              <div className="h-8 w-8 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                {(displayName || userName || "U").charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-sm leading-tight text-foreground">{displayName || userName || "User"}</p>
                <p className="text-[11px] text-muted-foreground capitalize leading-tight font-medium">{role}</p>
              </div>
            </div>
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