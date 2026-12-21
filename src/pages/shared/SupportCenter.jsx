import { useState, useRef, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { useSubscription } from "@/hooks/useSubscription";
import { uploadSchoolFileToR2, useR2Url } from "@/lib/r2Client";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import { cn } from "@/lib/utils";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const WHATSAPP_NUMBER = "2349120363518";
const SUPPORT_EMAIL = "support@sqoolpilot.com";
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const CATEGORIES = [
  { key: "complaint", label: "Complaint", icon: "report_problem", hint: "Service or experience issue" },
  { key: "bug", label: "Bug Report", icon: "bug_report", hint: "Something isn't working right" },
  { key: "billing", label: "Billing", icon: "credit_card", hint: "Subscription or payments" },
  { key: "account_access", label: "Account & Login", icon: "lock_person", hint: "Access or permissions" },
  { key: "feature_request", label: "Feature Idea", icon: "lightbulb", hint: "Suggest an improvement" },
  { key: "other", label: "Other", icon: "help_outline", hint: "General question" },
];

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));

const STATUS_META = {
  open: {
    label: "Open",
    cls: "bg-[#EEF3FF] text-[#0A52D4] border-[#BFD4FF] dark:bg-[#0A52D4]/20 dark:text-[#93B4FF] dark:border-[#0A52D4]/40",
  },
  in_progress: {
    label: "In Progress",
    cls: "bg-[#FFF7E6] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
  },
  resolved: {
    label: "Resolved",
    cls: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
  },
  closed: {
    label: "Closed",
    cls: "bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB] dark:bg-[#252834] dark:text-[#9CA3AF] dark:border-[#3A3E4E]",
  },
};

function formatDateTime(value) {
  if (!value) return "—";
  try {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return "—";
    return format(dt, "dd MMM yyyy · HH:mm");
  } catch {
    return "—";
  }
}

function getCompactDeviceInfo() {
  if (typeof navigator === "undefined" || typeof window === "undefined") return "";
  const ua = navigator.userAgent || "";
  const width = window.innerWidth;
  const height = window.innerHeight;
  const platform = /iPhone|iPad|iPod/i.test(ua)
    ? "iOS"
    : /Android/i.test(ua)
      ? "Android"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac/i.test(ua)
          ? "macOS"
          : "Web";
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua)
      ? "Chrome"
      : /Safari\//i.test(ua)
        ? "Safari"
        : /Firefox\//i.test(ua)
          ? "Firefox"
          : "Browser";
  return `${platform} · ${browser} · ${width}x${height}`;
}

function TicketAttachmentLink({ fileKey }) {
  const url = useR2Url(fileKey);
  if (!fileKey) return null;
  if (!url) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] text-[#5B5F70] dark:text-[#9CA3AF]">
        <Icon name="attach_file" className="h-3.5 w-3.5" />
        Loading attachment…
      </span>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] px-2.5 py-1 text-[11.5px] font-medium text-[#0A52D4] dark:text-[#7AA7FF] hover:bg-[#E7EFFD] dark:hover:bg-[#232736] transition-colors"
    >
      <Icon name="attach_file" className="h-3.5 w-3.5" />
      View attached screenshot
      <Icon name="open_in_new" className="h-3 w-3 opacity-75" />
    </a>
  );
}

export default function SupportCenter() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { context } = useAuthorization();
  const qc = useQueryClient();
  const fileInputRef = useRef(null);

  const schoolId = context?.school_id || "";
  const schoolName = context?.school_name || "";
  const userName = context?.display_name || "";
  const userEmail = context?.email || "";
  const userRole = context?.shell || "admin";

  const { subscription } = useSubscription(schoolId);
  const currentPlan = String(subscription?.current_plan || "basic").toLowerCase();
  const isPriorityPlan =
    subscription?.subscription_status !== "trial" && (currentPlan === "pro" || currentPlan === "max");

  const [activeTab, setActiveTab] = useState("submit");
  const [category, setCategory] = useState("complaint");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    data: ticketsData,
    isLoading: ticketsLoading,
    refetch: refetchTickets,
    isFetching: ticketsFetching,
  } = useQuery({
    queryKey: ["my-support-tickets"],
    queryFn: async () => {
      const res = await base44.functions.invoke("supportTicket", { action: "list_mine" });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      return data?.tickets || [];
    },
    staleTime: 60 * 1000,
  });

  const tickets = ticketsData || [];
  const openCount = useMemo(
    () => tickets.filter((t) => t.status === "open" || t.status === "in_progress").length,
    [tickets]
  );

  const whatsappUrl = useMemo(() => {
    const planLabel =
      subscription?.subscription_status === "trial"
        ? "Trial"
        : currentPlan.toUpperCase();
    const lines = [
      "Hello Sqool Pilot Support,",
      schoolName ? `School: ${schoolName} (${planLabel})` : "",
      userName || userEmail ? `User: ${userName || userEmail}${userEmail ? ` (${userEmail})` : ""}` : "",
      `Portal: ${userRole}`,
      "",
      "I need help with: ",
    ].filter(Boolean);
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  }, [schoolName, userName, userEmail, userRole, currentPlan, subscription?.subscription_status]);

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("File is too large. Maximum size is 8 MB.");
      e.target.value = "";
      return;
    }
    const okType = file.type.startsWith("image/") || file.type === "application/pdf";
    if (!okType) {
      toast.error("Please attach an image (PNG, JPG, WebP) or PDF.");
      e.target.value = "";
      return;
    }
    setAttachmentFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (cleanSubject.length < 3) {
      toast.error("Please enter a short subject (at least 3 characters).");
      return;
    }
    if (cleanMessage.length < 8) {
      toast.error("Please describe your issue or feedback in a bit more detail.");
      return;
    }

    setSubmitting(true);
    try {
      let screenshotUrl = "";
      if (attachmentFile && schoolId) {
        const uploaded = await uploadSchoolFileToR2({
          file: attachmentFile,
          schoolId,
          category: "support",
        });
        screenshotUrl = uploaded.file_url || uploaded.key || "";
      }

      const res = await base44.functions.invoke("supportTicket", {
        action: "create",
        category,
        subject: cleanSubject,
        message: cleanMessage,
        screenshot_url: screenshotUrl || undefined,
        school_id: schoolId || undefined,
        school_name: schoolName || undefined,
        page_url: typeof window !== "undefined" ? window.location.pathname : "",
        device_info: getCompactDeviceInfo(),
      });

      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);

      const ticketNum = data?.ticket?.ticket_number || "";
      toast.success(
        ticketNum
          ? `Support request ${ticketNum} submitted. We'll respond shortly.`
          : "Support request submitted. We'll respond shortly."
      );

      setSubject("");
      setMessage("");
      setAttachmentFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await qc.invalidateQueries({ queryKey: ["my-support-tickets"] });
      setActiveTab("tickets");
    } catch (err) {
      toast.error(err?.message || "Could not submit your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={FONT_BODY}
      className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#ECEEF6] pb-24 lg:pb-12"
    >
      {/* Solid Royal Blue Stitch Header */}
      <header
        className="bg-[#0A52D4] text-white border-b border-[#0844B3]"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              {outletCtx.toggleSidebar && (
                <button
                  type="button"
                  onClick={() => outletCtx.toggleSidebar?.()}
                  aria-label="Open menu"
                  className="lg:hidden h-9 w-9 border border-white/25 bg-white/10 hover:bg-white/20 flex items-center justify-center rounded-none shrink-0 transition-colors"
                >
                  <Icon name="menu" className="h-5 w-5 text-white" />
                </button>
              )}
              <div className="min-w-0">
                <p
                  style={FONT_MONO}
                  className="text-[10.5px] uppercase tracking-[0.12em] text-white/75 truncate"
                >
                  {schoolName ? `${schoolName} · Support` : "Sqool Pilot Support"}
                </p>
              </div>
            </div>

            {isPriorityPlan && (
              <span
                style={FONT_MONO}
                className="inline-flex items-center gap-1.5 border border-white/30 bg-white/15 px-2.5 py-1 text-[10px] uppercase tracking-[0.1em] text-white shrink-0"
              >
                <Icon name="bolt" className="h-3.5 w-3.5" />
                Priority Support
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1
                style={FONT_HEADLINE}
                className="text-[24px] sm:text-[28px] font-bold leading-tight tracking-[-0.02em]"
              >
                Help & Support
              </h1>
              <p className="mt-1 text-[13.5px] text-white/85 max-w-xl">
                Report a problem, submit a complaint, or share feedback directly with the Sqool Pilot team.
              </p>
            </div>

            {/* Sharp Tab Switcher */}
            <div className="inline-flex border border-white/30 bg-white/10 p-0.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setActiveTab("submit")}
                className={cn(
                  "px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors rounded-none",
                  activeTab === "submit"
                    ? "bg-white text-[#0A52D4]"
                    : "text-white/90 hover:bg-white/10"
                )}
              >
                New Request
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("tickets")}
                className={cn(
                  "px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors rounded-none inline-flex items-center gap-1.5",
                  activeTab === "tickets"
                    ? "bg-white text-[#0A52D4]"
                    : "text-white/90 hover:bg-white/10"
                )}
              >
                My Tickets
                <span
                  style={FONT_MONO}
                  className={cn(
                    "px-1.5 py-0.5 text-[10.5px] leading-none",
                    activeTab === "tickets"
                      ? "bg-[#0A52D4]/12 text-[#0A52D4]"
                      : "bg-white/20 text-white"
                  )}
                >
                  {tickets.length}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Quick Contact Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-4 hover:border-[#0A52D4] dark:hover:border-[#5D94FF] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 bg-[#ECFDF5] dark:bg-emerald-950/50 border border-[#A7F3D0] dark:border-emerald-800/60 text-[#047857] dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Icon name="chat" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-[13.5px] font-semibold text-[#191B23] dark:text-white">
                    WhatsApp Support
                  </p>
                  {isPriorityPlan && (
                    <span
                      style={FONT_MONO}
                      className="bg-[#0A52D4] text-white px-1.5 py-0.5 text-[9.5px] uppercase tracking-[0.08em]"
                    >
                      Priority
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#5B5F70] dark:text-[#A3A8BD] truncate">
                  Chat directly with our support desk
                </p>
              </div>
            </div>
            <Icon
              name="arrow_forward"
              className="h-4 w-4 text-[#5B5F70] group-hover:text-[#0A52D4] dark:text-[#9CA3AF] shrink-0 transition-colors"
            />
          </a>

          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
              `[Sqool Pilot Support] ${schoolName || "Help Request"}`
            )}`}
            className="group flex items-center justify-between gap-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-4 hover:border-[#0A52D4] dark:hover:border-[#5D94FF] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 bg-[#EEF3FF] dark:bg-[#0A52D4]/20 border border-[#BFD4FF] dark:border-[#0A52D4]/40 text-[#0A52D4] dark:text-[#93B4FF] flex items-center justify-center shrink-0">
                <Icon name="mail" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#191B23] dark:text-white">
                  Email Support
                </p>
                <p className="text-[12px] text-[#5B5F70] dark:text-[#A3A8BD] truncate">
                  {SUPPORT_EMAIL}
                </p>
              </div>
            </div>
            <Icon
              name="arrow_forward"
              className="h-4 w-4 text-[#5B5F70] group-hover:text-[#0A52D4] dark:text-[#9CA3AF] shrink-0 transition-colors"
            />
          </a>
        </section>

        {/* Tab 1: Submit Request Form */}
        {activeTab === "submit" && (
          <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
            <div className="border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
              <div>
                <p
                  style={FONT_MONO}
                  className="text-[10.5px] uppercase tracking-[0.12em] text-[#5B5F70] dark:text-[#A3A8BD]"
                >
                  New Ticket
                </p>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[18px] font-bold text-[#191B23] dark:text-white mt-0.5"
                >
                  Send Feedback or Report an Issue
                </h2>
              </div>
              {openCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("tickets")}
                  className="text-[12px] font-semibold text-[#0A52D4] dark:text-[#7AA7FF] hover:underline shrink-0"
                >
                  {openCount} open ticket{openCount === 1 ? "" : "s"} →
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5">
              {/* Category Grid */}
              <div>
                <label
                  style={FONT_MONO}
                  className="block text-[11px] uppercase tracking-[0.1em] text-[#5B5F70] dark:text-[#A3A8BD] mb-2"
                >
                  What is this about? *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CATEGORIES.map((cat) => {
                    const active = category === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setCategory(cat.key)}
                        className={cn(
                          "text-left border p-3 rounded-none transition-colors flex items-start gap-2.5",
                          active
                            ? "border-[#0A52D4] bg-[#EEF3FF] dark:bg-[#0A52D4]/20 dark:border-[#5D94FF]"
                            : "border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC]/60 dark:bg-[#191B23] hover:border-[#0A52D4]/60"
                        )}
                      >
                        <Icon
                          name={cat.icon}
                          className={cn(
                            "h-4 w-4 mt-0.5 shrink-0",
                            active ? "text-[#0A52D4] dark:text-[#7AA7FF]" : "text-[#5B5F70] dark:text-[#9CA3AF]"
                          )}
                        />
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "text-[12.5px] font-semibold leading-tight",
                              active ? "text-[#0A52D4] dark:text-white" : "text-[#191B23] dark:text-[#ECEEF6]"
                            )}
                          >
                            {cat.label}
                          </p>
                          <p className="text-[11px] text-[#5B5F70] dark:text-[#9CA3AF] mt-0.5 leading-snug">
                            {cat.hint}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subject */}
              <div>
                <label
                  htmlFor="support-subject"
                  style={FONT_MONO}
                  className="block text-[11px] uppercase tracking-[0.1em] text-[#5B5F70] dark:text-[#A3A8BD] mb-1.5"
                >
                  Subject *
                </label>
                <input
                  id="support-subject"
                  type="text"
                  maxLength={180}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Unable to export term report card PDF"
                  className="w-full h-11 px-3.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[14px] text-[#191B23] dark:text-white placeholder:text-[#787C8F] rounded-none focus:outline-none focus:border-[#0A52D4]"
                  required
                />
              </div>

              {/* Message */}
              <div>
                <label
                  htmlFor="support-message"
                  style={FONT_MONO}
                  className="block text-[11px] uppercase tracking-[0.1em] text-[#5B5F70] dark:text-[#A3A8BD] mb-1.5"
                >
                  Details *
                </label>
                <textarea
                  id="support-message"
                  rows={5}
                  maxLength={4000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us what happened, which page you were on, and any steps that help us resolve it quickly..."
                  className="w-full p-3.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[14px] text-[#191B23] dark:text-white placeholder:text-[#787C8F] rounded-none focus:outline-none focus:border-[#0A52D4] resize-y"
                  required
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#5B5F70] dark:text-[#9CA3AF]">
                  <span>Your school name and device details are attached automatically.</span>
                  <span style={FONT_MONO}>{message.length}/4000</span>
                </div>
              </div>

              {/* Optional Screenshot Attachment (Cloudflare R2) */}
              {schoolId && (
                <div>
                  <label
                    style={FONT_MONO}
                    className="block text-[11px] uppercase tracking-[0.1em] text-[#5B5F70] dark:text-[#A3A8BD] mb-1.5"
                  >
                    Attach Screenshot (Optional)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFilePick}
                    className="hidden"
                  />
                  {attachmentFile ? (
                    <div className="flex items-center justify-between gap-3 border border-[#0A52D4]/40 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon name="attach_file" className="h-4 w-4 text-[#0A52D4] dark:text-[#7AA7FF] shrink-0" />
                        <span className="text-[13px] font-medium text-[#191B23] dark:text-white truncate">
                          {attachmentFile.name}
                        </span>
                        <span style={FONT_MONO} className="text-[11px] text-[#5B5F70] dark:text-[#A3A8BD] shrink-0">
                          {(attachmentFile.size / 1024).toFixed(0)} KB
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachmentFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="text-[12px] font-semibold text-red-600 dark:text-red-400 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full sm:w-auto inline-flex items-center gap-2 border border-dashed border-[#9BA0B8] dark:border-[#4A4E60] bg-[#F4F7FC] dark:bg-[#191B23] px-4 py-2.5 text-[13px] font-medium text-[#191B23] dark:text-[#ECEEF6] hover:border-[#0A52D4] hover:text-[#0A52D4] transition-colors rounded-none"
                    >
                      <Icon name="add_photo_alternate" className="h-4 w-4" />
                      Upload screenshot or PDF (max 8 MB)
                    </button>
                  )}
                </div>
              )}

              {/* Submit Footer */}
              <div className="pt-2 border-t border-[#E3E6F0] dark:border-[#2E313E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[12px] text-[#5B5F70] dark:text-[#A3A8BD]">
                  Replies appear in <span className="font-semibold text-[#191B23] dark:text-white">My Tickets</span> and are also sent to your email &amp; alerts.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-11 px-6 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-60 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 rounded-none transition-colors shrink-0"
                >
                  <Icon name={submitting ? "hourglass_top" : "send"} className="h-4 w-4" />
                  {submitting ? "Submitting…" : "Submit Request"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Tab 2: My Tickets */}
        {activeTab === "tickets" && (
          <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
            <div className="border-b border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
              <div>
                <p
                  style={FONT_MONO}
                  className="text-[10.5px] uppercase tracking-[0.12em] text-[#5B5F70] dark:text-[#A3A8BD]"
                >
                  Request History
                </p>
                <h2
                  style={FONT_HEADLINE}
                  className="text-[18px] font-bold text-[#191B23] dark:text-white mt-0.5"
                >
                  My Support Tickets
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => refetchTickets()}
                  disabled={ticketsFetching}
                  className="h-9 px-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#191B23] text-[12px] font-semibold text-[#191B23] dark:text-[#ECEEF6] hover:border-[#0A52D4] inline-flex items-center gap-1.5 rounded-none"
                >
                  <Icon name="refresh" className={cn("h-4 w-4", ticketsFetching && "animate-spin")} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("submit")}
                  className="h-9 px-3.5 bg-[#0A52D4] hover:bg-[#0844B3] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
                >
                  <Icon name="add" className="h-4 w-4" />
                  New
                </button>
              </div>
            </div>

            {ticketsLoading ? (
              <div className="divide-y divide-[#E3E6F0] dark:divide-[#2E313E]">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="p-5 space-y-2 animate-pulse">
                    <div className="h-4 w-40 bg-[#E7EAF3] dark:bg-[#2A2D39]" />
                    <div className="h-4 w-2/3 bg-[#E7EAF3] dark:bg-[#2A2D39]" />
                    <div className="h-3 w-full bg-[#F0F2F8] dark:bg-[#242733]" />
                  </div>
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <div className="h-12 w-12 mx-auto bg-[#EEF3FF] dark:bg-[#0A52D4]/20 text-[#0A52D4] dark:text-[#7AA7FF] flex items-center justify-center mb-3">
                  <Icon name="support_agent" className="h-6 w-6" />
                </div>
                <p className="text-[15px] font-semibold text-[#191B23] dark:text-white">
                  No support tickets yet
                </p>
                <p className="mt-1 text-[13px] text-[#5B5F70] dark:text-[#A3A8BD] max-w-sm mx-auto">
                  Need help with something or have feedback for Sqool Pilot? Submit your first request and track replies right here.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("submit")}
                  className="mt-4 h-10 px-5 bg-[#0A52D4] hover:bg-[#0844B3] text-white text-[13px] font-semibold inline-flex items-center gap-2 rounded-none"
                >
                  <Icon name="edit_square" className="h-4 w-4" />
                  Submit a Request
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E3E6F0] dark:divide-[#2E313E]">
                {tickets.map((t) => {
                  const st = STATUS_META[t.status] || STATUS_META.open;
                  return (
                    <article key={t.id} className="p-4 sm:p-6 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            style={FONT_MONO}
                            className="text-[12px] font-semibold text-[#0A52D4] dark:text-[#7AA7FF]"
                          >
                            {t.ticket_number || "SQP"}
                          </span>
                          <span className={cn("border px-2 py-0.5 text-[11px] font-semibold", st.cls)}>
                            {st.label}
                          </span>
                          <span
                            style={FONT_MONO}
                            className="border border-[#C3C6D7] dark:border-[#434654] px-2 py-0.5 text-[10.5px] uppercase tracking-[0.06em] text-[#5B5F70] dark:text-[#A3A8BD]"
                          >
                            {CATEGORY_LABELS[t.category] || t.category}
                          </span>
                        </div>
                        <span
                          style={FONT_MONO}
                          className="text-[11px] text-[#5B5F70] dark:text-[#9CA3AF]"
                        >
                          {formatDateTime(t.created_date)}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-[15px] font-bold text-[#191B23] dark:text-white">
                          {t.subject}
                        </h3>
                        <p className="mt-1 text-[13.5px] text-[#3B3F4E] dark:text-[#C7CBD9] whitespace-pre-line leading-relaxed">
                          {t.message}
                        </p>
                      </div>

                      {t.screenshot_url && (
                        <div>
                          <TicketAttachmentLink fileKey={t.screenshot_url} />
                        </div>
                      )}

                      {t.admin_reply && (
                        <div className="border-l-4 border-[#0A52D4] bg-[#F4F7FC] dark:bg-[#191B23] p-3.5 space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <p
                              style={FONT_MONO}
                              className="text-[10.5px] uppercase tracking-[0.1em] font-semibold text-[#0A52D4] dark:text-[#7AA7FF]"
                            >
                              Sqool Pilot Support Reply
                            </p>
                            {t.replied_at && (
                              <span
                                style={FONT_MONO}
                                className="text-[10.5px] text-[#5B5F70] dark:text-[#9CA3AF]"
                              >
                                {formatDateTime(t.replied_at)}
                              </span>
                            )}
                          </div>
                          <p className="text-[13.5px] text-[#191B23] dark:text-[#ECEEF6] whitespace-pre-line leading-relaxed">
                            {t.admin_reply}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
