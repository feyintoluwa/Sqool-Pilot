import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { captureReferralCode } from "@/lib/referral";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };

const ROLES = [
  {
    key: "admin",
    title: "School Administrator",
    description: "Manage staff, students, classes, and campus operations",
    icon: "admin_panel_settings",
    targetPath: "/school-register",
  },
  {
    key: "parent",
    title: "Parent or Guardian",
    description: "Track your child's attendance, grades, and tuition fees",
    icon: "family_restroom",
    targetPath: "/parent-register",
  },
  {
    key: "teacher",
    title: "Teacher",
    description: "Take class attendance, enter grades, and view schedules",
    icon: "school",
    targetPath: "/teacher-register",
  },
];

function MatIcon({ name, className = "", style = {} }) {
  return (
    <span
      className={`material-symbols-outlined select-none leading-none ${className}`}
      style={{
        fontVariationSettings: "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
        ...style,
      }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

export default function CreateAccount() {
  useStatusBarTint("#0A52D4");
  const [selectedRoleKey, setSelectedRoleKey] = useState("admin");
  const selectedRole = ROLES.find((r) => r.key === selectedRoleKey) || ROLES[0];

  useEffect(() => {
    captureReferralCode();
  }, []);

  return (
    <div
      className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] antialiased flex flex-col items-center"
      style={FONT_BODY}
    >
      <div className="min-h-[100dvh] w-full max-w-[480px] bg-[#F4F7FC] dark:bg-[#11131B] lg:border-x lg:border-[#C3C6D7] dark:lg:border-[#434654] flex flex-col">
        {/* Royal Blue Brand Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 sm:px-5 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="flex flex-col min-w-0">
              <span className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-white">
                SQOOL PILOT
              </span>
              <span className="text-[14px] leading-[20px] text-white/95 truncate">
                Portal Onboarding
              </span>
            </Link>

            <span className="px-2 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none shrink-0">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                Step 1 of 2
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Create your account
            </h1>
            <p className="text-[14px] leading-[20px] text-white/90 text-pretty">
              Choose your role on Sqool Pilot to set up your portal access.
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3">
          {/* Role Selection Section */}
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                ACCOUNT TYPE
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
              >
                Who are you registering as?
              </h2>
            </div>

            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Account role">
              {ROLES.map((role) => {
                const active = role.key === selectedRoleKey;
                return (
                  <button
                    key={role.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedRoleKey(role.key)}
                    className={`w-full p-3 border text-left flex items-start justify-between gap-3 rounded-none transition-colors duration-100 ease-out ${
                      active
                        ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23]"
                        : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 flex items-center justify-center rounded-none shrink-0 ${
                          active
                            ? "bg-[#0A52D4] text-white"
                            : "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]"
                        }`}
                      >
                        <MatIcon name={role.icon} style={{ fontSize: "20px" }} />
                      </div>
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <span
                          style={FONT_HEADLINE}
                          className="text-[16px] leading-[22px] font-semibold"
                        >
                          {role.title}
                        </span>
                        <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] text-pretty">
                          {role.description}
                        </span>
                      </div>
                    </div>

                    <MatIcon
                      name={active ? "check_box" : "check_box_outline_blank"}
                      className={`shrink-0 ${
                        active
                          ? "text-[#0A52D4]"
                          : "text-[#737686] dark:text-[#8D90A0]"
                      }`}
                      style={{ fontSize: "20px" }}
                    />
                  </button>
                );
              })}
            </div>

            <Link
              to={selectedRole.targetPath}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out"
            >
              <span>Continue</span>
              <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
            </Link>

            <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Already registered?
              </span>
              <Link
                to="/signin"
                className="text-[14px] leading-[18px] font-semibold text-[#0A52D4] hover:text-[#003CA4]"
              >
                Sign in
              </Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
