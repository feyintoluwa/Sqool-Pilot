import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Users, GraduationCap, BookOpen, ClipboardCheck,
  Award, Settings, LogOut, Calendar, Megaphone, Menu, X, School, Key,
  CalendarDays, BookMarked, CalendarCheck, DollarSign, Receipt, UserCheck, Link2, ShieldCheck, CreditCard,
  Sun, Moon, UserX
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useNotifications } from "@/hooks/useNotifications";
import { useTheme } from "@/lib/ThemeContext";
import { useState } from "react";
import DeleteAccountDialog from "@/components/shared/DeleteAccountDialog";
import { usePendingPhotoApprovals } from "@/hooks/usePendingPhotoApprovals";

const roleNavItems = {
  admin: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/admin" },
    { label: "Teachers", icon: Users, path: "/admin/teachers" },
    { label: "Students", icon: GraduationCap, path: "/admin/students" },
    { label: "Classes", icon: BookOpen, path: "/admin/classes" },
    { label: "Attendance", icon: ClipboardCheck, path: "/admin/attendance" },
    { label: "Teacher Attendance", icon: UserCheck, path: "/admin/teacher-attendance" },
    { label: "Grades", icon: Award, path: "/admin/grades" },
    { label: "Notices", icon: Megaphone, path: "/admin/notices" },
    { label: "Academic Years", icon: CalendarDays, path: "/admin/academic-years" },
    { label: "Subjects", icon: BookMarked, path: "/admin/subjects" },
    { label: "School Calendar", icon: CalendarCheck, path: "/admin/calendar" },
    { label: "Fee Structure", icon: DollarSign, path: "/admin/fee-structure" },
    { label: "Fee Records", icon: Receipt, path: "/admin/fee-records" },
    { label: "Parent Links", icon: Link2, path: "/admin/parent-links" },
    { label: "Admin Management", icon: ShieldCheck, path: "/admin/admin-management" },
    { label: "Invite Codes", icon: Key, path: "/admin/invite-codes" },
    { label: "Subscription", icon: CreditCard, path: "/admin/subscription" },
    { label: "All Subscriptions", icon: School, path: "/admin/platform-subscriptions", platformOnly: true },
    { label: "Settings", icon: Settings, path: "/admin/settings" },
  ],
  teacher: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/teacher" },
    { label: "My Class", icon: BookOpen, path: "/teacher/class" },
    { label: "Attendance", icon: ClipboardCheck, path: "/teacher/attendance" },
    { label: "My Attendance", icon: UserCheck, path: "/teacher/my-attendance" },
    { label: "Grades", icon: Award, path: "/teacher/grades" },
    { label: "Notices", icon: Megaphone, path: "/teacher/notices" },
  ],
  parent: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/parent" },
    { label: "Attendance", icon: Calendar, path: "/parent/attendance" },
    { label: "Grades", icon: Award, path: "/parent/grades" },
    { label: "Notices", icon: Megaphone, path: "/parent/notices" },
    { label: "Fee Statement", icon: Receipt, path: "/parent/fees" },
  ],
};

// Map nav paths to notification types
const pathToNotifType = {
  "/parent/notices": "notice",
  "/teacher/notices": "notice",
  "/parent/grades": "grade",
  "/parent/fees": "fee",
};

export default function Sidebar({ role, isOpen, onToggle, userName, userEmail, displayName, schoolName, isPlatformOwner }) {
  const location = useLocation();
  const navItems = (roleNavItems[role] || []).filter(
    (item) => !item.platformOnly || isPlatformOwner
  );
  const { countByType, markRead } = useNotifications();
  const { theme, toggleTheme } = useTheme();
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const { count: pendingPhotoCount } = usePendingPhotoApprovals(role === "admin");

  const handleLogout = () => {
    base44.auth.logout("/");
  };

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden" onClick={onToggle} />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "fixed top-0 left-0 z-50 h-full w-[280px] bg-card border-r border-border flex flex-col transition-transform duration-300 ease-in-out",
        "lg:translate-x-0 lg:static lg:z-auto",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        {/* Header */}
        <div className="p-3 border-b border-border bg-card">
          <div className="flex items-center gap-3 bg-card rounded-2xl px-3 py-2.5">
            <div className="h-10 w-10 rounded-xl overflow-hidden flex items-center justify-center shrink-0 bg-primary/10">
              <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png" alt="Sqool Pilot Logo" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-extrabold text-base leading-tight truncate tracking-tight text-foreground">{schoolName || "School"}</h2>
              <p className="text-xs text-primary font-semibold leading-tight">Sqool Pilot</p>
            </div>
            <Button variant="ghost" size="icon" className="lg:hidden shrink-0 hover:bg-muted" onClick={onToggle}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto scrollbar-thin">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            const notifType = pathToNotifType[item.path];
            const unread = notifType ? (countByType[notifType] || 0) : 0;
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
                  "flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
              >
                <item.icon className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1">{item.label}</span>
                {totalBadge > 0 && (
                  <span className={cn(
                    "text-[10px] font-bold rounded-full h-5 min-w-5 flex items-center justify-center px-1",
                    isActive ? "bg-white/30 text-white" : "bg-primary text-primary-foreground"
                  )}>
                    {totalBadge > 99 ? "99+" : totalBadge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-border">
          <div className="flex items-center gap-3 px-4 py-2.5 mb-2 rounded-xl bg-muted/50">
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-sm font-bold text-primary-foreground shrink-0">
              {(displayName || userName)?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">{displayName || userName || "User"}</p>
              <p className="text-xs text-muted-foreground truncate">{userEmail || role}</p>
            </div>
          </div>
          <button
            onClick={toggleTheme}
            className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors w-full mb-1"
          >
            {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
          <button
            onClick={() => setDeleteAccountOpen(true)}
            className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors w-full"
          >
            <UserX className="h-[18px] w-[18px]" />
            Delete My Account
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors w-full"
          >
            <LogOut className="h-[18px] w-[18px]" />
            Logout
          </button>
        </div>
      </aside>

      <DeleteAccountDialog open={deleteAccountOpen} onOpenChange={setDeleteAccountOpen} />
    </>
  );
}