import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import Icon from "@/components/ui/icon";
import { base44 } from "@/api/base44Client";
import { useNotifications } from "@/hooks/useNotifications";
import { useTheme } from "@/lib/ThemeContext";
import DeleteAccountDialog from "@/components/shared/DeleteAccountDialog";
import { usePendingPhotoApprovals } from "@/hooks/usePendingPhotoApprovals";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { useParentSelection } from "@/lib/parentActiveChild";
import { hasPermission, isSchoolAdministrator, SCHOOL_ROLE_LABELS } from "@/lib/authorization/model";
import SchoolLogoMark from "@/components/shared/SchoolLogoMark";

const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const EXACT_PATHS = new Set(["/admin", "/admin/hr", "/teacher", "/parent", "/platform"]);

function getInitials(name, fallback = "SP") {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

// Admin Duties items shown inside the Teacher sidebar for promoted staff.
// Each item is shown ONLY when the owner granted the matching permission.
const ADMIN_DUTIES_ITEMS = [
  { label: "Executive Brief", icon: "summarize", path: "/admin/executive-brief", perm: "can_view_finance" },
  { label: "Students", icon: "school", path: "/admin/students", perm: "can_manage_students" },
  { label: "Admissions", icon: "how_to_reg", path: "/admin/admissions", perm: "can_manage_students" },
  { label: "ID Cards & QR", icon: "badge", path: "/admin/id-cards", perm: "can_manage_students" },
  { label: "Safe Pickup Gate", icon: "verified_user", path: "/admin/pickup", perm: "can_manage_students" },
  { label: "Classes", icon: "meeting_room", path: "/admin/classes", perm: "can_manage_students" },
  { label: "Student Attendance", icon: "fact_check", path: "/admin/attendance", perm: "can_manage_students" },
  { label: "Teachers", icon: "group", path: "/admin/teachers", perm: "can_manage_teachers" },
  { label: "Staff Attendance", icon: "schedule", path: "/admin/teacher-attendance", perm: "can_manage_teachers" },
  { label: "Timetable Management", icon: "calendar_view_week", path: "/admin/hr/timetable", perm: "can_manage_teachers" },
  { label: "Hiring & Onboarding", icon: "work", path: "/admin/hr", perm: "can_manage_teachers" },
  { label: "Staff Records", icon: "badge", path: "/admin/hr/staff-records", perm: "can_manage_teachers" },
  { label: "Departments & Subjects", icon: "menu_book", path: "/admin/subjects", perm: "can_manage_teachers" },
  { label: "AI Usage & Credits", icon: "auto_awesome", path: "/admin/ai-usage", perm: "can_manage_teachers" },
  { label: "Fee Structure", icon: "account_balance_wallet", path: "/admin/fee-structure", perm: "can_manage_fees" },
  { label: "Fee Records", icon: "receipt_long", path: "/admin/fee-records", perm: "can_manage_fees" },
  { label: "Grades & Results", icon: "grade", path: "/admin/grades", perm: "can_manage_reports" },
  { label: "CBT & Homework", icon: "quiz", path: "/admin/cbt", perm: "can_manage_reports" },
  { label: "Report Card Settings", icon: "description", path: "/admin/report-card-settings", perm: "can_manage_reports" },
  { label: "Academic Years", icon: "calendar_today", path: "/admin/academic-years", perm: "can_manage_reports" },
  { label: "Parent Links", icon: "link", path: "/admin/parent-links", perm: "can_manage_parents" },
  { label: "School Archive", icon: "inventory_2", path: "/admin/archive", perm: "can_delete_records" },
  { label: "Recycle Bin", icon: "delete_sweep", path: "/admin/recycle-bin", perm: "can_delete_records" },
];

const roleNavSections = {
  admin: [
    {
      section: "School",
      items: [
        { label: "Dashboard", icon: "dashboard", path: "/admin" },
        { label: "Executive Brief", icon: "summarize", path: "/admin/executive-brief", perm: "can_view_finance" },
        { label: "Students", icon: "school", path: "/admin/students", perm: "can_manage_students" },
        { label: "Admissions", icon: "how_to_reg", path: "/admin/admissions", perm: "can_manage_students" },
        { label: "ID Cards & QR", icon: "badge", path: "/admin/id-cards", perm: "can_manage_students" },
        { label: "Safe Pickup Gate", icon: "verified_user", path: "/admin/pickup", perm: "can_manage_students" },
        { label: "Teachers", icon: "group", path: "/admin/teachers", perm: "can_manage_teachers" },
        { label: "Classes", icon: "meeting_room", path: "/admin/classes", perm: "can_manage_students" },
      ],
    },
    {
      section: "Academics",
      items: [
        { label: "Student Attendance", icon: "fact_check", path: "/admin/attendance", perm: "can_manage_students" },
        { label: "Grades & Results", icon: "grade", path: "/admin/grades", perm: "can_manage_reports" },
        { label: "CBT & Homework", icon: "quiz", path: "/admin/cbt", perm: "can_manage_reports" },
        { label: "Report Card Settings", icon: "description", path: "/admin/report-card-settings", perm: "can_manage_reports" },
        { label: "Departments & Subjects", icon: "menu_book", path: "/admin/subjects", perm: "can_manage_teachers" },
        { label: "Academic Years", icon: "calendar_today", path: "/admin/academic-years", perm: "can_manage_reports" },
        {
          label: "School Calendar",
          icon: "event_note",
          path: "/admin/calendar",
          anyPerm: ["can_manage_students", "can_manage_reports", "can_manage_teachers"],
        },
      ],
    },
    {
      section: "School HR",
      items: [
        { label: "Hiring & Onboarding", icon: "work", path: "/admin/hr", perm: "can_manage_teachers" },
        { label: "Staff Records & Credentials", icon: "badge", path: "/admin/hr/staff-records", perm: "can_manage_teachers" },
        { label: "Staff Attendance", icon: "schedule", path: "/admin/teacher-attendance", perm: "can_manage_teachers" },
        { label: "Staff Attendance Setup", icon: "tune", path: "/admin/teacher-attendance-config", perm: "can_manage_teachers" },
        { label: "Timetable Management", icon: "calendar_view_week", path: "/admin/hr/timetable", perm: "can_manage_teachers" },
        { label: "Teacher Invite Codes", icon: "vpn_key", path: "/admin/invite-codes", perm: "can_manage_teachers" },
      ],
    },
    {
      section: "Fees & Finance",
      items: [
        { label: "Fee Structure", icon: "account_balance_wallet", path: "/admin/fee-structure", perm: "can_manage_fees" },
        { label: "Fee Records", icon: "receipt_long", path: "/admin/fee-records", perm: "can_manage_fees" },
      ],
    },
    {
      section: "Communication",
      items: [
        { label: "Alerts", icon: "notifications", path: "/admin/alerts" },
        { label: "Notices", icon: "campaign", path: "/admin/notices" },
        { label: "Parent Links", icon: "link", path: "/admin/parent-links", perm: "can_manage_parents" },
      ],
    },
    {
      section: "Billing & AI",
      items: [
        { label: "Subscription", icon: "credit_card", path: "/admin/subscription", ownerOnly: true },
        { label: "AI Usage & Credits", icon: "auto_awesome", path: "/admin/ai-usage", perm: "can_manage_teachers" },
        { label: "Refer a School", icon: "person_add", path: "/admin/refer", ownerOnly: true },
      ],
    },
    {
      section: "System",
      items: [
        { label: "Admin Management", icon: "admin_panel_settings", path: "/admin/admin-management", ownerOnly: true },
        { label: "School Archive", icon: "inventory_2", path: "/admin/archive", perm: "can_delete_records" },
        { label: "Recycle Bin", icon: "delete_sweep", path: "/admin/recycle-bin", perm: "can_delete_records" },
        { label: "Settings", icon: "settings", path: "/admin/settings", ownerOnly: true },
        { label: "Help & Support", icon: "support_agent", path: "/admin/support" },
      ],
    },
  ],

  platform: [
    {
      section: "Overview",
      items: [{ label: "Dashboard", icon: "dashboard", path: "/platform" }],
    },
    {
      section: "Management",
      items: [
        { label: "Schools", icon: "school", path: "/platform/schools" },
        { label: "All Subscriptions", icon: "credit_card", path: "/platform/subscriptions" },
        { label: "AI Credits & Pricing", icon: "auto_awesome", path: "/platform/ai-credits" },
        { label: "Referrals", icon: "person_add", path: "/platform/referrals" },
      ],
    },
    {
      section: "System",
      items: [
        { label: "Activity & Audit Logs", icon: "admin_panel_settings", path: "/platform/audit" },
        { label: "Flagged Vacancies", icon: "flag", path: "/platform/flagged-vacancies" },
        { label: "Support & Feedback", icon: "support_agent", path: "/platform/support" },
      ],
    },
  ],

  teacher: [
    {
      section: "School",
      items: [
        { label: "Dashboard", icon: "dashboard", path: "/teacher" },
        { label: "My Class", icon: "meeting_room", path: "/teacher/class" },
      ],
    },
    {
      section: "Academics",
      items: [
        { label: "Attendance", icon: "fact_check", path: "/teacher/attendance" },
        { label: "My Attendance", icon: "schedule", path: "/teacher/my-attendance" },
        { label: "My Timetable", icon: "calendar_view_week", path: "/teacher/timetable" },
        { label: "My Onboarding", icon: "checklist", path: "/teacher/onboarding" },
        { label: "Grades", icon: "grade", path: "/teacher/grades" },
        { label: "CBT & Homework", icon: "quiz", path: "/teacher/cbt" },
        { label: "AI Teaching Assistant", icon: "auto_awesome", path: "/teacher/ai-assistant" },
        { label: "Safe Pickup Gate", icon: "verified_user", path: "/teacher/pickup" },
      ],
    },
    {
      section: "Communication",
      items: [{ label: "Notices", icon: "campaign", path: "/teacher/notices" }],
    },
    {
      section: "Account",
      items: [
        { label: "Settings", icon: "tune", path: "/teacher/settings" },
        { label: "Help & Support", icon: "support_agent", path: "/teacher/support" },
      ],
    },
  ],

  parent: [
    {
      section: "School",
      items: [
        { label: "Dashboard", icon: "dashboard", path: "/parent" },
        { label: "Safe Pickup Pass", icon: "verified_user", path: "/parent/pickup" },
      ],
    },
    {
      section: "Academics",
      items: [
        { label: "Attendance", icon: "fact_check", path: "/parent/attendance" },
        { label: "Grades", icon: "grade", path: "/parent/grades" },
        { label: "CBT & Homework", icon: "quiz", path: "/parent/cbt" },
        { label: "Timetable", icon: "calendar_view_week", path: "/parent/timetable" },
      ],
    },
    {
      section: "Communication",
      items: [{ label: "Notices", icon: "campaign", path: "/parent/notices" }],
    },
    {
      section: "Finance",
      items: [{ label: "Fee Statement", icon: "receipt_long", path: "/parent/fees" }],
    },
    {
      section: "Account",
      items: [
        { label: "Settings", icon: "tune", path: "/parent/settings" },
        { label: "Help & Support", icon: "support_agent", path: "/parent/support" },
      ],
    },
  ],
};

// Map nav paths to notification types
const pathToNotifType = {
  "/parent/notices": "notice",
  "/teacher/notices": "notice",
  "/parent/grades": "grade",
  "/parent/fees": "fee",
};

export default function Sidebar({ role, isOpen, onToggle }) {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { context, refresh: refreshAuthz } = useAuthorization();
  const [switchingSchool, setSwitchingSchool] = useState(false);
  const parentSelection = useParentSelection();
  const [adminDutiesOpen, setAdminDutiesOpen] = useState(
    () => location.pathname === "/admin" || location.pathname.startsWith("/admin/")
  );
  const displayName = context?.display_name || "";
  const userEmail = context?.email || "";
  const effectiveSchoolId =
    role === "parent" && parentSelection.schoolId
      ? parentSelection.schoolId
      : context?.school_id;
  const schoolName =
    context?.account_type === "platform_admin"
      ? "Sqool Pilot"
      : role === "parent" && parentSelection.schoolName
        ? parentSelection.schoolName
        : context?.school_name || "School";

  const availableSchools = Array.isArray(context?.available_schools)
    ? context.available_schools
    : [];
  const showSchoolSwitcher =
    role !== "parent" && role !== "platform" && availableSchools.length > 1;
  const showParentViewLink =
    role !== "parent" && role !== "platform" && Boolean(context?.has_linked_children);
  const showBackToStaffPortal =
    role === "parent" &&
    context?.shell !== "parent" &&
    context?.shell !== "platform" &&
    Boolean(context?.home_route);

  const handleSwitchSchool = async (nextSchoolId) => {
    if (!nextSchoolId || nextSchoolId === context?.school_id || switchingSchool) return;
    setSwitchingSchool(true);
    try {
      const res = await base44.functions.invoke("resolveAuthorization", {
        action: "switch_school",
        school_id: nextSchoolId,
      });
      const nextContext = res?.data?.context || res?.context || null;
      await qc.invalidateQueries();
      await refreshAuthz().catch(() => {});
      if (window.innerWidth < 1024) onToggle();
      navigate(nextContext?.home_route || "/admin", { replace: true });
    } catch {
      // keep current school on failure
    } finally {
      setSwitchingSchool(false);
    }
  };

  const hasAdminDuties =
    role === "teacher" &&
    Array.isArray(context?.permissions) &&
    context.permissions.length > 0;

  const portalSubtitle =
    role === "admin"
      ? `${SCHOOL_ROLE_LABELS[context?.role] || "Admin"} Portal`
      : role === "teacher"
        ? hasAdminDuties
          ? `Teacher · ${SCHOOL_ROLE_LABELS[context?.role] || "Sub-Admin"}`
          : "Teacher Portal"
        : role === "parent"
          ? "Guardian Portal"
          : "Platform Portal";

  const navSections = (roleNavSections[role] || [])
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (item.platformOnly && context?.account_type !== "platform_admin") return false;
        if (item.ownerOnly && context?.role !== "owner") return false;
        if (item.schoolAdminOnly && !isSchoolAdministrator(context)) return false;
        if (item.perm && !hasPermission(context, item.perm)) return false;
        if (
          item.anyPerm &&
          context?.role !== "owner" &&
          !item.anyPerm.some((p) => hasPermission(context, p))
        ) {
          return false;
        }
        return true;
      }),
    }))
    .filter((section) => section.items.length > 0);

  // For promoted teachers (sub-admins who also teach), append an "Admin Duties"
  // section containing ONLY the tools their owner granted them.
  if (hasAdminDuties) {
    const permittedDuties = ADMIN_DUTIES_ITEMS.filter((item) =>
      hasPermission(context, item.perm)
    );
    if (permittedDuties.length > 0) {
      navSections.splice(1, 0, {
        section: "Admin Duties",
        collapsible: true,
        items: permittedDuties,
      });
    }
  }

  const { countByType, totalUnread, markRead } = useNotifications();
  const { count: pendingPhotoCount } = usePendingPhotoApprovals(role === "admin");

  const schoolInitials = getInitials(schoolName, "SP");
  const userInitials = getInitials(displayName || userEmail, "U");

  return (
    <>
      {/* Flat Dimmed Scrim (Mobile) */}
      {isOpen && (
        <div
          aria-label="Close navigation drawer"
          className="fixed inset-0 bg-[#191B23]/55 z-[65] lg:hidden"
          onClick={onToggle}
        />
      )}

      {/* Sharp Hairline Side Panel Drawer */}
      <aside
        aria-label="Navigation drawer"
        style={FONT_BODY}
        className={cn(
          "fixed inset-y-0 left-0 z-[70] w-[318px] max-w-[86vw] lg:w-[272px] bg-white dark:bg-[#11131B] border-r border-[#C3C6D7] dark:border-[#434654] rounded-none flex flex-col transition-transform duration-200 ease-out antialiased",
          "lg:translate-x-0 lg:static lg:z-auto",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Drawer Header */}
        <div
          className="px-4 pb-3 border-b border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3 bg-white dark:bg-[#11131B] shrink-0"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <SchoolLogoMark
              schoolId={context?.account_type === "platform_admin" ? null : effectiveSchoolId}
              schoolName={schoolName}
              sizeClass="w-9 h-9"
              fallbackClassName="bg-[#0A52D4] text-white"
              textClassName="text-[14px] leading-[18px] tracking-[0.1px] font-semibold"
              className="border border-[#C3C6D7]/60 dark:border-[#434654]"
            />
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#191B23] dark:text-[#E1E2ED] truncate">
                {schoolName}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                {portalSubtitle}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggle}
            aria-label="Close side panel"
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 border border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7] bg-white dark:bg-[#11131B] rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] hover:text-[#191B23] dark:hover:text-[#E1E2ED] transition-colors duration-100 shrink-0"
          >
            <Icon name="close" style={{ fontSize: "18px" }} />
          </button>
        </div>

        {/* Multi-School Switcher (proprietors & visiting teachers) */}
        {showSchoolSwitcher && (
          <div className="px-4 py-2.5 border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] shrink-0">
            <label
              htmlFor="sidebar-school-switcher"
              className="block text-[10px] leading-[12px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-1"
            >
              Active School
            </label>
            <select
              id="sidebar-school-switcher"
              disabled={switchingSchool}
              value={context?.school_id || ""}
              onChange={(e) => handleSwitchSchool(e.target.value)}
              className="w-full h-9 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#11131B] px-2.5 text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] rounded-none disabled:opacity-60"
            >
              {availableSchools.map((sch) => (
                <option key={sch.school_id} value={sch.school_id}>
                  {sch.school_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Staff <-> Parent View Switch for teachers/admins who are also parents */}
        {showParentViewLink && (
          <div className="px-4 py-2 border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] shrink-0">
            <Link
              to="/parent"
              onClick={() => {
                if (window.innerWidth < 1024) onToggle();
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#0A52D4]/40 bg-white dark:bg-[#11131B] text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#0A52D4] hover:text-white transition-colors rounded-none"
            >
              <span className="flex items-center gap-2 min-w-0 truncate">
                <Icon name="family_restroom" style={{ fontSize: "16px" }} className="shrink-0" />
                <span className="truncate">My Children (Parent View)</span>
              </span>
              <Icon name="arrow_forward" style={{ fontSize: "14px" }} className="shrink-0" />
            </Link>
          </div>
        )}
        {showBackToStaffPortal && (
          <div className="px-4 py-2 border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] shrink-0">
            <Link
              to={context.home_route}
              onClick={() => {
                if (window.innerWidth < 1024) onToggle();
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#0A52D4]/40 bg-white dark:bg-[#11131B] text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#0A52D4] hover:text-white transition-colors rounded-none"
            >
              <span className="flex items-center gap-2 min-w-0 truncate">
                <Icon name="arrow_back" style={{ fontSize: "14px" }} className="shrink-0" />
                <span className="truncate">Back to School Portal</span>
              </span>
            </Link>
          </div>
        )}

        {/* Navigation Groups */}
        <nav aria-label="Portal sections" className="flex-1 py-3 overflow-y-auto scrollbar-thin flex flex-col gap-4">
          {navSections.map((section, idx) => (
            <div
              key={section.section}
              className={cn(
                "flex flex-col",
                idx > 0 && "border-t border-[#C3C6D7] dark:border-[#434654] pt-3"
              )}
            >
              {section.collapsible ? (
                <button
                  type="button"
                  aria-expanded={adminDutiesOpen}
                  onClick={() => setAdminDutiesOpen((v) => !v)}
                  className={cn(
                    "w-full px-4 py-2 flex items-center justify-between gap-2 text-left rounded-none transition-colors duration-100 hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]",
                    adminDutiesOpen || location.pathname.startsWith("/admin/")
                      ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                      : "text-[#191B23] dark:text-[#E1E2ED]"
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon name="admin_panel_settings" style={{ fontSize: "18px" }} className="shrink-0" />
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase truncate">
                      {section.section}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] leading-none font-semibold bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] text-[#434654] dark:text-[#C3C6D7]">
                      {section.items.length}
                    </span>
                  </span>
                  <Icon
                    name={adminDutiesOpen ? "expand_less" : "expand_more"}
                    style={{ fontSize: "18px" }}
                    className="shrink-0"
                  />
                </button>
              ) : (
                <div className="px-4 pb-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    {section.section}
                  </span>
                </div>
              )}
              {(!section.collapsible || adminDutiesOpen) && (
              <ul className="flex flex-col">
                {section.items.map((item) => {
                  const isActive = EXACT_PATHS.has(item.path)
                    ? location.pathname === item.path
                    : location.pathname === item.path ||
                      location.pathname.startsWith(`${item.path}/`);
                  const notifType = pathToNotifType[item.path];
                  const unread =
                    item.path === "/admin/alerts"
                      ? totalUnread || 0
                      : notifType
                        ? countByType[notifType] || 0
                        : 0;
                  const photoBadge =
                    item.path === "/admin/teacher-attendance" ? pendingPhotoCount : 0;
                  const totalBadge = unread + photoBadge;

                  return (
                    <li key={item.path}>
                      <Link
                        to={item.path}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          if (window.innerWidth < 1024) onToggle();
                          if (notifType && unread > 0) markRead(notifType);
                        }}
                        className={cn(
                          "py-2 border-l-2 flex items-center gap-3 transition-colors duration-100 ease-out rounded-none",
                          section.collapsible ? "pl-6 pr-4" : "px-4",
                          isActive
                            ? "border-[#0A52D4] dark:border-[#B4C5FF] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF]"
                            : "border-transparent text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]"
                        )}
                      >
                        <Icon
                          name={item.icon}
                          style={{ fontSize: "18px" }}
                          className={cn(
                            "shrink-0",
                            isActive
                              ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                              : "text-[#434654] dark:text-[#C3C6D7]"
                          )}
                        />
                        <span
                          className={cn(
                            "flex-1 truncate",
                            isActive
                              ? "text-[14px] leading-[18px] tracking-[0.1px] font-semibold"
                              : "text-[14px] leading-[20px] font-normal"
                          )}
                        >
                          {item.label}
                        </span>
                        {totalBadge > 0 && (
                          <span
                            className={cn(
                              "text-[10px] font-bold rounded-none h-4 min-w-4 flex items-center justify-center px-1.5 font-mono tabular-nums",
                              isActive
                                ? "bg-[#0A52D4] text-white"
                                : "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]"
                            )}
                          >
                            {totalBadge > 99 ? "99+" : totalBadge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              )}
            </div>
          ))}
        </nav>

        {/* Bottom Account Identity Footer */}
        <footer
          className="mt-auto border-t border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-4 py-3 shrink-0"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center rounded-none shrink-0">
              <span className="text-[14px] leading-[18px] font-semibold">{userInitials}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                {displayName || "User"}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                {userEmail || role}
              </span>
            </div>
          </div>
        </footer>
      </aside>
    </>
  );
}