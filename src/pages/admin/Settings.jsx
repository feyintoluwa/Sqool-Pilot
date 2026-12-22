import { useState, useEffect } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAuth } from "@/lib/AuthContext";
import { useTheme } from "@/lib/ThemeContext";
import Icon from "@/components/ui/icon";
import OnboardingChecklistSettingsCard from "@/components/hr/OnboardingChecklistSettingsCard";
import { SCHOOL_TYPE_LABELS } from "@/components/settings/ProfileCard";
import DeleteSchoolDialog from "@/components/settings/DeleteSchoolDialog";
import DeleteAccountDialog from "@/components/shared/DeleteAccountDialog";
import PushNotificationCard from "@/components/shared/PushNotificationCard";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { upperName } from "@/lib/nameCase";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const FIELD_LABEL =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const FIELD_VALUE =
  "w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] rounded-none flex items-center truncate";

function getInitials(name, fallback = "AD") {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export default function AdminSettings() {
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();
  const { school, currentYear, loading } = useSchoolContext();
  const { user: authUser } = useAuth();
  const { theme, setTheme } = useTheme();

  const [me, setMe] = useState(null);
  const [activeTab, setActiveTab] = useState("my-profile");
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);

  useEffect(() => {
    base44.auth.me().then(setMe).catch(() => {});
  }, []);

  const isOwner = !!school?.created_by_id && school.created_by_id === (me?.id || authUser?.id);

  const fullName =
    `${me?.first_name || ""} ${me?.last_name || ""}`.trim() ||
    me?.full_name ||
    authUser?.full_name ||
    "Administrator";
  const displayName = upperName(fullName);
  const email = me?.email || authUser?.email || school?.admin_email || "";
  const phone = school?.admin_phone || me?.phone || "";
  const schoolName = school?.name || "Sqool Pilot";
  const schoolTypeLabel =
    SCHOOL_TYPE_LABELS[school?.school_type] || school?.school_type || "—";

  const tabs = [
    { key: "my-profile", label: "My Profile" },
    { key: "school-profile", label: "School Profile" },
    { key: "account-session", label: "Account & Session" },
    { key: "appearance", label: "Appearance" },
    { key: "report-card", label: "Report Card" },
    { key: "notifications", label: "Notifications & More" },
    ...(isOwner ? [{ key: "danger-zone", label: "Danger Zone", danger: true }] : []),
  ];

  const showPanel = (key) => activeTab === key;

  const handleThemeSelect = (mode) => {
    setTheme(mode);
    toast.success(`Appearance set to ${mode === "dark" ? "Dark" : "Light"} mode`);
  };

  const handleLogout = () => {
    base44.auth.logout("/");
  };

  if (loading) {
    return <PageSkeleton variant="band" />;
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
    >
      {/* Top Royal Blue Administrative Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95 truncate">
              {schoolName}
            </span>
            <span className="text-[14px] leading-[20px] text-white/90">Administration</span>
          </div>
          <button
            type="button"
            onClick={() => outletCtx.openSidebar?.()}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="menu" style={{ fontSize: "20px" }} />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90">
            Portal configuration &amp; preferences
          </span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white"
          >
            Settings
          </h1>
        </div>
      </header>

      {/* Multi-Menu Navigation Strip */}
      <nav
        aria-label="Settings menus"
        className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] sticky top-0 z-10"
      >
        <div className="flex items-stretch overflow-x-auto no-scrollbar lg:px-4">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-3 border-b-2 text-[14px] leading-[18px] whitespace-nowrap shrink-0 rounded-none transition-colors duration-100 ${
                  tab.danger
                    ? active
                      ? "border-[#BA1A1A] text-[#BA1A1A] dark:text-[#FFB4AB] bg-[#FFDAD6]/25 font-semibold"
                      : "border-transparent text-[#BA1A1A] dark:text-[#FFB4AB] hover:bg-[#FFDAD6]/15 font-semibold"
                    : active
                      ? "border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] bg-[#F3F3FE] dark:bg-[#282A32] font-semibold"
                      : "border-transparent text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white font-normal"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Settings Panels */}
      <div className="flex-1 w-full max-w-4xl lg:px-6 lg:pt-4 flex flex-col gap-3">
        {/* 1. MY PROFILE */}
        {showPanel("my-profile") && (
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon
                  name="person"
                  className="text-[#0A52D4] dark:text-[#B4C5FF]"
                  style={{ fontSize: "18px" }}
                />
                <span className={FIELD_LABEL}>MY PROFILE</span>
              </div>
              <span className="px-2 py-1 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none">
                {isOwner ? "School Owner" : "Admin"}
              </span>
            </div>

            <div className="flex items-center gap-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3">
              <div className="w-12 h-12 bg-[#0A52D4] text-white flex items-center justify-center shrink-0 rounded-none">
                <span style={FONT_HEADLINE} className="text-[16px] font-semibold">
                  {getInitials(displayName)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p
                  style={FONT_HEADLINE}
                  className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                >
                  {displayName}
                </p>
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                  {email || "—"}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="flex flex-col gap-1">
                <span className={FIELD_LABEL}>FULL NAME</span>
                <div className={FIELD_VALUE}>{displayName || "—"}</div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>EMAIL</span>
                  <div className={FIELD_VALUE}>{email || "—"}</div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>PHONE</span>
                  <div style={FONT_MONO} className={FIELD_VALUE}>
                    {phone || "Not provided"}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 2. SCHOOL PROFILE */}
        {showPanel("school-profile") && school && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon
                  name="domain"
                  className="text-[#0A52D4] dark:text-[#B4C5FF]"
                  style={{ fontSize: "18px" }}
                />
                <span className={FIELD_LABEL}>SCHOOL PROFILE</span>
              </div>
              {school.username && (
                <span
                  style={FONT_MONO}
                  className="text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7]"
                >
                  @{school.username}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="flex flex-col gap-1">
                <span className={FIELD_LABEL}>INSTITUTION NAME</span>
                <div className={FIELD_VALUE}>{school.name || "—"}</div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>SCHOOL TYPE</span>
                  <select
                    aria-label="School type"
                    value={school.school_type || "nursery_primary_secondary"}
                    onChange={async (e) => {
                      const nextType = e.target.value;
                      try {
                        await base44.entities.School.update(school.id, { school_type: nextType });
                        qc.invalidateQueries({ queryKey: ["school-context"] });
                        qc.invalidateQueries({ queryKey: ["school"] });
                        toast.success(`School type updated to ${SCHOOL_TYPE_LABELS[nextType] || nextType}`);
                      } catch (err) {
                        toast.error(err?.message || "Could not update school type.");
                      }
                    }}
                    className="min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 py-2 text-[13px] font-medium text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  >
                    <option value="nursery_primary">Nursery &amp; Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="nursery_primary_secondary">Nursery, Primary &amp; Secondary</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>ACTIVE SESSION</span>
                  <div style={FONT_MONO} className={FIELD_VALUE}>
                    {currentYear?.name || "Not set"}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>STATE</span>
                  <div className={FIELD_VALUE}>{school.state || "—"}</div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>LGA / CITY</span>
                  <div className={FIELD_VALUE}>{school.city || "—"}</div>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <span className={FIELD_LABEL}>CAMPUS ADDRESS</span>
                <div className={FIELD_VALUE}>{school.address || "Not provided"}</div>
              </div>
            </div>

            <Link
              to="/admin/academic-years"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
            >
              <span>Manage academic sessions &amp; terms</span>
              <Icon name="arrow_forward" style={{ fontSize: "16px" }} />
            </Link>
          </section>
        )}

        {/* 3. ACCOUNT & SESSION */}
        {showPanel("account-session") && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon
                  name="verified_user"
                  className="text-[#0A52D4] dark:text-[#B4C5FF]"
                  style={{ fontSize: "18px" }}
                />
                <span className={FIELD_LABEL}>ACCOUNT &amp; SESSION</span>
              </div>
              <span className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none">
                Signed in
              </span>
            </div>

            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              <div className="flex items-center justify-between gap-3 p-3 bg-[#F3F3FE]/70 dark:bg-[#191B23]">
                <div className="min-w-0">
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                  >
                    Current session
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                    {email || "Active device"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] rounded-none shrink-0"
                >
                  <Icon name="logout" style={{ fontSize: "16px" }} />
                  <span>Log out</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Portal password
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Reset or change your Sqool Pilot password
                  </p>
                </div>
                <Link
                  to="/forgot-password"
                  className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[13px] font-semibold text-[#003CA4] dark:text-[#B4C5FF] hover:bg-[#DBE1FF]/40 rounded-none shrink-0"
                >
                  Change
                </Link>
              </div>

              <div className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#BA1A1A] dark:text-[#FFB4AB]"
                  >
                    Delete my account
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Permanently remove your personal Sqool Pilot login
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteAccountOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#BA1A1A]/50 text-[#BA1A1A] dark:text-[#FFB4AB] hover:bg-[#FFDAD6]/30 text-[13px] font-semibold rounded-none shrink-0"
                >
                  <Icon name="person_remove" style={{ fontSize: "16px" }} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 4. APPEARANCE */}
        {showPanel("appearance") && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon
                  name="palette"
                  className="text-[#0A52D4] dark:text-[#B4C5FF]"
                  style={{ fontSize: "18px" }}
                />
                <span className={FIELD_LABEL}>APPEARANCE</span>
              </div>
              <span className="px-2 py-1 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none">
                {theme === "dark" ? "Dark mode" : "Light mode"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Theme mode">
              {[
                { key: "light", label: "Light", icon: "light_mode" },
                { key: "dark", label: "Dark", icon: "dark_mode" },
              ].map((opt) => {
                const selected = theme === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleThemeSelect(opt.key)}
                    className={`p-3 flex flex-col items-start gap-1.5 rounded-none text-left transition-colors duration-100 ${
                      selected
                        ? "border-2 border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#282A32]"
                        : "border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    }`}
                  >
                    <Icon
                      name={opt.icon}
                      style={{ fontSize: "20px" }}
                      className={
                        selected
                          ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                          : "text-[#434654] dark:text-[#C3C6D7]"
                      }
                    />
                    <span className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. SCHOOL REPORT CARD SETTINGS */}
        {showPanel("report-card") && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon
                  name="assignment"
                  className="text-[#0A52D4] dark:text-[#B4C5FF]"
                  style={{ fontSize: "18px" }}
                />
                <span className={FIELD_LABEL}>SCHOOL REPORT CARD SETTINGS</span>
              </div>
              {currentYear?.name && (
                <span
                  style={FONT_MONO}
                  className="text-[12px] font-semibold text-[#434654] dark:text-[#C3C6D7]"
                >
                  {currentYear.name}
                </span>
              )}
            </div>

            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              <div className="flex items-center justify-between gap-3 p-3">
                <div>
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    School crest &amp; branding
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Official school logo, motto, address, phone &amp; email on PDFs
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-none shrink-0 ${
                    school?.logo_url
                      ? "bg-[#DCFCE7] text-[#14532D]"
                      : "bg-[#FEF3C7] text-[#78350F]"
                  }`}
                >
                  {school?.logo_url ? "Configured" : "Pending"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 p-3">
                <div>
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Principal signature block
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Digital signature stamp &amp; grading scale key
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-none shrink-0 ${
                    school?.principal_signature_url
                      ? "bg-[#DCFCE7] text-[#14532D]"
                      : "bg-[#FEF3C7] text-[#78350F]"
                  }`}
                >
                  {school?.principal_signature_url ? "Uploaded" : "Not uploaded"}
                </span>
              </div>
            </div>

            <Link
              to="/admin/report-card-settings"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
            >
              <span>Open School Report Card Settings</span>
              <Icon name="arrow_forward" style={{ fontSize: "16px" }} />
            </Link>
          </section>
        )}

        {/* 6. NOTIFICATIONS & MORE */}
        {showPanel("notifications") && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Icon
                name="tune"
                className="text-[#0A52D4] dark:text-[#B4C5FF]"
                style={{ fontSize: "18px" }}
              />
              <span className={FIELD_LABEL}>NOTIFICATIONS &amp; MORE</span>
            </div>

            <PushNotificationCard schoolId={school?.id} />

            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              <div className="flex items-center justify-between gap-3 p-3">
                <div>
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Portal timezone
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Used for attendance registers &amp; deadlines
                  </p>
                </div>
                <span style={FONT_MONO} className="text-[13px] font-semibold shrink-0">
                  WAT (UTC+1)
                </span>
              </div>
            </div>

            {school && <OnboardingChecklistSettingsCard school={school} />}
          </section>
        )}

        {/* 7. DANGER ZONE — Owner only */}
        {isOwner && showPanel("danger-zone") && (
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#BA1A1A] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Icon name="warning" className="text-[#BA1A1A]" style={{ fontSize: "18px" }} />
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#BA1A1A] dark:text-[#FFB4AB]">
                  DANGER ZONE
                </span>
              </div>
              <span className="px-2 py-1 bg-[#FFDAD6] text-[#93000A] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none">
                Irreversible
              </span>
            </div>

            <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6]/15 dark:bg-[#93000A]/15 divide-y divide-[#BA1A1A]/30">
              <div className="p-3.5 flex flex-col gap-2.5">
                <div>
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Delete school data
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Permanently erase all students, teachers, grades, attendance, and fee records. School account remains.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteDialog("data")}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#BA1A1A] text-[#BA1A1A] dark:text-[#FFB4AB] bg-white dark:bg-[#191B23] text-[14px] font-semibold rounded-none hover:bg-[#FFDAD6]/30 transition-colors duration-100"
                >
                  <Icon name="delete_sweep" style={{ fontSize: "18px" }} />
                  <span>Delete portal data</span>
                </button>
              </div>

              <div className="p-3.5 flex flex-col gap-2.5">
                <div>
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#BA1A1A] dark:text-[#FFB4AB]"
                  >
                    Delete school account
                  </p>
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Deactivate {schoolName} portal and permanently remove all school records and administrator access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteDialog("account")}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#BA1A1A] text-white text-[14px] font-semibold rounded-none hover:bg-[#93000A] transition-colors duration-100"
                >
                  <Icon name="delete_forever" style={{ fontSize: "18px" }} />
                  <span>Delete account</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      <DeleteSchoolDialog
        open={!!deleteDialog}
        onOpenChange={(open) => {
          if (!open) setDeleteDialog(null);
        }}
        school={school}
        deleteType={deleteDialog}
      />

      <DeleteAccountDialog open={deleteAccountOpen} onOpenChange={setDeleteAccountOpen} />
    </div>
  );
}
