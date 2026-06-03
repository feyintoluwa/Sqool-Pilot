import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, GraduationCap, Megaphone, BookOpen, ClipboardCheck, Award, Receipt,
} from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";

const TAB_CONFIG = {
  admin: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/admin" },
    { label: "Students", icon: GraduationCap, path: "/admin/students" },
    { label: "Attendance", icon: ClipboardCheck, path: "/admin/attendance" },
    { label: "Grades", icon: Award, path: "/admin/grades" },
    { label: "Notices", icon: Megaphone, path: "/admin/notices" },
  ],
  teacher: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/teacher" },
    { label: "My Class", icon: BookOpen, path: "/teacher/class" },
    { label: "Attendance", icon: ClipboardCheck, path: "/teacher/attendance" },
    { label: "Grades", icon: Award, path: "/teacher/grades" },
    { label: "Notices", icon: Megaphone, path: "/teacher/notices" },
  ],
  parent: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/parent" },
    { label: "Attendance", icon: ClipboardCheck, path: "/parent/attendance" },
    { label: "Grades", icon: Award, path: "/parent/grades" },
    { label: "Fees", icon: Receipt, path: "/parent/fees" },
    { label: "Notices", icon: Megaphone, path: "/parent/notices" },
  ],
};

const pathToNotifType = {
  "/parent/notices": "notice",
  "/teacher/notices": "notice",
  "/parent/grades": "grade",
  "/parent/fees": "fee",
};

export default function BottomTabBar({ role }) {
  const location = useLocation();
  const navigate = useNavigate();
  const tabs = TAB_CONFIG[role] || [];
  const { countByType, markRead } = useNotifications();

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-border flex items-stretch"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {tabs.map((tab) => {
        const isActive = location.pathname === tab.path || location.pathname.startsWith(tab.path + "/");
        const isExactActive = location.pathname === tab.path;
        const notifType = pathToNotifType[tab.path];
        const unread = notifType ? (countByType[notifType] || 0) : 0;

        return (
          <Link
            key={tab.path}
            to={tab.path}
            onClick={(e) => {
              if (notifType && unread > 0) markRead(notifType);
              if (isExactActive) {
                e.preventDefault();
                navigate(tab.path, { replace: true });
              }
            }}
            className={cn(
              "flex-1 flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-h-[56px] relative transition-colors",
              isActive ? "text-primary" : "text-muted-foreground"
            )}
          >
            <div className="relative">
              <tab.icon className={cn("h-5 w-5", isActive && "drop-shadow-sm")} />
              {unread > 0 && (
                <span className="absolute -top-1.5 -right-1.5 h-4 min-w-4 px-0.5 bg-primary text-primary-foreground text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </div>
            <span className={cn("text-[10px] font-medium leading-tight", isActive && "font-semibold")}>
              {tab.label}
            </span>
            {isActive && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-primary rounded-b-full" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}