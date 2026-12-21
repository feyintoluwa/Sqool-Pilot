import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useR2Url } from "@/lib/r2Client";
import PlatformPage from "@/components/platform/PlatformPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import Icon from "@/components/ui/icon";
import { cn } from "@/lib/utils";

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
    cls: "bg-muted text-muted-foreground border-border",
  },
};

const PRIORITY_META = {
  urgent: { label: "Urgent", cls: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60" },
  high: { label: "High", cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60" },
  normal: { label: "Normal", cls: "bg-muted/60 text-foreground border-border" },
  low: { label: "Low", cls: "bg-muted/40 text-muted-foreground border-border" },
};

const PLAN_BADGE = {
  max: "bg-[#0A52D4] text-white",
  pro: "bg-emerald-700 text-white",
  basic: "bg-slate-700 text-white",
  trial: "bg-amber-600 text-white",
  none: "bg-muted text-muted-foreground",
};

const CATEGORY_LABELS = {
  bug: "Bug Report",
  complaint: "Complaint",
  billing: "Billing",
  feature_request: "Feature Idea",
  account_access: "Account & Login",
  other: "Other",
};

function formatStamp(value) {
  if (!value) return "—";
  try {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return "—";
    return format(dt, "dd MMM yyyy, HH:mm");
  } catch {
    return "—";
  }
}

function AttachmentPreview({ fileKey }) {
  const url = useR2Url(fileKey);
  if (!fileKey) return null;
  if (!url) {
    return (
      <p className="text-[11.5px] text-muted-foreground">Loading attachment…</p>
    );
  }
  const isPdf = /\.pdf($|\?)/i.test(fileKey) || /\.pdf($|\?)/i.test(url);
  return (
    <div className="space-y-2">
      {!isPdf && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="block border border-border overflow-hidden bg-muted/30">
          <img
            src={url}
            alt="Support screenshot"
            className="max-h-56 w-auto object-contain mx-auto"
          />
        </a>
      )}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 border border-border bg-muted/40 px-2.5 py-1 text-[11.5px] font-medium text-[#0A52D4] dark:text-[#7AA7FF] hover:bg-muted"
      >
        <Icon name="open_in_new" className="h-3.5 w-3.5" />
        Open attachment in new tab
      </a>
    </div>
  );
}

export default function PlatformSupportInbox() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");

  const [selected, setSelected] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [nextStatus, setNextStatus] = useState("in_progress");
  const [nextPriority, setNextPriority] = useState("normal");
  const [saving, setSaving] = useState(false);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-support-tickets"],
    queryFn: async () => {
      const res = await base44.functions.invoke("supportTicket", { action: "list_all" });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);
      return payload;
    },
    staleTime: 30 * 1000,
  });

  const tickets = data?.tickets || [];
  const summary = data?.summary || { total: 0, open: 0, in_progress: 0, resolved: 0 };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (planFilter !== "all" && (t.plan_tier || "none") !== planFilter) return false;
      if (!q) return true;
      return (
        String(t.ticket_number || "").toLowerCase().includes(q) ||
        String(t.subject || "").toLowerCase().includes(q) ||
        String(t.message || "").toLowerCase().includes(q) ||
        String(t.school_name || "").toLowerCase().includes(q) ||
        String(t.user_name || "").toLowerCase().includes(q) ||
        String(t.user_email || "").toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter, categoryFilter, planFilter]);

  const openTicket = (ticket) => {
    setSelected(ticket);
    setReplyText(ticket.admin_reply || "");
    setNextStatus(ticket.status === "open" ? "in_progress" : ticket.status || "in_progress");
    setNextPriority(ticket.priority || "normal");
  };

  const handleSaveReply = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await base44.functions.invoke("supportTicket", {
        action: "reply",
        ticket_id: selected.id,
        status: nextStatus,
        priority: nextPriority,
        admin_reply: replyText.trim(),
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.error);

      toast.success(`Ticket ${selected.ticket_number} updated & user notified.`);
      setSelected(null);
      await qc.invalidateQueries({ queryKey: ["platform-support-tickets"] });
    } catch (err) {
      toast.error(err?.message || "Could not update ticket.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PlatformPage
      label="System"
      title="Support & Feedback Inbox"
      description="View complaints, bug reports, and feedback from school admins, teachers, and parents. Replies notify the user via email, in-app alert, and push."
      actions={
        <Button
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 rounded-none text-xs"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <Icon name="refresh" className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
          Refresh
        </Button>
      }
    >
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {[
          { label: "Total Tickets", value: summary.total, accent: "text-foreground" },
          { label: "Open", value: summary.open, accent: "text-[#0A52D4] dark:text-[#7AA7FF]" },
          { label: "In Progress", value: summary.in_progress, accent: "text-amber-600 dark:text-amber-400" },
          { label: "Resolved / Closed", value: summary.resolved, accent: "text-emerald-600 dark:text-emerald-400" },
        ].map((card) => (
          <div key={card.label} className="border border-border bg-card p-3.5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
              {card.label}
            </p>
            <p className={cn("mt-1 font-mono text-[24px] font-bold leading-none", card.accent)}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters & Table */}
      <div className="border border-border bg-card">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 border-b border-border p-3.5">
          <div className="relative sm:col-span-2">
            <Icon name="search" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket #, school, user or subject…"
              className="h-9 rounded-none pl-9 text-[13px]"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 rounded-none text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All statuses</SelectItem>
              <SelectItem value="open" className="text-xs">Open</SelectItem>
              <SelectItem value="in_progress" className="text-xs">In Progress</SelectItem>
              <SelectItem value="resolved" className="text-xs">Resolved</SelectItem>
              <SelectItem value="closed" className="text-xs">Closed</SelectItem>
            </SelectContent>
          </Select>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-9 rounded-none text-xs">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All categories</SelectItem>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k} className="text-xs">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={planFilter} onValueChange={setPlanFilter}>
            <SelectTrigger className="h-9 rounded-none text-xs">
              <SelectValue placeholder="Plan tier" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All plans</SelectItem>
              <SelectItem value="max" className="text-xs">Max</SelectItem>
              <SelectItem value="pro" className="text-xs">Pro</SelectItem>
              <SelectItem value="basic" className="text-xs">Basic</SelectItem>
              <SelectItem value="trial" className="text-xs">Trial</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isError ? (
          <div className="px-4 py-12 text-center">
            <p className="text-[13px] font-medium text-destructive">Could not load support tickets.</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{error?.message}</p>
          </div>
        ) : isLoading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-14 animate-pulse bg-muted/40" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-[13.5px] font-medium text-foreground">No support tickets match your filters</p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">
              New complaints, bug reports, and feature requests from schools will appear here.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile List */}
            <ul className="divide-y divide-border lg:hidden">
              {filtered.map((t) => {
                const st = STATUS_META[t.status] || STATUS_META.open;
                const pr = PRIORITY_META[t.priority] || PRIORITY_META.normal;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => openTicket(t)}
                      className="w-full text-left px-3.5 py-3 hover:bg-muted/40 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[11.5px] font-semibold text-[#0A52D4] dark:text-[#7AA7FF]">
                            {t.ticket_number}
                          </span>
                          <span className={cn("border px-1.5 py-0.5 text-[10px] font-semibold", st.cls)}>
                            {st.label}
                          </span>
                          <span className={cn("border px-1.5 py-0.5 text-[10px] font-semibold", pr.cls)}>
                            {pr.label}
                          </span>
                        </div>
                        <span className={cn("px-1.5 py-0.5 font-mono text-[9.5px] uppercase", PLAN_BADGE[t.plan_tier || "none"])}>
                          {(t.plan_tier || "none").toUpperCase()}
                        </span>
                      </div>
                      <p className="text-[13px] font-semibold text-foreground line-clamp-1">{t.subject}</p>
                      <p className="text-[11.5px] text-muted-foreground truncate">
                        {t.user_name || t.user_email} ({t.user_role}) {t.school_name ? `· ${t.school_name}` : ""}
                      </p>
                      <p className="font-mono text-[10.5px] text-muted-foreground">
                        {CATEGORY_LABELS[t.category] || t.category} · {formatStamp(t.created_date)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[880px] text-left text-[12.5px]">
                <thead className="border-b border-border bg-muted/50">
                  <tr className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
                    <th className="px-3 py-2.5 font-medium">Ticket</th>
                    <th className="px-3 py-2.5 font-medium">Subject & Category</th>
                    <th className="px-3 py-2.5 font-medium">School & Plan</th>
                    <th className="px-3 py-2.5 font-medium">Submitted By</th>
                    <th className="px-3 py-2.5 font-medium">Priority</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((t) => {
                    const st = STATUS_META[t.status] || STATUS_META.open;
                    const pr = PRIORITY_META[t.priority] || PRIORITY_META.normal;
                    return (
                      <tr
                        key={t.id}
                        onClick={() => openTicket(t)}
                        className="cursor-pointer hover:bg-muted/40 transition-colors"
                      >
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <p className="font-mono text-[12px] font-semibold text-[#0A52D4] dark:text-[#7AA7FF]">
                            {t.ticket_number}
                          </p>
                          <p className="font-mono text-[10.5px] text-muted-foreground mt-0.5">
                            {formatStamp(t.created_date)}
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top max-w-[280px]">
                          <p className="font-semibold text-foreground line-clamp-1">{t.subject}</p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span>{CATEGORY_LABELS[t.category] || t.category}</span>
                            {t.screenshot_url && (
                              <span className="inline-flex items-center gap-0.5 text-[#0A52D4] dark:text-[#7AA7FF]">
                                · <Icon name="attach_file" className="h-3 w-3" /> Attachment
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <p className="font-medium text-foreground truncate max-w-[180px]">
                            {t.school_name || "—"}
                          </p>
                          <span
                            className={cn(
                              "mt-1 inline-block px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.06em]",
                              PLAN_BADGE[t.plan_tier || "none"]
                            )}
                          >
                            {(t.plan_tier || "none").toUpperCase()}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <p className="font-medium text-foreground">{t.user_name || "—"}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {t.user_email} · <span className="capitalize">{t.user_role}</span>
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <span className={cn("border px-2 py-0.5 text-[11px] font-semibold", pr.cls)}>
                            {pr.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <span className={cn("border px-2 py-0.5 text-[11px] font-semibold", st.cls)}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 rounded-none text-[11.5px]"
                            onClick={(e) => {
                              e.stopPropagation();
                              openTicket(t);
                            }}
                          >
                            {t.admin_reply ? "View / Edit" : "Reply"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Ticket Detail & Reply Dialog */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-none p-0 gap-0">
          {selected && (
            <form onSubmit={handleSaveReply}>
              <DialogHeader className="border-b border-border bg-muted/40 px-5 py-4 text-left">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[12px] font-bold text-[#0A52D4] dark:text-[#7AA7FF]">
                    {selected.ticket_number}
                  </span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 font-mono text-[10px] uppercase",
                      PLAN_BADGE[selected.plan_tier || "none"]
                    )}
                  >
                    {(selected.plan_tier || "none").toUpperCase()}
                  </span>
                  <span className="font-mono text-[10.5px] uppercase text-muted-foreground">
                    {CATEGORY_LABELS[selected.category] || selected.category}
                  </span>
                </div>
                <DialogTitle className="text-[17px] font-bold mt-1">
                  {selected.subject}
                </DialogTitle>
              </DialogHeader>

              <div className="p-5 space-y-4">
                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 border border-border bg-muted/30 p-3 text-[12px]">
                  <div>
                    <span className="font-mono text-[10px] uppercase text-muted-foreground block">
                      Submitted By
                    </span>
                    <span className="font-medium text-foreground">
                      {selected.user_name || "—"} ({selected.user_role})
                    </span>
                    <span className="block text-[11px] text-muted-foreground">{selected.user_email}</span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] uppercase text-muted-foreground block">
                      School & Submitted At
                    </span>
                    <span className="font-medium text-foreground">{selected.school_name || "—"}</span>
                    <span className="block font-mono text-[11px] text-muted-foreground">
                      {formatStamp(selected.created_date)}
                    </span>
                  </div>
                  {(selected.page_url || selected.device_info) && (
                    <div className="sm:col-span-2 pt-1.5 border-t border-border/70 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10.5px] text-muted-foreground">
                      {selected.page_url && <span>Page: {selected.page_url}</span>}
                      {selected.device_info && <span>Device: {selected.device_info}</span>}
                    </div>
                  )}
                </div>

                {/* User Message */}
                <div>
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground mb-1.5">
                    User Message
                  </p>
                  <div className="border border-border bg-background p-3.5 text-[13.5px] whitespace-pre-line leading-relaxed">
                    {selected.message}
                  </div>
                </div>

                {/* Screenshot Attachment */}
                {selected.screenshot_url && (
                  <div>
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground mb-1.5">
                      Attached Screenshot
                    </p>
                    <AttachmentPreview fileKey={selected.screenshot_url} />
                  </div>
                )}

                {/* Status & Priority */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                  <div>
                    <label className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground block mb-1.5">
                      Ticket Status
                    </label>
                    <Select value={nextStatus} onValueChange={setNextStatus}>
                      <SelectTrigger className="h-9 rounded-none text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open" className="text-xs">Open</SelectItem>
                        <SelectItem value="in_progress" className="text-xs">In Progress</SelectItem>
                        <SelectItem value="resolved" className="text-xs">Resolved</SelectItem>
                        <SelectItem value="closed" className="text-xs">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground block mb-1.5">
                      Priority
                    </label>
                    <Select value={nextPriority} onValueChange={setNextPriority}>
                      <SelectTrigger className="h-9 rounded-none text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="urgent" className="text-xs">Urgent</SelectItem>
                        <SelectItem value="high" className="text-xs">High</SelectItem>
                        <SelectItem value="normal" className="text-xs">Normal</SelectItem>
                        <SelectItem value="low" className="text-xs">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Admin Reply */}
                <div>
                  <label
                    htmlFor="platform-support-reply"
                    className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground block mb-1.5"
                  >
                    Reply to User (sent via Email, In-App Alert & Push)
                  </label>
                  <textarea
                    id="platform-support-reply"
                    rows={4}
                    maxLength={4000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write your response or resolution details for the user…"
                    className="w-full p-3 border border-border bg-background text-[13.5px] rounded-none focus:outline-none focus:border-[#0A52D4] resize-y"
                  />
                </div>
              </div>

              <DialogFooter className="border-t border-border bg-muted/30 px-5 py-3.5 flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-none h-9 text-xs"
                  onClick={() => setSelected(null)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="rounded-none h-9 text-xs bg-[#0A52D4] hover:bg-[#0844B3] text-white"
                  disabled={saving}
                >
                  {saving ? "Sending…" : "Save & Notify User"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </PlatformPage>
  );
}
