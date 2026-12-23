import { useState, useEffect, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { PLANS } from "@/lib/subscriptionConfig";
import {
  buildReferralLink,
  buildReferralWhatsAppUrl,
  generateReferralCode,
} from "@/lib/referral";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { toast } from "sonner";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function formatReferralDate(dateStr) {
  if (!dateStr) return null;
  try {
    const parsed = dateStr.length <= 10 ? parseISO(dateStr) : new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    return format(parsed, "MMM d, yyyy");
  } catch {
    return null;
  }
}

function getReferralDays(referral) {
  if (Number(referral?.reward_days_earned) > 0) {
    return Math.round(Number(referral.reward_days_earned));
  }
  if (Number(referral?.free_months_earned) > 0) {
    return Math.round(Number(referral.free_months_earned) * 30);
  }
  return referral?.reward_status === "applied" || referral?.reward_status === "approved" ? 30 : 0;
}

function formatRewardDays(days) {
  const d = Math.max(0, Math.round(Number(days) || 0));
  if (d === 0) return "0 days";
  const months = Math.floor(d / 30);
  const rem = d % 30;
  if (months > 0 && rem > 0) return `${months} mo ${rem}d`;
  if (months > 0) return `${months} mo`;
  return d === 1 ? "1 day" : `${d} days`;
}

function isReferralEarned(referral) {
  return (
    referral?.reward_status === "applied" ||
    referral?.reward_status === "approved" ||
    referral?.status === "successful"
  );
}

function isReferralPending(referral) {
  if (isReferralEarned(referral) || referral?.status === "rejected") return false;
  return referral?.status === "pending" || referral?.reward_status === "pending";
}

export default function ReferASchool() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { school, loading: schoolLoading } = useSchoolContext();
  const { currentPlan } = useSubscription(school?.id);

  const [copiedTarget, setCopiedTarget] = useState(null);
  const [ensuringCode, setEnsuringCode] = useState(false);
  const [localCode, setLocalCode] = useState("");
  const [filter, setFilter] = useState("all");

  // Ensure the school has a referral code
  useEffect(() => {
    const ensureCode = async () => {
      if (!school?.id || school.referral_code || localCode) return;
      setEnsuringCode(true);
      try {
        let code = generateReferralCode();
        let existing = await base44.entities.School.filter({ referral_code: code });
        while ((existing?.items || existing || []).length > 0) {
          code = generateReferralCode();
          existing = await base44.entities.School.filter({ referral_code: code });
        }
        await base44.entities.School.update(school.id, { referral_code: code });
        setLocalCode(code);
      } catch {
        // Non-critical
      }
      setEnsuringCode(false);
    };
    ensureCode();
  }, [school?.id, school?.referral_code, localCode]);

  const referralCode = school?.referral_code || localCode || "";
  const referralLink = referralCode ? buildReferralLink(referralCode) : "";

  const {
    data: referrals = [],
    isLoading: referralsLoading,
    isError: referralsError,
    refetch: refetchReferrals,
  } = useQuery({
    queryKey: ["school-referrals", school?.id],
    queryFn: async () => {
      if (!school?.id) return [];
      const res = await base44.entities.Referral.filter(
        { referrer_school_id: school.id },
        { sort: "-created_date", limit: 200 }
      );
      return res?.items || res || [];
    },
    enabled: !!school?.id,
  });

  const stats = useMemo(() => {
    const activeCount = referrals.filter(isReferralEarned).length;
    const pendingCount = referrals.filter(isReferralPending).length;
    const appliedDays = referrals.reduce(
      (sum, r) => (r.reward_status === "applied" ? sum + getReferralDays(r) : sum),
      0
    );
    const bankedDays = referrals.reduce(
      (sum, r) => (r.reward_status === "approved" ? sum + getReferralDays(r) : sum),
      0
    );
    return {
      total: referrals.length,
      activeCount,
      pendingCount,
      appliedDays,
      bankedDays,
      totalDays: appliedDays + bankedDays,
    };
  }, [referrals]);

  const filteredReferrals = useMemo(() => {
    if (filter === "earned") return referrals.filter(isReferralEarned);
    if (filter === "pending") return referrals.filter(isReferralPending);
    return referrals;
  }, [referrals, filter]);

  const handleCopy = async (text, target) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      toast.success(target === "code" ? "Referral code copied" : "Referral link copied");
      setTimeout(() => {
        setCopiedTarget((prev) => (prev === target ? null : prev));
      }, 2000);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const handleWhatsAppShare = () => {
    if (!referralLink) return;
    const url = buildReferralWhatsAppUrl(referralLink, school?.name);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (schoolLoading || ensuringCode) {
    return <PageSkeleton variant="band" rows={4} label="Loading referrals" />;
  }

  const activePlanName = PLANS[currentPlan]?.name || "current plan";

  return (
    <div
      style={FONT_BODY}
      className="min-h-screen w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col"
    >
      {/* Top Royal Blue Administrative Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5 shrink-0"
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)",
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
              {school?.name || "SQOOL PILOT"}
            </span>
            <span className="text-[14px] leading-[20px] font-normal text-white/95 truncate">
              Administration
            </span>
          </div>
          <button
            type="button"
            onClick={() => outletCtx.toggleSidebar?.()}
            aria-label="Open admin menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors shrink-0"
          >
            <Icon name="menu" style={{ fontSize: "20px" }} />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90">
            Earn up to 1 free month per referred school
          </span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[32px] leading-[34px] lg:leading-[38px] tracking-[-0.25px] font-bold text-white"
          >
            School referrals
          </h1>
        </div>
      </header>

      <main className="flex-1 flex flex-col gap-3 pb-10 lg:px-6 lg:pt-5 max-w-4xl w-full lg:mx-auto">
        {/* Section 1: Referral Stats Summary */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            REFERRAL REWARDS
          </span>

          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1 rounded-none">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                TOTAL REFERRALS
              </span>
              <span
                style={FONT_HEADLINE}
                className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
              >
                {stats.total}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                {stats.activeCount} active · {stats.pendingCount} pending
              </span>
            </div>

            <div className="border border-[#15803D]/40 bg-[#DCFCE7]/30 dark:bg-emerald-950/30 p-3 flex flex-col gap-1 rounded-none">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#14532D] dark:text-emerald-200">
                FREE TIME EARNED
              </span>
              <span
                style={FONT_HEADLINE}
                className="text-[24px] leading-[30px] tracking-[-0.25px] font-bold text-[#15803D] dark:text-emerald-400 tabular-nums"
              >
                {formatRewardDays(stats.totalDays)}
              </span>
              <span className="text-[12px] leading-[16px] text-[#14532D] dark:text-emerald-200/90 truncate">
                {stats.bankedDays > 0
                  ? `${formatRewardDays(stats.bankedDays)} banked · applies on paid plan`
                  : `Applied to ${activePlanName}`}
              </span>
            </div>
          </div>
        </section>

        {/* Section 2: Copy Referral Code & Link */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3.5">
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            SHARE YOUR INVITE
          </span>

          {/* Referral Code */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              REFERRAL CODE
            </span>
            <div className="flex items-stretch border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none">
              <div className="flex-1 px-3 py-2 flex items-center min-w-0">
                <span
                  style={FONT_MONO}
                  className="text-[13px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tracking-wider select-all truncate"
                >
                  {referralCode || "Generating…"}
                </span>
              </div>
              <button
                type="button"
                disabled={!referralCode}
                onClick={() => handleCopy(referralCode, "code")}
                className="px-3 border-l border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#003CA4] dark:text-[#B4C5FF] font-semibold text-[14px] leading-[18px] inline-flex items-center gap-1.5 hover:bg-[#DBE1FF]/40 dark:hover:bg-[#334477]/40 transition-colors duration-100 rounded-none shrink-0 disabled:opacity-50"
              >
                <Icon
                  name={copiedTarget === "code" ? "check" : "content_copy"}
                  style={{ fontSize: "16px" }}
                />
                <span>{copiedTarget === "code" ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          {/* Referral Link */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              REFERRAL LINK
            </span>
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 rounded-none">
              <span
                style={FONT_MONO}
                className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED] break-all select-all"
              >
                {referralLink || "Preparing referral link…"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                disabled={!referralLink}
                onClick={() => handleCopy(referralLink, "link")}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white font-semibold text-[14px] leading-[18px] tracking-[0.1px] rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-50"
              >
                <Icon
                  name={copiedTarget === "link" ? "check" : "link"}
                  style={{ fontSize: "18px" }}
                />
                <span>{copiedTarget === "link" ? "Link copied" : "Copy referral link"}</span>
              </button>

              <button
                type="button"
                disabled={!referralLink}
                onClick={handleWhatsAppShare}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] font-semibold text-[14px] leading-[18px] tracking-[0.1px] rounded-none hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] transition-colors duration-100 disabled:opacity-50"
              >
                <Icon name="share" style={{ fontSize: "18px" }} />
                <span>Share on WhatsApp</span>
              </button>
            </div>
          </div>

          {/* How it works */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1 rounded-none">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] mb-0.5">
              HOW IT WORKS
            </span>
            <p className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED]">
              1. Share your code or link with another school admin.
            </p>
            <p className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED]">
              2. They subscribe to any monthly or annual plan.
            </p>
            <p className="text-[12px] leading-[16px] text-[#191B23] dark:text-[#E1E2ED]">
              3. You automatically receive 1 free month.
            </p>
          </div>
        </section>

        {/* Section 3: Referred Schools List */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
              REFERRED SCHOOLS ({referrals.length})
            </span>

            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] rounded-none">
              {[
                { id: "all", label: "All" },
                { id: "earned", label: "Earned" },
                { id: "pending", label: "Pending" },
              ].map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-2.5 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none transition-colors ${
                      active
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {referralsLoading ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="p-3 animate-pulse flex items-center justify-between gap-3">
                  <div className="space-y-1.5 flex-1">
                    <div className="h-4 bg-[#EDEDF8] dark:bg-[#282A32] w-40" />
                    <div className="h-3 bg-[#EDEDF8] dark:bg-[#282A32] w-28" />
                  </div>
                  <div className="h-6 bg-[#EDEDF8] dark:bg-[#282A32] w-14" />
                </div>
              ))}
            </div>
          ) : referralsError ? (
            <div className="border border-[#BA1A1A]/40 bg-[#FFDAD6]/40 dark:bg-[#93000A]/30 p-4 flex items-center justify-between gap-3 rounded-none">
              <p className="text-[13px] text-[#93000A] dark:text-[#FFDAD6] font-medium">
                Could not load referred schools.
              </p>
              <button
                type="button"
                onClick={() => refetchReferrals()}
                className="px-3 py-1.5 border border-[#BA1A1A]/40 bg-white dark:bg-[#1D1F27] text-[#BA1A1A] dark:text-[#FFB4AB] text-[12px] font-semibold rounded-none hover:bg-[#FFDAD6]/40"
              >
                Retry
              </button>
            </div>
          ) : filteredReferrals.length === 0 ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-6 text-center rounded-none">
              <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                {filter === "all"
                  ? "No referred schools yet. Share your code or link above to earn free months."
                  : `No ${filter} referrals found.`}
              </p>
            </div>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654] rounded-none">
              {filteredReferrals.map((r) => {
                const earned = isReferralEarned(r);
                const applied = r.reward_status === "applied";
                const banked = r.reward_status === "approved";
                const underReview = r.status === "successful" && r.reward_status === "pending";
                const rejected = r.status === "rejected" || r.reward_status === "rejected";
                const days = getReferralDays(r);
                const badgeText = days === 30 ? "+1 mo" : `+${days}d`;
                const dateLabel = earned
                  ? formatReferralDate(r.date_converted || r.date_referred || r.created_date)
                  : formatReferralDate(r.date_referred || r.created_date);
                const datePrefix = earned ? "Joined" : "Invited";
                const planOrTier = banked
                  ? "Applies on paid plan"
                  : underReview
                    ? "Reward under review"
                    : r.referred_plan
                      ? `${String(r.referred_plan).charAt(0).toUpperCase() + String(r.referred_plan).slice(1)} plan`
                      : r.plan_name ||
                        r.billing_cycle ||
                        (earned ? "Subscribed" : rejected ? "Declined" : "Trial");

                return (
                  <div
                    key={r.id}
                    className="p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p
                        style={FONT_HEADLINE}
                        className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                      >
                        {r.referred_school_name || "Invited School"}
                      </p>
                      <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-0.5 truncate">
                        {dateLabel ? `${datePrefix} ${dateLabel} · ` : ""}
                        {planOrTier}
                      </p>
                    </div>

                    {applied ? (
                      <span
                        style={FONT_MONO}
                        className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/70 dark:text-emerald-200 text-[11px] leading-[14px] font-semibold rounded-none shrink-0"
                      >
                        {badgeText}
                      </span>
                    ) : banked ? (
                      <span
                        style={FONT_MONO}
                        className="px-2 py-1 bg-[#DBE1FF] text-[#003CA4] dark:bg-blue-950/70 dark:text-blue-200 text-[11px] leading-[14px] font-semibold rounded-none shrink-0"
                      >
                        Banked ({badgeText})
                      </span>
                    ) : rejected ? (
                      <span className="px-2 py-1 bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6] text-[11px] leading-[14px] font-semibold rounded-none shrink-0">
                        Rejected
                      </span>
                    ) : underReview ? (
                      <span className="px-2 py-1 bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/70 dark:text-amber-200 text-[11px] leading-[14px] font-semibold rounded-none shrink-0">
                        Under review
                      </span>
                    ) : (
                      <span className="px-2 py-1 bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/70 dark:text-amber-200 text-[11px] leading-[14px] font-semibold rounded-none shrink-0">
                        Pending
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
