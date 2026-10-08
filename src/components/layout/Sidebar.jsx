import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Users, GraduationCap, BookCopy, ClipboardList, Timer,
  Trophy, Newspaper, CalendarRange, Library, CalendarClock, Wallet,
  Receipt, Link2, ShieldCheck, KeyRound, CreditCard, School,
  SlidersHorizontal, CalendarCheck, Sun, Moon, UserX, LogOut, Menu, X,
  UserPlus, Award, PanelLeft
} from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useNotifications } from "@/hooks/useNotifications";
import { useTheme } from "@/lib/ThemeContext";
import { useState, useEffect } from "react";
import DeleteAccountDialog from "@/components/shared/DeleteAccountDialog";
import { usePendingPhotoApprovals } from "@/hooks/usePendingPhotoApprovals";
import AdminNav from "./AdminNav";

const roleNavSections = {
  admin: [
  {
    section: "School",
    icon: School,
    items: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/admin" },
    { label: "Teachers", icon: Users, path: "/admin/teachers", perm: "can_manage_teachers" },
    { label: "Students", icon: GraduationCap, path: "/admin/students", perm: "can_manage_students" },
    { label: "Classes", icon: BookCopy, path: "/admin/classes", perm: "can_manage_students" }]

  },
  {
    section: "Academics",
    icon: Library,
    items: [
    { label: "Student Attendance", icon: ClipboardList, path: "/admin/attendance", perm: "can_manage_students" },
    { label: "Teacher Attendance", icon: Timer, path: "/admin/teacher-attendance", perm: "can_manage_teachers" },
    { label: "Grades", icon: Trophy, path: "/admin/grades", perm: "can_manage_reports" },
    { label: "Academic Years", icon: CalendarRange, path: "/admin/academic-years", perm: "can_manage_reports" },
    { label: "Subjects", icon: Library, path: "/admin/subjects", perm: "can_manage_teachers" },
    { label: "School Calendar", icon: CalendarClock, path: "/admin/calendar" }]

  },
  {
    section: "Finance",
    icon: Wallet,
    items: [
    { label: "Fee Structure", icon: Wallet, path: "/admin/fee-structure", perm: "can_manage_fees" },
    { label: "Fee Records", icon: Receipt, path: "/admin/fee-records", perm: "can_manage_fees" },
    { label: "Subscription", icon: CreditCard, path: "/admin/subscription", ownerOnly: true }]

  },
  {
    section: "Communication",
    icon: Newspaper,
    items: [
    { label: "Notices", icon: Newspaper, path: "/admin/notices" },
    { label: "Parent Links", icon: Link2, path: "/admin/parent-links", perm: "can_manage_parents" }]

  },
  {
    section: "System",
    icon: ShieldCheck,
    items: [
    { label: "Admin Management", icon: ShieldCheck, path: "/admin/admin-management", perm: "can_manage_admins" },
    { label: "Invite Codes", icon: KeyRound, path: "/admin/invite-codes", perm: "can_manage_teachers" },
    { label: "Refer a School", icon: UserPlus, path: "/admin/refer" },
    { label: "Settings", icon: SlidersHorizontal, path: "/admin/settings" },
    { label: "All Subscriptions", icon: School, path: "/admin/platform-subscriptions", platformOnly: true },
    { label: "Referrals", icon: Award, path: "/admin/referrals", platformOnly: true }]

  }],

  teacher: [
  {
    section: "School",
    items: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/teacher" },
    { label: "My Class", icon: BookCopy, path: "/teacher/class" }]

  },
  {
    section: "Academics",
    items: [
    { label: "Attendance", icon: ClipboardList, path: "/teacher/attendance" },
    { label: "My Attendance", icon: Timer, path: "/teacher/my-attendance" },
    { label: "Grades", icon: Trophy, path: "/teacher/grades" }]

  },
  {
    section: "Communication",
    items: [
    { label: "Notices", icon: Newspaper, path: "/teacher/notices" }]

  },
  {
    section: "Account",
    items: [
    { label: "Settings", icon: SlidersHorizontal, path: "/teacher/settings" }]

  }],

  parent: [
  {
    section: "School",
    items: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/parent" }]

  },
  {
    section: "Academics",
    items: [
    { label: "Attendance", icon: CalendarCheck, path: "/parent/attendance" },
    { label: "Grades", icon: Trophy, path: "/parent/grades" }]

  },
  {
    section: "Communication",
    items: [
    { label: "Notices", icon: Newspaper, path: "/parent/notices" }]

  },
  {
    section: "Finance",
    items: [
    { label: "Fee Statement", icon: Receipt, path: "/parent/fees" }]

  },
  {
    section: "Account",
    items: [
    { label: "Settings", icon: SlidersHorizontal, path: "/parent/settings" }]

  }]

};

// Map nav paths to notification types
const pathToNotifType = {
  "/parent/notices": "notice",
  "/teacher/notices": "notice",
  "/parent/grades": "grade",
  "/parent/fees": "fee"
};

export default function Sidebar({ role, isOpen, onToggle, userName, userEmail, displayName, schoolName, isPlatformOwner, hasTeacherRole, adminRecord, isSchoolOwner }) {
  const location = useLocation();
  const isAdmin = role === "admin";

  const navSections = (roleNavSections[role] || []).map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (item.platformOnly && !isPlatformOwner) return false;
      if (item.ownerOnly && !isSchoolOwner) return false;
      if (item.perm && !isSchoolOwner && !(adminRecord && adminRecord[item.perm])) return false;
      return true;
    })
  })).filter((s) => !isAdmin || s.items.length > 0);

  // For hybrid admins who also teach, add a "My Teaching" section
  if (role === "admin" && hasTeacherRole) {
    navSections.push({
      section: "My Teaching",
      icon: BookCopy,
      items: [
      { label: "My Class", icon: BookCopy, path: "/teacher/class" },
      { label: "My Attendance", icon: Timer, path: "/teacher/my-attendance" },
      { label: "My Grades", icon: Trophy, path: "/teacher/grades" }]

    });
  }

  const { countByType, markRead } = useNotifications();
  const { theme, toggleTheme } = useTheme();
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const { count: pendingPhotoCount } = usePendingPhotoApprovals(isAdmin);

  // Admin sidebar fold state (persisted, desktop only)
  const [folded, setFolded] = useState(() => {
    if (!isAdmin) return false;
    try {
      return localStorage.getItem("sqool_admin_sidebar_folded") === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isAdmin) return;
    try {
      localStorage.setItem("sqool_admin_sidebar_folded", String(folded));
    } catch { /* noop */ }
  }, [folded, isAdmin]);

  const handleLogout = () => {
    base44.auth.logout("/");
  };

  const sidebarBg = isAdmin ? "bg-[#EAF0FF] border-[#d7e1ff]" : "bg-card border-border";
  const sidebarWidth = isAdmin && folded ? "w-[64px]" : "w-[280px]";
  const foldedAdmin = isAdmin && folded;

  return (
    <>
      {/* Mobile overlay */}
      {isOpen &&
      <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden" onClick={onToggle} />
      }

      {/* Sidebar */}
      <aside className={cn(
        "fixed top-0 left-0 z-50 h-full flex flex-col transition-all duration-300 ease-in-out border-r",
        sidebarBg,
        sidebarWidth,
        "lg:translate-x-0 lg:static lg:z-auto",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        {/* Header */}
        <div className={cn("border-b", isAdmin ? "border-[#d1dcfa]" : "border-border")}>
          <div className={cn("flex items-center", foldedAdmin ? "justify-center px-2 py-3" : "gap-2.5 px-4 py-3")}>
            {foldedAdmin ? (
              <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg" alt="Sqool Pilot" className="h-8 w-8 shrink-0" />
            ) : (
              <>
                <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg" alt="Sqool Pilot" className="h-8 w-8 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-sm leading-tight truncate text-foreground">{schoolName || "School"}</h2>
                  <p className="text-[11px] text-muted-foreground leading-tight">Sqool Pilot</p>
                </div>
              </>
            )}
            {isAdmin && (
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "shrink-0 h-7 w-7 hidden lg:flex hover:bg-[#2D4EF0] hover:text-white",
                  foldedAdmin && "absolute top-3 right-2"
                )}
                onClick={() => setFolded((f) => !f)}
                aria-label={folded ? "Expand sidebar" : "Collapse sidebar"}
              >
                <PanelLeft className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="icon" className="lg:hidden shrink-0 h-7 w-7 hover:bg-muted" onClick={onToggle}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Nav */}
        {isAdmin ? (
          <AdminNav
            navSections={navSections}
            folded={folded}
            onUnfold={() => setFolded(false)}
            pendingPhotoCount={pendingPhotoCount}
            onNavigate={onToggle}
          />
        ) : (
        <nav className="flex-1 px-3 py-4 overflow-y-auto scrollbar-thin">
          {navSections.map((section) =>
          <div key={section.section} className="mb-4">
              <p className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60">{section.section}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                const isActive = location.pathname === item.path;
                const notifType = pathToNotifType[item.path];
                const unread = notifType ? countByType[notifType] || 0 : 0;
                const photoBadge = item.path === "/admin/teacher-attendance" ? pendingPhotoCount : 0;
                const totalBadge = unread + photoBadge;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => {
                      if (window.innerWidth < 1024) onToggle();
                      if (notifType && unread > 0) markRead(notifType);
                    }}
                    className={cn(
                      "relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-200 active:scale-95",
                      isActive ?
                      "bg-primary/10 text-primary" :
                      "text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}>
                    
                      {isActive &&
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[3px] bg-primary rounded-r-full" />
                    }
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="flex-1">{item.label}</span>
                      {totalBadge > 0 &&
                    <span className={cn(
                      "text-[10px] font-bold rounded h-4 min-w-4 flex items-center justify-center px-1 font-mono",
                      isActive ? "bg-primary/20 text-primary" : "bg-primary text-primary-foreground"
                    )}>
                          {totalBadge > 99 ? "99+" : totalBadge}
                        </span>
                    }
                    </Link>);

              })}
              </div>
            </div>
          )}
        </nav>
        )}

        {/* Footer */}
        <div className={cn("border-t px-3 py-3", isAdmin ? "border-[#d1dcfa]" : "border-border")}>
          {foldedAdmin ? (
            <div className="flex justify-center mb-2">
              <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                {(displayName || userName)?.charAt(0)?.toUpperCase() || "U"}
              </div>
            </div>
          ) : (
          <div className="flex items-center gap-2.5 px-2 py-2 mb-1">
            <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
              {(displayName || userName)?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium truncate">{displayName || userName || "User"}</p>
              <p className="text-[11px] text-muted-foreground truncate">{userEmail || role}</p>
            </div>
          </div>
          )}
          <div className={foldedAdmin ? "space-y-1" : "space-y-0"}>
            <button
              onClick={toggleTheme}
              title={foldedAdmin ? (theme === "dark" ? "Light Mode" : "Dark Mode") : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors duration-200 active:scale-95",
                foldedAdmin ? "justify-center h-9 w-9 mx-auto text-muted-foreground hover:text-foreground hover:bg-white/60" : "px-2 py-2 w-full text-muted-foreground hover:text-foreground hover:bg-muted"
              )}>
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {!foldedAdmin && (theme === "dark" ? "Light Mode" : "Dark Mode")}
            </button>
            <button
              onClick={() => setDeleteAccountOpen(true)}
              title={foldedAdmin ? "Delete My Account" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors duration-200 active:scale-95",
                foldedAdmin ? "justify-center h-9 w-9 mx-auto text-muted-foreground hover:text-destructive hover:bg-destructive/5" : "px-2 py-2 w-full text-muted-foreground hover:text-destructive hover:bg-destructive/5"
              )}>
              <UserX className="h-4 w-4" />
              {!foldedAdmin && "Delete My Account"}
            </button>
            <button
              onClick={handleLogout}
              title={foldedAdmin ? "Logout" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors duration-200 active:scale-95",
                foldedAdmin ? "justify-center h-9 w-9 mx-auto text-muted-foreground hover:text-destructive hover:bg-destructive/5" : "px-2 py-2 w-full text-muted-foreground hover:text-destructive hover:bg-destructive/5"
              )}>
              <LogOut className="h-4 w-4" />
              {!foldedAdmin && "Logout"}
            </button>
          </div>
        </div>
      </aside>

      <DeleteAccountDialog open={deleteAccountOpen} onOpenChange={setDeleteAccountOpen} />
    </>);

}