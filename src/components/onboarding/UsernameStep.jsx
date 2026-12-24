import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";

const RESERVED_USERNAMES = new Set([
  "admin",
  "sqoolpilot",
  "support",
  "login",
  "app",
  "platform",
  "teacher",
  "parent",
  "student",
]);

function toSlug(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

function buildSuggestions(school) {
  const words = toSlug(school?.name).split("-").filter(Boolean);
  const city = toSlug(school?.city);
  const state = toSlug(school?.state);
  const first = words[0] || "";
  const firstTwo = words.slice(0, 2).join("-");

  const raw = [];
  if (firstTwo) raw.push(firstTwo);
  if (first && city && `${first}-${city}` !== firstTwo) raw.push(`${first}-${city}`);
  if (first && state && `${first}-${state}` !== firstTwo) raw.push(`${first}-${state}`);
  if (raw.length === 0) {
    raw.push("my-school", "school-portal");
  }

  return [...new Set(raw.map((s) => s.slice(0, 30).replace(/-+$/, "")))]
    .filter((s) => s.length >= 3 && !RESERVED_USERNAMES.has(s))
    .slice(0, 3);
}

export default function UsernameStep({ school, username, onChange, onNext, onBack }) {
  useStatusBarTint("#0A52D4");
  const [status, setStatus] = useState(null);

  const suggestions = useMemo(() => buildSuggestions(school), [school?.name, school?.city, school?.state]);

  useEffect(() => {
    const clean = String(username || "").trim().toLowerCase();
    if (!clean || clean.length < 3) {
      setStatus(clean.length > 0 ? "short" : null);
      return;
    }
    if (RESERVED_USERNAMES.has(clean)) {
      setStatus("taken");
      return;
    }
    setStatus("checking");
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await base44.entities.School.filter({ username: clean });
        const rows = Array.isArray(res) ? res : res?.items || [];
        if (!cancelled) setStatus(rows.length > 0 ? "taken" : "available");
      } catch {
        if (!cancelled) setStatus(null);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username]);

  const handleChange = (val) => {
    const cleaned = String(val || "")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-{2,}/g, "-")
      .slice(0, 30);
    onChange(cleaned);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (status !== "available") return;
    onNext();
  };

  return (
    <div
      style={FONT_BODY}
      className="min-h-[100dvh] w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col sm:items-center sm:justify-center sm:py-8"
    >
      <div className="w-full sm:max-w-[440px] flex-1 sm:flex-none flex flex-col bg-[#F4F7FC] dark:bg-[#11131B] sm:border sm:border-[#C3C6D7] sm:dark:border-[#434654]">
        {/* Royal Blue Brand Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 sm:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1.25rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
                SQOOL PILOT
              </span>
              <span className="text-[14px] leading-[20px] text-white/95">
                School Onboarding
              </span>
            </div>
            <span className="px-2.5 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
              Step 2 of 2
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Create your school username
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              Choose a unique portal link for your staff, students, and parents.
            </p>
          </div>
        </header>

        {/* Form Surface */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-4">
            <span className={LABEL_CLS}>PORTAL ADDRESS</span>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {/* Username Input */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="school-username" className={LABEL_CLS}>
                  SCHOOL USERNAME <span className="text-[#BA1A1A] dark:text-[#FFB4AB]">*</span>
                </label>
                <input
                  id="school-username"
                  type="text"
                  value={username || ""}
                  onChange={(e) => handleChange(e.target.value)}
                  placeholder="your-school"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={30}
                  style={FONT_MONO}
                  className="w-full min-h-[42px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] font-semibold lowercase text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
              </div>

              {/* Live Availability Box */}
              {status === "short" && (
                <div className="border border-[#D97706]/40 bg-[#FEF3C7]/45 dark:bg-amber-950/30 px-3 py-2.5 flex items-center gap-2">
                  <Icon name="info" style={{ fontSize: "18px" }} className="text-[#78350F] dark:text-amber-300 shrink-0" />
                  <p className="text-[12px] leading-[16px] text-[#78350F] dark:text-amber-200">
                    Enter at least 3 characters
                  </p>
                </div>
              )}
              {status === "checking" && (
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2.5 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#434654] dark:text-[#C3C6D7] shrink-0" />
                  <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                    Checking availability…
                  </p>
                </div>
              )}
              {status === "available" && (
                <div className="border border-[#15803D]/40 bg-[#DCFCE7]/45 dark:bg-emerald-950/30 px-3 py-2.5 flex items-center gap-2">
                  <Icon name="check_circle" style={{ fontSize: "18px" }} className="text-[#15803D] dark:text-emerald-400 shrink-0" />
                  <p className="text-[12px] leading-[16px] text-[#14532D] dark:text-emerald-200 break-all">
                    <span style={FONT_MONO} className="font-semibold">
                      {username}
                    </span>{" "}
                    is available
                  </p>
                </div>
              )}
              {status === "taken" && (
                <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 flex items-center gap-2">
                  <Icon name="error" style={{ fontSize: "18px" }} className="text-[#BA1A1A] dark:text-[#FFB4AB] shrink-0" />
                  <p className="text-[12px] leading-[16px] text-[#93000A] dark:text-[#FFDAD6] break-all">
                    <span style={FONT_MONO} className="font-semibold">
                      {username}
                    </span>{" "}
                    is already taken
                  </p>
                </div>
              )}

              {/* Suggestions */}
              {suggestions.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>SUGGESTIONS</span>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.map((suggestion) => {
                      const active = username === suggestion;
                      return (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => handleChange(suggestion)}
                          style={FONT_MONO}
                          className={`px-2.5 py-1 text-[11px] font-semibold border rounded-none transition-colors ${
                            active
                              ? "border-[#0A52D4] bg-[#DBE1FF]/45 dark:bg-[#334477]/60 text-[#0A52D4] dark:text-[#DBE1FF]"
                              : "border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4]"
                          }`}
                        >
                          {suggestion}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Naming Rules */}
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-1">
                <span className={LABEL_CLS}>NAMING RULES</span>
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] text-pretty">
                  Use 3–30 lowercase letters, numbers, or hyphens. Staff and parents will use this link to sign in to your school portal.
                </p>
              </div>

              {/* Actions */}
              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={status !== "available"}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
                >
                  <span>Claim username &amp; continue</span>
                  <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
                </button>

                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full h-10 inline-flex items-center justify-center px-4 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] transition-colors duration-100"
                  >
                    Back
                  </button>
                )}
              </div>
            </form>
          </section>
        </main>
      </div>
    </div>
  );
}
