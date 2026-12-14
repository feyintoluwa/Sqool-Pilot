import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import Icon from "@/components/ui/icon";
import {
  LayoutDashboard, GraduationCap, BookCopy, ClipboardList, Trophy, Receipt, Bell, School, ShieldCheck,
} from "@/lib/icons";
import { useNotifications } from "@/hooks/useNotifications";
import { useState } from "react";
import NotificationPanel from "@/components/shared/NotificationPanel";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { hasPermission } from "@/lib/authorization/model";

const ROOT_PATHS = new Set(["/admin", "/teacher", "/parent", "/platform"]);

const TAB_CONFIG = {
  admin: [
    { label: "Home", materialIcon: "home", path: "/admin" },
    { label: "Staff", materialIcon: "group", path: "/admin/teachers", perm: "can_manage_teachers" },
    { label: "Students", materialIcon: "school", path: "/admin/students", perm: "can_manage_students" },
    { label: "Attendance", materialIcon: "fact_check", path: "/admin/attendance", perm: "can_manage_students" },
  ],
  teacher: [
    { label: "Dashboard", materialIcon: "dashboard", icon: LayoutDashboard, path: "/teacher" },
    { label: "My class", materialIcon: "school", icon: BookCopy, path: "/teacher/class" },
    { label: "Attendance", materialIcon: "fact_check", icon: ClipboardList, path: "/teacher/attendance" },
    { label: "Grades", materialIcon: "grading", icon: Trophy, path: "/teacher/grades" },
  ],
  parent: [
    { label: "Dashboard", materialIcon: "dashboard", icon: LayoutDashboard, path: "/parent" },
    { label: "Attendance", materialIcon: "fact_check", icon: ClipboardList, path: "/parent/attendance" },
    { label: "Grades", materialIcon: "grading", icon: Trophy, path: "/parent/grades" },
    { label: "Fees", materialIcon: "receipt_long", icon: Receipt, path: "/parent/fees" },
  ],
  platform: [
    { label: "Overview", icon: LayoutDashboard, path: "/platform" },
    { label: "Schools", icon: School, path: "/platform/schools" },
    { label: "Audit", icon: ShieldCheck, path: "/platform/audit" },
  ],
};

export default function BottomTabBar({ role }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { context } = useAuthorization();
  const allTabs = TAB_CONFIG[role] || [];
  const tabs = allTabs.filter((tab) => {
    if (tab.perm && !hasPermission(context, tab.perm)) return false;
    return true;
  });
  const { totalUnread } = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);

  if (role === "admin" || role === "teacher" || role === "parent") {
    return (
      <>
        <nav
          aria-label="Bottom navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#11131B] border-t border-[#C3C6D7] dark:border-[#434654]"
          style={{
            paddingBottom: "env(safe-area-inset-bottom, 0px)",
            paddingLeft: "env(safe-area-inset-left, 0px)",
            paddingRight: "env(safe-area-inset-right, 0px)",
            transform: "translate3d(0, 0, 0)",
            WebkitTransform: "translate3d(0, 0, 0)",
            backfaceVisibility: "hidden",
            fontFamily: '"Instrument Sans", var(--font-inter), sans-serif',
          }}
        >
          <ul className="flex items-stretch min-h-[56px]">
            {tabs.map((tab) => {
              const isActive = ROOT_PATHS.has(tab.path)
                ? location.pathname === tab.path
                : location.pathname === tab.path || location.pathname.startsWith(tab.path + "/");
              const isExactActive = location.pathname === tab.path;

              return (
                <li key={tab.path} className="flex-1">
                  <Link
                    to={tab.path}
                    aria-current={isActive ? "page" : undefined}
                    onClick={(e) => {
                      if (isExactActive) {
                        e.preventDefault();
                        navigate(tab.path, { replace: true });
                      }
                    }}
                    className={cn(
                      "flex flex-col items-center justify-center gap-0.5 py-2 px-1 border-t-2 transition-colors duration-100",
                      isActive
                        ? "border-[#0A52D4] text-[#0A52D4] dark:border-[#B4C5FF] dark:text-[#B4C5FF]"
                        : "border-transparent text-[#434654] hover:text-[#191B23] dark:text-[#C3C6D7] dark:hover:text-[#E1E2ED]"
                    )}
                  >
                    <Icon name={tab.materialIcon} className="h-5 w-5" />
                    <span
                      className={cn(
                        isActive
                          ? "text-[11px] leading-[14px] tracking-[0.6px] font-semibold"
                          : "text-[12px] leading-[16px] font-normal"
                      )}
                    >
                      {tab.label}
                    </span>
                  </Link>
                </li>
              );
            })}

            <li className="flex-1">
              {role === "parent" ? (
                <Link
                  to="/parent/notices"
                  aria-current={location.pathname === "/parent/notices" ? "page" : undefined}
                  className={cn(
                    "w-full flex flex-col items-center justify-center gap-0.5 py-2 px-1 border-t-2 transition-colors duration-100",
                    location.pathname === "/parent/notices"
                      ? "border-[#0A52D4] text-[#0A52D4] dark:border-[#B4C5FF] dark:text-[#B4C5FF]"
                      : "border-transparent text-[#434654] hover:text-[#191B23] dark:text-[#C3C6D7] dark:hover:text-[#E1E2ED]"
                  )}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon name="notifications" className="h-5 w-5" />
                    {totalUnread > 0 && (
                      <span
                        aria-label={`${totalUnread} unread alerts`}
                        className="absolute -top-0.5 -right-1 w-2 h-2 bg-[#D97706] rounded-none"
                      />
                    )}
                  </div>
                  <span
                    className={cn(
                      location.pathname === "/parent/notices"
                        ? "text-[11px] leading-[14px] tracking-[0.6px] font-semibold"
                        : "text-[12px] leading-[16px] font-normal"
                    )}
                  >
                    Alerts
                  </span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  className={cn(
                    "w-full flex flex-col items-center justify-center gap-0.5 py-2 px-1 border-t-2 transition-colors duration-100",
                    notifOpen
                      ? "border-[#0A52D4] text-[#0A52D4] dark:border-[#B4C5FF] dark:text-[#B4C5FF]"
                      : "border-transparent text-[#434654] hover:text-[#191B23] dark:text-[#C3C6D7] dark:hover:text-[#E1E2ED]"
                  )}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon name="notifications" className="h-5 w-5" />
                    {totalUnread > 0 && (
                      <span
                        aria-label={`${totalUnread} unread alerts`}
                        className="absolute -top-0.5 -right-1 w-2 h-2 bg-[#D97706] rounded-none"
                      />
                    )}
                  </div>
                  <span
                    className={cn(
                      notifOpen
                        ? "text-[11px] leading-[14px] tracking-[0.6px] font-semibold"
                        : "text-[12px] leading-[16px] font-normal"
                    )}
                  >
                    Alerts
                  </span>
                </button>
              )}
            </li>
          </ul>
        </nav>

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </>
    );
  }

  return (
    <>
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#11131B] border-t border-border flex items-stretch min-h-[56px]"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          paddingLeft: "env(safe-area-inset-left, 0px)",
          paddingRight: "env(safe-area-inset-right, 0px)",
          transform: "translate3d(0, 0, 0)",
          WebkitTransform: "translate3d(0, 0, 0)",
          backfaceVisibility: "hidden",
        }}
      >
        {tabs.map((tab) => {
          const isActive = ROOT_PATHS.has(tab.path)
            ? location.pathname === tab.path
            : location.pathname === tab.path || location.pathname.startsWith(tab.path + "/");
          const isExactActive = location.pathname === tab.path;

          return (
            <Link
              key={tab.path}
              to={tab.path}
              onClick={(e) => {
                if (isExactActive) {
                  e.preventDefault();
                  navigate(tab.path, { replace: true });
                }
              }}
              className={cn(
                "flex-1 flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-h-[56px] relative transition-colors duration-200 active:scale-90",
                isActive ? "text-primary" : "text-muted-foreground"
              )}
            >
              <div className="relative">
                <tab.icon className={cn("h-5 w-5", isActive && "drop-shadow-sm")} />
              </div>
              <span className={cn("text-[10px] font-medium leading-tight", isActive && "font-semibold")}>
                {tab.label}
              </span>
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-primary rounded-none" />
              )}
            </Link>
          );
        })}

        {/* Notifications bell tab */}
        <button
          onClick={() => setNotifOpen(true)}
          className={cn(
            "flex-1 flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-h-[56px] relative transition-colors duration-200 active:scale-90",
            notifOpen ? "text-primary" : "text-muted-foreground"
          )}
        >
          <div className="relative">
            <Bell className={cn("h-5 w-5", notifOpen && "drop-shadow-sm")} />
            {totalUnread > 0 && (
              <span className="absolute -top-1.5 -right-1.5 h-4 min-w-4 px-0.5 bg-primary text-primary-foreground text-[9px] font-bold rounded-none flex items-center justify-center">
                {totalUnread > 9 ? "9+" : totalUnread}
              </span>
            )}
          </div>
          <span className={cn("text-[10px] font-medium leading-tight", notifOpen && "font-semibold")}>
            Alerts
          </span>
          {notifOpen && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-primary rounded-none" />
          )}
        </button>
      </nav>

      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
    </>
  );
}
