import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { useSubscription } from "@/hooks/useSubscription";
import PageFeatureLocked from "@/components/subscription/PageFeatureLocked";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { openWhatsAppShare } from "@/lib/whatsappShare";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function formatNaira(amount) {
  const n = Math.round(Number(amount) || 0);
  return `₦${n.toLocaleString("en-NG")}`;
}

export default function ExecutiveBrief() {
  useStatusBarTint("#0A52D4");
  const { context } = useAuthorization();
  const { subscription, canUse, loading: subLoading, userRole } = useSubscription(context?.school_id);
  const canUseBrief = canUse("ownerExecutiveBrief");
  const canUseExtended = canUse("ownerExecutiveBriefExtended");
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const [days, setDays] = useState(7);
  const [recipientEmail, setRecipientEmail] = useState(context?.email || "");
  const [sending, setSending] = useState(false);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["owner-executive-brief", context?.school_id, days],
    enabled: !!context?.school_id && !subLoading && canUseBrief,
    queryFn: async () => {
      const res = await base44.functions.invoke("ownerBrief", {
        action: "generate",
        school_id: context.school_id,
        days,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      return payload.brief;
    },
  });

  const handleSendEmail = async () => {
    const email = (recipientEmail || context?.email || "").trim();
    if (!email || !email.includes("@")) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (
      !canUseExtended &&
      context?.email &&
      email.toLowerCase() !== String(context.email).trim().toLowerCase()
    ) {
      setUpgradeFeature("ownerExecutiveBriefExtended");
      return;
    }
    setSending(true);
    try {
      const res = await base44.functions.invoke("ownerBrief", {
        action: "send_brief",
        school_id: context.school_id,
        days,
        recipient_email: email,
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      toast.success(`Executive Brief emailed to ${payload.sent_to} and pushed to your device.`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to send brief.");
    } finally {
      setSending(false);
    }
  };

  const handleShareWhatsApp = () => {
    if (!data?.whatsapp_summary) return;
    openWhatsAppShare({ text: data.whatsapp_summary });
  };

  const handleCopySummary = async () => {
    if (!data?.whatsapp_summary) return;
    try {
      await navigator.clipboard.writeText(data.whatsapp_summary);
      toast.success("Executive brief copied to clipboard.");
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  if (subLoading || (canUseBrief && (isLoading || !data))) return <PageSkeleton />;

  if (!canUseBrief) {
    return (
      <PageFeatureLocked
        featureKey="ownerExecutiveBrief"
        subscription={subscription}
        userRole={userRole}
        title="Owner's Weekly Executive Brief"
        description="Get a weekly proprietor pulse of fee collections, attendance %, class leaderboard, and pending approvals — ready to share on WhatsApp or email."
      />
    );
  }

  const {
    period,
    population,
    student_attendance: stuAtt,
    staff_attendance: staffAtt,
    finance,
    action_queue: queue,
    cbt,
    ai_wallet: aiWallet,
  } = data;

  return (
    <div style={FONT_BODY} className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] pb-24">
      {/* Royal Blue Header Band */}
      <div className="bg-[#0A52D4] text-white px-4 sm:px-6 pt-5 pb-6 border-b border-[#0842AE]">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.8px] uppercase font-semibold text-white/75 mb-1">
              Proprietor & Director Summary · {period.since_date} to {period.to_date}
            </p>
            <h1 style={FONT_HEADLINE} className="text-[24px] sm:text-[28px] font-bold leading-tight">
              Owner&apos;s {period.label} Executive Brief
            </h1>
            <p className="text-[13px] text-white/80 mt-1 max-w-xl">
              One-page pulse of cashflow, attendance, class leaderboard, and pending approvals — ready to share on WhatsApp or email.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Switcher */}
            <div className="inline-flex border border-white/30 bg-white/10">
              {[
                { val: 7, label: "7 Days" },
                { val: 14, label: "14 Days" },
                { val: 30, label: "30 Days" },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => {
                    if (opt.val > 7 && !canUseExtended) {
                      setUpgradeFeature("ownerExecutiveBriefExtended");
                      return;
                    }
                    setDays(opt.val);
                  }}
                  className={`px-3 py-2 text-[12px] font-semibold transition-colors ${
                    days === opt.val
                      ? "bg-white text-[#0A52D4]"
                      : "text-white hover:bg-white/15"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold bg-[#25D366] text-white hover:bg-[#1FB857] rounded-none"
            >
              <Icon name="share" style={{ fontSize: "16px" }} />
              WhatsApp Brief
            </button>

            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-none"
            >
              <Icon name="content_copy" style={{ fontSize: "15px" }} />
              Copy
            </button>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1 px-3 py-2 text-[12px] font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-none"
            >
              <Icon name="refresh" style={{ fontSize: "15px" }} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Top Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                Fees Collected ({days}d)
              </span>
              <Icon name="payments" style={{ fontSize: "18px" }} className="text-emerald-600" />
            </div>
            <div style={FONT_MONO} className="text-[22px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              {formatNaira(finance.period_collected)}
            </div>
            <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              {finance.period_payment_count} verified payment{finance.period_payment_count === 1 ? "" : "s"}
            </p>
          </div>

          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                Student Attendance
              </span>
              <Icon name="fact_check" style={{ fontSize: "18px" }} className="text-[#0A52D4] dark:text-[#B4C5FF]" />
            </div>
            <div style={FONT_MONO} className="text-[22px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              {stuAtt.rate_pct != null ? `${stuAtt.rate_pct}%` : "—"}
            </div>
            <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              {stuAtt.present + stuAtt.late} present · {stuAtt.absent} absent
            </p>
          </div>

          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                Staff Punctuality
              </span>
              <Icon name="schedule" style={{ fontSize: "18px" }} className="text-[#0A52D4] dark:text-[#B4C5FF]" />
            </div>
            <div style={FONT_MONO} className="text-[22px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              {staffAtt.punctuality_pct != null ? `${staffAtt.punctuality_pct}%` : "—"}
            </div>
            <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              {staffAtt.clock_ins} clock-ins · {staffAtt.late} late
            </p>
          </div>

          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                Pending Approvals
              </span>
              <Icon
                name="pending_actions"
                style={{ fontSize: "18px" }}
                className={queue.total_pending > 0 ? "text-amber-600" : "text-emerald-600"}
              />
            </div>
            <div style={FONT_MONO} className="text-[22px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              {queue.total_pending}
            </div>
            <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              {queue.total_pending === 0 ? "All queues clear" : "Items awaiting review"}
            </p>
          </div>
        </div>

        {/* Row 2: Term Financial Progress + Action Queue */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Term Financial Snapshot */}
          <div className="lg:col-span-2 bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                Fee Collection & Cashflow Health
              </h2>
              <Link
                to="/admin/fee-records"
                className="text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
              >
                Open Fee Records →
              </Link>
            </div>

            <div>
              <div className="flex items-center justify-between text-[13px] mb-1.5">
                <span className="text-[#434654] dark:text-[#C3C6D7]">Term Collection Rate</span>
                <span style={FONT_MONO} className="font-bold text-[#0A52D4] dark:text-[#B4C5FF]">
                  {finance.collection_rate_pct != null ? `${finance.collection_rate_pct}%` : "0%"}
                </span>
              </div>
              <div className="w-full h-3 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654]">
                <div
                  className="h-full bg-[#0A52D4]"
                  style={{ width: `${Math.min(100, finance.collection_rate_pct || 0)}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7]/70 dark:border-[#434654] p-3">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Expected
                </div>
                <div style={FONT_MONO} className="text-[15px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-0.5">
                  {formatNaira(finance.term_expected)}
                </div>
              </div>
              <div className="bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7]/70 dark:border-[#434654] p-3">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Collected
                </div>
                <div style={FONT_MONO} className="text-[15px] font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {formatNaira(finance.term_collected)}
                </div>
              </div>
              <div className="bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7]/70 dark:border-[#434654] p-3">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Outstanding
                </div>
                <div style={FONT_MONO} className="text-[15px] font-bold text-red-600 dark:text-red-400 mt-0.5">
                  {formatNaira(finance.term_outstanding)}
                </div>
              </div>
              <div className="bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7]/70 dark:border-[#434654] p-3">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Overdue Records
                </div>
                <div style={FONT_MONO} className="text-[15px] font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                  {finance.overdue_count}
                </div>
              </div>
            </div>
          </div>

          {/* Pending Action Queue */}
          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-5 space-y-3">
            <h2 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              Needs Your Attention
            </h2>
            <div className="divide-y divide-[#C3C6D7]/60 dark:divide-[#434654]">
              {[
                {
                  label: "Payment Proofs",
                  count: queue.pending_payment_proofs,
                  to: "/admin/fee-records",
                  icon: "receipt_long",
                },
                {
                  label: "Parent Link Requests",
                  count: queue.pending_parent_links,
                  to: "/admin/parent-links",
                  icon: "link",
                },
                {
                  label: "New Admissions",
                  count: queue.pending_admissions,
                  to: "/admin/admissions",
                  icon: "how_to_reg",
                },
                {
                  label: "Staff Clock-In Reviews",
                  count: queue.pending_clock_approvals,
                  to: "/admin/teacher-attendance",
                  icon: "schedule",
                },
              ].map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  className="py-2.5 flex items-center justify-between gap-2 hover:bg-[#F3F3FE] dark:hover:bg-[#191B23] px-2 -mx-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon name={item.icon} style={{ fontSize: "18px" }} className="text-[#434654] dark:text-[#C3C6D7]" />
                    <span className="text-[13px] font-medium text-[#191B23] dark:text-[#E1E2ED]">{item.label}</span>
                  </div>
                  <span
                    style={FONT_MONO}
                    className={`px-2 py-0.5 text-[12px] font-bold ${
                      item.count > 0
                        ? "bg-amber-50 text-amber-700 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                        : "bg-[#F3F3FE] text-[#434654] dark:bg-[#191B23] dark:text-[#C3C6D7]"
                    }`}
                  >
                    {item.count}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2B: Primary vs. Secondary Campus Breakdown (Multi-level schools) */}
        {brief?.level_breakdown && (
          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-5 space-y-3">
            <h2 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              Primary vs. Secondary Campus Breakdown
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {[
                { key: "primary", label: "Primary Campus", icon: "school" },
                { key: "secondary", label: "Secondary Campus", icon: "workspace_premium" },
              ].map((lv) => {
                const stats = brief.level_breakdown[lv.key] || {};
                return (
                  <div
                    key={lv.key}
                    className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#0A52D4] dark:text-[#B4C5FF]">
                        <Icon name={lv.icon} style={{ fontSize: "17px" }} />
                        {lv.label}
                      </span>
                      <span style={FONT_MONO} className="text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                        {stats.classes || 0} classes · {stats.students || 0} students
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7]/70 dark:border-[#434654] p-2.5">
                        <div className="text-[10px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Attendance
                        </div>
                        <div style={FONT_MONO} className="text-[14px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-0.5">
                          {stats.attendance_pct != null ? `${stats.attendance_pct}%` : "—"}
                        </div>
                      </div>
                      <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7]/70 dark:border-[#434654] p-2.5">
                        <div className="text-[10px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Collected
                        </div>
                        <div style={FONT_MONO} className="text-[13px] font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                          {formatNaira(stats.term_collected || 0)}
                        </div>
                      </div>
                      <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7]/70 dark:border-[#434654] p-2.5">
                        <div className="text-[10px] uppercase font-semibold text-[#434654] dark:text-[#C3C6D7]">
                          Fee Rate
                        </div>
                        <div style={FONT_MONO} className="text-[14px] font-bold text-[#0A52D4] dark:text-[#B4C5FF] mt-0.5">
                          {stats.collection_rate_pct != null ? `${stats.collection_rate_pct}%` : "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Row 3: Class Attendance Leaderboard + Population/CBT/AI */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-5 space-y-4">
            <h2 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
              Class Attendance Leaderboard ({days}d)
            </h2>

            {stuAtt.top_classes.length === 0 ? (
              <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                No student attendance recorded in the last {days} days yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
                    Top Attendance
                  </p>
                  <div className="space-y-2">
                    {stuAtt.top_classes.map((c) => (
                      <div key={c.class_id} className="border border-[#C3C6D7]/70 dark:border-[#434654] p-2.5 bg-[#F3F3FE] dark:bg-[#191B23]">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-[#191B23] dark:text-[#E1E2ED]">{c.class_name}</span>
                          <span style={FONT_MONO} className="font-bold text-emerald-700 dark:text-emerald-400">
                            {c.attendance_pct}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-amber-700 dark:text-amber-400 mb-2">
                    Needs Follow-Up
                  </p>
                  <div className="space-y-2">
                    {stuAtt.bottom_classes.map((c) => (
                      <div key={c.class_id} className="border border-[#C3C6D7]/70 dark:border-[#434654] p-2.5 bg-[#F3F3FE] dark:bg-[#191B23]">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-[#191B23] dark:text-[#E1E2ED]">{c.class_name}</span>
                          <span style={FONT_MONO} className="font-bold text-amber-700 dark:text-amber-400">
                            {c.attendance_pct}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* School Pulse & Email Delivery */}
          <div className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h2 style={FONT_HEADLINE} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                School Pulse & Activity
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { label: "Active Students", value: population.students },
                  { label: "Active Staff", value: population.teachers },
                  { label: "New Admissions", value: population.new_admissions },
                  { label: "CBT Submissions", value: cbt.submissions_count },
                  { label: "CBT Avg Score", value: cbt.avg_percentage != null ? `${cbt.avg_percentage}%` : "—" },
                  { label: "AI Credits Left", value: aiWallet.available_credits ?? "—" },
                ].map((m) => (
                  <div key={m.label} className="border border-[#C3C6D7]/70 dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                      {m.label}
                    </div>
                    <div style={FONT_MONO} className="text-[16px] font-bold text-[#191B23] dark:text-[#E1E2ED] mt-0.5">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Email & Push Delivery Bar */}
            <div className="pt-3 border-t border-[#C3C6D7]/70 dark:border-[#434654] space-y-2">
              <label className="block text-[11px] uppercase tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7]">
                Email Executive Brief to Proprietor / Director
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="proprietor@school.com"
                  className="flex-1 min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                />
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSendEmail}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] font-semibold bg-[#0A52D4] text-white hover:bg-[#0842AE] disabled:opacity-50 rounded-none shrink-0"
                >
                  <Icon name="send" style={{ fontSize: "16px" }} />
                  {sending ? "Sending..." : "Email & Push Brief"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <UpgradeModal
        open={!!upgradeFeature}
        onClose={() => setUpgradeFeature(null)}
        featureKey={upgradeFeature}
        currentPlan={subscription?.current_plan || "basic"}
        userRole={userRole}
      />
    </div>
  );
}
