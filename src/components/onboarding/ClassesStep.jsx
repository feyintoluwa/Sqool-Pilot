import { useState } from "react";
import { Check, Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";

const CLASS_GROUPS = [
  { section: "Nursery", classes: ["Nursery 1", "Nursery 2", "Nursery 3"], level: "primary" },
  { section: "Primary", classes: ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"], level: "primary" },
  { section: "Secondary", classes: ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3"], level: "secondary" },
];

function defaultSelection(schoolType) {
  const nursery = CLASS_GROUPS[0].classes.map((c) => ({ name: c, level: "primary" }));
  const primary = CLASS_GROUPS[1].classes.map((c) => ({ name: c, level: "primary" }));
  const secondary = CLASS_GROUPS[2].classes.map((c) => ({ name: c, level: "secondary" }));
  if (schoolType === "nursery_primary") return [...nursery, ...primary];
  if (schoolType === "secondary") return secondary;
  if (schoolType === "nursery_primary_secondary") return [...nursery, ...primary, ...secondary];
  return [];
}

export default function ClassesStep({ schoolType, onNext, onBack, loading, error, notice }) {
  useStatusBarTint("#0A52D4");
  const [classes, setClasses] = useState(defaultSelection(schoolType));

  const toggle = (cls) => {
    const exists = classes.find((c) => c.name === cls.name);
    setClasses(exists ? classes.filter((c) => c.name !== cls.name) : [...classes, cls]);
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
                School Setup
              </span>
            </div>
            <span className="px-2.5 py-1 bg-[#003CA4] text-white border border-white/30 rounded-none shrink-0 text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
              Classes · 2 of 3
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Set up your classes
            </h1>
            <p className="text-[14px] leading-[20px] text-white/95 text-pretty">
              We&apos;ve prepared a class structure based on your school type. You can adjust it anytime.
            </p>
          </div>
        </header>

        {/* Form Surface */}
        <main className="flex-1 flex flex-col pb-6">
          <section className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-5 flex flex-col gap-5">
            {notice}

            {error && (
              <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6] dark:bg-red-950/40 px-3 py-2.5 text-[13px] text-[#93000A] dark:text-[#FFDAD6] rounded-none">
                {error}
              </div>
            )}

            {CLASS_GROUPS.map((group) => (
              <div key={group.section} className="flex flex-col gap-2">
                <p className={LABEL_CLS}>{group.section}</p>
                <div className="flex flex-col gap-1.5">
                  {group.classes.map((cls) => {
                    const isSelected = Boolean(classes.find((c) => c.name === cls));
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => toggle({ name: cls, level: group.level })}
                        className={`w-full flex items-center gap-3 p-3 rounded-none border transition-colors duration-100 ease-out text-left ${
                          isSelected
                            ? "border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23]"
                            : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]"
                        }`}
                      >
                        <div
                          className={`h-5 w-5 rounded-none border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "bg-[#0A52D4] border-[#0A52D4] text-white"
                              : "border-[#737686] dark:border-[#8D90A0] bg-[#F3F3FE] dark:bg-[#191B23]"
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </div>
                        <span className="text-[14px] font-medium text-[#191B23] dark:text-[#E1E2ED]">
                          {cls}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => onNext(classes)}
                className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Create selected classes ({classes.length})</span>
                    <Icon name="arrow_forward" style={{ fontSize: "18px" }} />
                  </>
                )}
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
          </section>
        </main>
      </div>
    </div>
  );
}
