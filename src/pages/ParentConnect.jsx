import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import BackLink from "@/components/shared/BackLink";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import AppLoader from "@/components/shared/AppLoader";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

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

export default function ParentConnect() {
  useStatusBarTint("#0A52D4");
  const navigate = useNavigate();
  const location = useLocation();

  const urlCode = (() => {
    try {
      return (new URLSearchParams(location.search).get("code") || "").trim().toUpperCase();
    } catch {
      return "";
    }
  })();

  const [checking, setChecking] = useState(true);
  const [hasAnyChildLink, setHasAnyChildLink] = useState(false);
  const [isStaffParent, setIsStaffParent] = useState(false);
  const [parentName, setParentName] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [mode, setMode] = useState(urlCode ? "invite" : "invite"); // "invite" | "lookup"
  const [step, setStep] = useState("input"); // "input" | "confirm" | "no_match" | "pending_success" | "instant_success"

  // Invite code state
  const [inviteCode, setInviteCode] = useState(urlCode);
  const [relationship, setRelationship] = useState("Guardian");
  const [redeeming, setRedeeming] = useState(false);

  // Auto-match state
  const [autoMatching, setAutoMatching] = useState(false);
  const [autoNotice, setAutoNotice] = useState("");

  // Student lookup state
  const [schoolUsername, setSchoolUsername] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [schoolLookup, setSchoolLookup] = useState({ status: "idle", name: "" });
  const [searching, setSearching] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [match, setMatch] = useState(null);
  const [credentials, setCredentials] = useState(null);

  // Result state
  const [linkedResults, setLinkedResults] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const init = async () => {
      const isAuth = await base44.auth.isAuthenticated();
      if (!isAuth) {
        const returnTo = `/parent-connect${location.search || ""}`;
        navigate(`/signin?returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }
      const user = await base44.auth.me();
      if (user?.app_role && user.app_role !== "parent") {
        // Staff-parent support: allow teachers/admins to link their children
        // without overwriting their primary staff app_role.
        setIsStaffParent(true);
      }
      if (!user?.app_role) {
        await base44.functions.invoke("claimAppRole", { role: "parent" });
      }
      const name =
        user?.first_name || user?.last_name
          ? `${user.first_name || ""} ${user.last_name || ""}`.trim()
          : user?.full_name || "";
      setParentName(name);
      setParentEmail(user?.email || "");

      // Check whether this parent already has at least one approved or pending child link
      try {
        if (user?.email) {
          const existingLinks = await base44.entities.ParentStudentLink.filter({
            parent_email: user.email.toLowerCase().trim(),
          });
          const list = Array.isArray(existingLinks) ? existingLinks : existingLinks?.items || [];
          const hasValidLink = list.some((l) => !l.status || l.status === "approved" || l.status === "pending");
          setHasAnyChildLink(hasValidLink);
        }
      } catch {
        setHasAnyChildLink(false);
      }

      setChecking(false);
    };
    init();
  }, [navigate, location.search]);

  useEffect(() => {
    if (urlCode) {
      setInviteCode(urlCode);
      setMode("invite");
    }
  }, [urlCode]);

  // Live school username lookup
  useEffect(() => {
    const username = schoolUsername.trim().toLowerCase();
    if (!username) {
      setSchoolLookup({ status: "idle", name: "" });
      return;
    }
    setSchoolLookup({ status: "searching", name: "" });
    const t = setTimeout(async () => {
      try {
        const schools = await base44.entities.School.filter({ username });
        const schoolList = Array.isArray(schools) ? schools : schools?.items || [];
        if (schoolList.length > 0) {
          setSchoolLookup({ status: "found", name: schoolList[0].name || "" });
        } else {
          setSchoolLookup({ status: "not_found", name: "" });
        }
      } catch {
        setSchoolLookup({ status: "not_found", name: "" });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [schoolUsername]);

  const handleRedeemInvite = async (e) => {
    e.preventDefault();
    setError("");
    setAutoNotice("");
    if (!inviteCode.trim()) {
      setError("Enter the invite code from your child's school (e.g. PAR-7K9M2X).");
      return;
    }
    setRedeeming(true);
    try {
      const res = await base44.functions.invoke("redeemParentInvite", {
        code: inviteCode.trim(),
        relationship,
      });
      const data = res?.data || res;
      if (data?.error) {
        setError(data.error);
        setRedeeming(false);
        return;
      }
      setLinkedResults([
        {
          id: data?.student?.id || "linked",
          full_name: data?.student?.full_name || "Student",
          admission_number: data?.student?.admission_number || "",
          school_name: data?.school?.name || "",
          source: "Invite code",
        },
      ]);
      setStep("instant_success");
      setRedeeming(false);
    } catch (err) {
      setError(err?.message || "Could not redeem invite code. Please check and try again.");
      setRedeeming(false);
    }
  };

  const handleAutoMatch = async () => {
    setError("");
    setAutoNotice("");
    setAutoMatching(true);
    try {
      const res = await base44.functions.invoke("autoLinkParentStudents", {});
      const data = res?.data || res;
      const found = Array.isArray(data?.linked_students) ? data.linked_students : [];
      if (found.length > 0) {
        setLinkedResults(
          found.map((s) => ({
            id: s.id,
            full_name: s.full_name,
            admission_number: s.admission_number || "",
            school_name: s.school_name || "",
            source: s.matched_by === "email" ? "Matched by email" : "Matched by phone",
          }))
        );
        setStep("instant_success");
      } else {
        setAutoNotice(
          "No student records currently match your verified email address. Use an invite code or search by student details below."
        );
      }
    } catch (err) {
      setError(err?.message || "Could not check school records right now.");
    } finally {
      setAutoMatching(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    setError("");
    if (!schoolUsername.trim() || !admissionNumber.trim() || !dateOfBirth) {
      setError("Please fill in the school username, admission number, and date of birth.");
      return;
    }
    setSearching(true);
    const payload = {
      schoolUsername: schoolUsername.trim().toLowerCase(),
      admissionNumber: admissionNumber.trim(),
      dateOfBirth,
    };
    try {
      const res = await base44.functions.invoke("verifyStudentForParent", payload);
      const result = res?.data || res;
      if (result?.error) {
        setError(result.error);
        setSearching(false);
        return;
      }
      setMatch(result);
      setCredentials(payload);
      setStep("confirm");
      setSearching(false);
    } catch (err) {
      setError(err?.message || "Could not verify student. Please check the details and try again.");
      setSearching(false);
    }
  };

  const handleConnect = async () => {
    setError("");
    setConnecting(true);
    try {
      const res = await base44.functions.invoke("connectParentStudent", {
        schoolUsername: credentials?.schoolUsername,
        admissionNumber: credentials?.admissionNumber,
        dateOfBirth: credentials?.dateOfBirth,
      });
      const result = res?.data || res;
      if (result?.error) {
        setError(result.error);
        setConnecting(false);
        return;
      }
      const me = await base44.auth.me().catch(() => null);
      if (!me?.app_role) {
        await base44.functions.invoke("claimAppRole", { role: "parent" }).catch(() => {});
      }
      // Redirect automatically to the Parent Dashboard where pending approval status is displayed
      window.location.href = "/parent";
    } catch (err) {
      setError(err?.message || "Could not submit connection request. Try again.");
      setConnecting(false);
    }
  };

  const resetForAnother = () => {
    setStep("input");
    setInviteCode("");
    setSchoolUsername("");
    setAdmissionNumber("");
    setDateOfBirth("");
    setMatch(null);
    setCredentials(null);
    setLinkedResults([]);
    setError("");
    setAutoNotice("");
  };

  if (checking) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#F4F7FC] dark:bg-[#11131B]">
        <AppLoader className="h-auto" />
      </div>
    );
  }

  const headerTitle =
    step === "instant_success"
      ? "Child linked"
      : step === "pending_success"
      ? "Request submitted"
      : step === "confirm"
      ? "Confirm your child"
      : step === "no_match"
      ? "Let's sort this out"
      : "Connect your child";

  const headerSubtitle =
    step === "instant_success"
      ? "You now have instant access to attendance, grades, report cards, and tuition."
      : step === "pending_success"
      ? "Your child's school administrator will review and approve your link shortly."
      : step === "confirm"
      ? "Make sure this is the right student before sending your connection request."
      : step === "no_match"
      ? "Contact the school office to confirm the admission number and date of birth."
      : "Use a school invite code for instant access, or look up your child using school details.";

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
            {hasAnyChildLink ? (
              <Link to="/parent" className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-white">
                  SQOOL PILOT
                </span>
                <span className="text-[14px] leading-[20px] text-white/95 truncate">
                  Parent Portal
                </span>
              </Link>
            ) : (
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.6px] text-white">
                  SQOOL PILOT
                </span>
                <span className="text-[14px] leading-[20px] text-white/95 truncate">
                  Parent Portal
                </span>
              </div>
            )}

            {step === "confirm" || step === "no_match" ? (
              <button
                type="button"
                onClick={() => {
                  setStep("input");
                  setError("");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
              >
                <MatIcon name="arrow_back" style={{ fontSize: "16px" }} />
                <span>Back</span>
              </button>
            ) : hasAnyChildLink || isStaffParent ? (
              <BackLink
                to={hasAnyChildLink ? "/parent" : "/"}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
              >
                <MatIcon name="arrow_back" style={{ fontSize: "16px" }} />
                <span>Back</span>
              </BackLink>
            ) : (
              <button
                type="button"
                onClick={() => base44.auth.logout("/signin")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
              >
                <MatIcon name="logout" style={{ fontSize: "16px" }} />
                <span>Sign out</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              {headerTitle}
            </h1>
            <p className="text-[14px] leading-[20px] text-white/90 text-pretty">
              {headerSubtitle}
            </p>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3 pb-8">
          {/* STEP: INPUT (Invite Code or Student Details) */}
          {step === "input" && (
            <>
              {/* Sharp segmented method switcher */}
              <div className="grid grid-cols-2 border-b border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
                <button
                  type="button"
                  onClick={() => {
                    setMode("invite");
                    setError("");
                  }}
                  className={`py-3 px-3 text-[12px] leading-[16px] tracking-[0.5px] font-semibold uppercase border-b-2 transition-colors rounded-none ${
                    mode === "invite"
                      ? "border-[#0A52D4] text-[#0A52D4] bg-[#D9E2FF]/25 dark:bg-[#0A52D4]/15"
                      : "border-transparent text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                  }`}
                >
                  Invite Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("lookup");
                    setError("");
                  }}
                  className={`py-3 px-3 text-[12px] leading-[16px] tracking-[0.5px] font-semibold uppercase border-b-2 border-l border-l-[#C3C6D7] dark:border-l-[#434654] transition-colors rounded-none ${
                    mode === "lookup"
                      ? "border-b-[#0A52D4] text-[#0A52D4] bg-[#D9E2FF]/25 dark:bg-[#0A52D4]/15"
                      : "border-b-transparent text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                  }`}
                >
                  Student Details
                </button>
              </div>

              {mode === "invite" ? (
                <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4]">
                      INSTANT ACCESS
                    </span>
                    <h2
                      style={FONT_HEADLINE}
                      className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
                    >
                      Enter school invite code
                    </h2>
                    <p className="text-[13px] leading-[18px] text-[#434654] dark:text-[#C3C6D7]">
                      Codes are issued by your child's school (via WhatsApp or printed slip) and link immediately without waiting for approval.
                    </p>
                  </div>

                  {error && (
                    <div className="p-3 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px] font-medium rounded-none">
                      {error}
                    </div>
                  )}

                  {autoNotice && (
                    <div className="p-3 border border-[#C3C6D7] bg-[#F3F3FE] dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] text-[12px] rounded-none">
                      {autoNotice}
                    </div>
                  )}

                  <form onSubmit={handleRedeemInvite} className="flex flex-col gap-3.5">
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="invite-code"
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                      >
                        PARENT INVITE CODE
                      </label>
                      <input
                        id="invite-code"
                        type="text"
                        required
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="PAR-7K9M2X"
                        style={FONT_MONO}
                        className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-[16px] tracking-[0.12em] font-bold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="relationship"
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                      >
                        RELATIONSHIP TO STUDENT
                      </label>
                      <select
                        id="relationship"
                        value={relationship}
                        onChange={(e) => setRelationship(e.target.value)}
                        className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                      >
                        <option value="Father">Father</option>
                        <option value="Mother">Mother</option>
                        <option value="Guardian">Guardian</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={redeeming}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-60 mt-1"
                    >
                      {redeeming ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Linking child...</span>
                        </>
                      ) : (
                        <>
                          <span>Link child now</span>
                          <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                        </>
                      )}
                    </button>
                  </form>
                </section>
              ) : (
                <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                      MANUAL LOOKUP
                    </span>
                    <h2
                      style={FONT_HEADLINE}
                      className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold"
                    >
                      Find your child
                    </h2>
                    <p className="text-[13px] leading-[18px] text-[#434654] dark:text-[#C3C6D7]">
                      Enter the school username, admission number, and date of birth. Your school admin will approve the request.
                    </p>
                  </div>

                  {error && (
                    <div className="p-3 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px] font-medium rounded-none">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSearch} className="flex flex-col gap-3.5">
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="schoolUsername"
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                      >
                        SCHOOL USERNAME
                      </label>
                      <input
                        id="schoolUsername"
                        type="text"
                        required
                        value={schoolUsername}
                        onChange={(e) => setSchoolUsername(e.target.value.toLowerCase())}
                        placeholder="e.g. greenfieldacademy"
                        style={FONT_MONO}
                        className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                      />
                      {schoolLookup.status === "searching" && (
                        <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7] inline-flex items-center gap-1 mt-0.5">
                          <Loader2 className="h-3 w-3 animate-spin" /> Checking school...
                        </span>
                      )}
                      {schoolLookup.status === "found" && (
                        <span className="text-[11px] font-semibold text-[#006D3C] dark:text-[#6EE7B7] inline-flex items-center gap-1 mt-0.5">
                          <MatIcon name="check_circle" style={{ fontSize: "14px" }} />
                          Found: {schoolLookup.name}
                        </span>
                      )}
                      {schoolLookup.status === "not_found" && (
                        <span className="text-[11px] font-semibold text-[#BA1A1A] inline-flex items-center gap-1 mt-0.5">
                          <MatIcon name="cancel" style={{ fontSize: "14px" }} />
                          No school found with that username
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="admissionNumber"
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                      >
                        ADMISSION NUMBER
                      </label>
                      <input
                        id="admissionNumber"
                        type="text"
                        required
                        value={admissionNumber}
                        onChange={(e) => setAdmissionNumber(e.target.value)}
                        placeholder="e.g. GA/2026/0042"
                        style={FONT_MONO}
                        className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="dateOfBirth"
                        className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                      >
                        CHILD'S DATE OF BIRTH
                      </label>
                      <input
                        id="dateOfBirth"
                        type="date"
                        required
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={searching}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-60 mt-1"
                    >
                      {searching ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Searching...</span>
                        </>
                      ) : (
                        <>
                          <span>Find my child</span>
                          <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
                        </>
                      )}
                    </button>
                  </form>
                </section>
              )}

              {/* Quick auto-detect strip */}
              <section className="bg-white dark:bg-[#1D1F27] border-y border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                    School already has your email or phone?
                  </p>
                  <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7] truncate">
                    Check {parentEmail || "your account"} for matching student records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAutoMatch}
                  disabled={autoMatching}
                  className="px-3 py-2 border border-[#0A52D4] text-[#0A52D4] dark:text-[#9CB8FF] bg-white dark:bg-[#191B23] text-[11px] uppercase tracking-[0.5px] font-semibold rounded-none hover:bg-[#D9E2FF]/40 transition-colors shrink-0 disabled:opacity-60"
                >
                  {autoMatching ? "Checking..." : "Auto-detect"}
                </button>
              </section>
            </>
          )}

          {/* STEP: CONFIRM CHILD */}
          {step === "confirm" && match && (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              <div className="flex items-center gap-2.5 p-3 border border-[#006D3C]/30 bg-[#006D3C]/5 rounded-none">
                <MatIcon name="check_circle" className="text-[#006D3C]" style={{ fontSize: "20px" }} />
                <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  We found a matching student
                </span>
              </div>

              {error && (
                <div className="p-3 border border-[#BA1A1A] bg-[#FFDAD6]/60 text-[#93000A] text-[13px] font-medium rounded-none">
                  {error}
                </div>
              )}

              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
                <div className="px-4 py-3.5">
                  <span className="text-[10px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] block">
                    STUDENT NAME
                  </span>
                  <p style={FONT_HEADLINE} className="text-[18px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-0.5">
                    {match.student?.full_name}
                  </p>
                  <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                    {match.student?.class_name || "Class not set"}
                  </p>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.5px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                    SCHOOL
                  </span>
                  <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] text-right">
                    {match.school?.name}
                  </span>
                </div>
                {parentName && (
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-[0.5px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                      GUARDIAN
                    </span>
                    <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] text-right">
                      {parentName}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setStep("no_match")}
                  disabled={connecting}
                  className="px-3 py-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors"
                >
                  Not my child
                </button>
                <button
                  type="button"
                  onClick={handleConnect}
                  disabled={connecting}
                  className="inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors disabled:opacity-60"
                >
                  {connecting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <span>Yes, connect</span>
                      <MatIcon name="arrow_forward" style={{ fontSize: "16px" }} />
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          {/* STEP: NO MATCH */}
          {step === "no_match" && (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              <p className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
                Ask your child's school administrator for either a <strong className="text-[#191B23] dark:text-white">Parent Invite Code</strong> (for instant linking) or your child's exact admission number and recorded date of birth.
              </p>
              <button
                type="button"
                onClick={() => {
                  setStep("input");
                  setMatch(null);
                  setError("");
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors"
              >
                <span>Try again</span>
              </button>
            </section>
          )}

          {/* STEP: INSTANT SUCCESS (Invite Code or Auto-Match) */}
          {step === "instant_success" && (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#D9E2FF] dark:bg-[#0A52D4]/20 border border-[#0A52D4]/30 flex items-center justify-center shrink-0 rounded-none">
                  <MatIcon name="verified" className="text-[#0A52D4]" style={{ fontSize: "22px" }} />
                </div>
                <div>
                  <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#0A52D4] block">
                    APPROVED & CONNECTED
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    Ready to view records
                  </h2>
                </div>
              </div>

              <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654] bg-[#F4F7FC] dark:bg-[#191B23]">
                {linkedResults.map((child) => (
                  <div key={child.id} className="px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                        {child.full_name}
                      </p>
                      <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] truncate">
                        {[child.school_name, child.admission_number].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span
                      style={FONT_MONO}
                      className="text-[10px] font-semibold uppercase tracking-[0.5px] px-2 py-1 border border-[#0A52D4]/30 bg-[#D9E2FF]/60 dark:bg-[#0A52D4]/20 text-[#0A52D4] dark:text-[#9CB8FF] shrink-0 rounded-none"
                    >
                      {child.source}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  window.location.href = "/parent";
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors"
              >
                <span>Go to Parent Portal</span>
                <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
              </button>

              <button
                type="button"
                onClick={resetForAnother}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors"
              >
                <span>Link another child</span>
              </button>
            </section>
          )}

          {/* STEP: PENDING APPROVAL SUCCESS (Manual Lookup) */}
          {step === "pending_success" && (
            <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-5 py-6 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#FEF3C7] dark:bg-amber-900/30 border border-amber-500/40 flex items-center justify-center shrink-0 rounded-none">
                  <MatIcon name="hourglass_top" className="text-amber-700 dark:text-amber-400" style={{ fontSize: "22px" }} />
                </div>
                <div>
                  <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-amber-700 dark:text-amber-400 block">
                    AWAITING SCHOOL APPROVAL
                  </span>
                  <h2 style={FONT_HEADLINE} className="text-[20px] leading-[26px] font-bold">
                    Request sent to {match?.school?.name || "the school"}
                  </h2>
                </div>
              </div>

              <p className="text-[13px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
                Your request to link <strong className="text-[#191B23] dark:text-white">{match?.student?.full_name}</strong> is pending verification by the school administrator. As soon as they approve it, your child's records will appear in your Parent Portal.
              </p>

              <button
                type="button"
                onClick={() => {
                  window.location.href = "/parent";
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-3 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors"
              >
                <span>Go to Parent Portal</span>
                <MatIcon name="arrow_forward" style={{ fontSize: "18px" }} />
              </button>

              <button
                type="button"
                onClick={resetForAnother}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[13px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors"
              >
                <span>Connect another child</span>
              </button>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}