import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const ROLES = [
  {
    key: "admin",
    title: "School Administrator",
    description: "Manage staff, students, classes, and campus operations",
    icon: "admin_panel_settings",
    targetPath: "/school-register",
    codeLabel: "REFERRAL CODE (OPTIONAL)",
    codePlaceholder: "SQP-2026-ADMIN",
  },
  {
    key: "parent",
    title: "Parent or Guardian",
    description: "Track your child's attendance, grades, and tuition fees",
    icon: "family_restroom",
    targetPath: "/parent-register",
    codeLabel: "SCHOOL CODE (OPTIONAL)",
    codePlaceholder: "SQP-2026-GUARDIAN",
  },
  {
    key: "teacher",
    title: "Teacher",
    description: "Take class attendance, enter grades, and view schedules",
    icon: "school",
    targetPath: "/teacher-register",
    codeLabel: "SCHOOL INVITE CODE",
    codePlaceholder: "TCH-2026-FACULTY",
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
  const navigate = useNavigate();

  const [selectedRoleKey, setSelectedRoleKey] = useState("admin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const selectedRole = ROLES.find((r) => r.key === selectedRoleKey) || ROLES[0];

  const handleContinue = (e) => {
    e.preventDefault();
    const cleanCode = inviteCode.trim().toUpperCase();
    const prefillState = {
      prefill: {
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        inviteCode: cleanCode,
      },
    };

    if (selectedRole.key === "teacher" && cleanCode) {
      navigate(`/teacher-register?code=${encodeURIComponent(cleanCode)}`, {
        state: prefillState,
      });
      return;
    }

    if (selectedRole.key === "admin" && cleanCode) {
      navigate(`/school-register?ref=${encodeURIComponent(cleanCode)}`, {
        state: prefillState,
      });
      return;
    }

    navigate(selectedRole.targetPath, { state: prefillState });
  };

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
            <Link to="/" className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <span className="text-[14px] leading-[18px] font-semibold tracking-tight">SP</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-white">
                  SQOOL PILOT
                </span>
                <span className="text-[14px] leading-[20px] text-white/95 truncate">
                  Portal Onboarding
                </span>
              </div>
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

        <main className="flex-1 flex flex-col gap-3 pb-8">
          {/* Section 1: Role Selection */}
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
          </section>

          {/* Section 2: Account Credentials Form */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                YOUR DETAILS
              </span>
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
              >
                Account credentials
              </h2>
            </div>

            <form className="flex flex-col gap-3" onSubmit={handleContinue}>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="full-name"
                  className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                >
                  FULL NAME
                </label>
                <input
                  id="full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Adebayo Okafor"
                  className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="email-address"
                  className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                >
                  EMAIL ADDRESS
                </label>
                <input
                  id="email-address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu.ng"
                  className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="invite-code"
                  className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                >
                  {selectedRole.codeLabel}
                </label>
                <input
                  id="invite-code"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder={selectedRole.codePlaceholder}
                  style={FONT_MONO}
                  className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="password"
                  className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                >
                  PASSWORD
                </label>
                <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full bg-transparent border-0 px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none rounded-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="px-3 py-2 text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white shrink-0"
                  >
                    <MatIcon
                      name={showPassword ? "visibility_off" : "visibility"}
                      style={{ fontSize: "18px" }}
                    />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out"
              >
                <span>Create account</span>
                <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
              </button>
            </form>

            <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-3">
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                Already registered?
              </span>
              <Link
                to="/login"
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
