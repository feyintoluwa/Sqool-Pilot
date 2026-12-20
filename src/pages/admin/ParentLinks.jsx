import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import BackLink from "@/components/shared/BackLink";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, KeyRound, Copy, Printer, ExternalLink, Loader2 } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import ParentFeedbackInbox from "@/components/admin/ParentFeedbackInbox";
import ParentInviteModal from "@/components/admin/ParentInviteModal";
import PullToRefresh from "@/components/shared/PullToRefresh";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";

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

// Escape untrusted values before interpolating them into the print window's HTML.
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function linkMethodLabel(link) {
  if (link.link_method === "auto_match") return "Auto-matched";
  if (link.link_method === "invite_code") return "Invite code";
  if (link.link_method === "self_claim" || link.claimed_self) return "Self-claim";
  return "Primary Guardian";
}

export default function ParentLinks() {
  const { school } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const canParentInviteCodes = canUse("parentInviteCodesAutoMatch");
  const [showInviteUpgrade, setShowInviteUpgrade] = useState(false);
  const { user } = useAuth();
  const qc = useQueryClient();

  const [showDialog, setShowDialog] = useState(false);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [quickInviteStudent, setQuickInviteStudent] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "linked" | "unlinked"
  const [visibleLimit, setVisibleLimit] = useState(50);
  const [form, setForm] = useState({ parent_email: "", student_id: "", relationship: "Guardian" });
  const [studentQuery, setStudentQuery] = useState("");
  const [studentListOpen, setStudentListOpen] = useState(false);

  // Bulk / single invite generator state
  const [inviteTargetMode, setInviteTargetMode] = useState("student");
  const [inviteStudentId, setInviteStudentId] = useState("");
  const [inviteClassId, setInviteClassId] = useState("");
  const [generatedInvites, setGeneratedInvites] = useState([]);
  const [generatingInvites, setGeneratingInvites] = useState(false);

  const { data: links = [], isLoading: loadingLinks } = useQuery({
    queryKey: ["parent-links", school?.id],
    queryFn: () => base44.entities.ParentStudentLink.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: students = [], isLoading: loadingStudents } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => base44.entities.Student.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => base44.entities.ClassRoom.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: inviteCodes = [] } = useQuery({
    queryKey: ["parent-invite-codes", school?.id],
    queryFn: () =>
      base44.entities.ParentInviteCode.filter({ school_id: school.id }, "-created_at", 30).catch(() => []),
    enabled: !!school,
  });

  const handleRefresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["parent-links", school?.id] }),
      qc.invalidateQueries({ queryKey: ["students", school?.id] }),
      qc.invalidateQueries({ queryKey: ["parent-invite-codes", school?.id] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: async (data) => {
      if (!school?.id) throw new Error("School not loaded. Please refresh and try again.");
      if (!data.parent_email || !data.student_id) throw new Error("Please fill in all fields.");

      const existing = links.find(
        (l) =>
          l.parent_email?.toLowerCase().trim() === data.parent_email.toLowerCase().trim() &&
          l.student_id === data.student_id
      );
      if (existing) throw new Error("This parent is already linked to this student.");

      const student = students.find((s) => s.id === data.student_id);

      const link = await base44.entities.ParentStudentLink.create({
        school_id: school.id,
        parent_id: data.parent_email.trim().toLowerCase(),
        parent_email: data.parent_email.trim().toLowerCase(),
        student_id: data.student_id,
        student_name: student?.full_name || "",
        relationship: data.relationship,
        status: "approved",
        link_method: "admin",
      });

      try {
        await base44.functions.invoke("claimAppRole", {
          role: "assign_parent",
          email: data.parent_email.trim().toLowerCase(),
          school_id: school.id,
        });
      } catch (_) {}

      return link;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      setShowDialog(false);
      setForm({ parent_email: "", student_id: "", relationship: "Guardian" });
      toast.success("Parent linked to student successfully.");
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = links.find((l) => l.id === id);
      if (!record) throw new Error("Link not found");
      await archiveAndDelete("ParentStudentLink", record, user);

      try {
        await base44.functions.invoke("claimAppRole", {
          role: "sync_parent_links",
          email: record.parent_email,
          school_id: school.id,
        });
      } catch (_) {}
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      toast.success("Link moved to Recycle Bin.");
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ link, action }) => {
      const res = await base44.functions.invoke("reviewParentLink", { link_id: link.id, action });
      const data = res.data || res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      toast.success(
        variables.action === "approve"
          ? "Link approved — the parent can now see this child's records."
          : "Request rejected."
      );
    },
    onError: (e) => toast.error(e.message),
  });

  const handleGenerateInvites = async () => {
    if (!school?.id) return;
    if (inviteTargetMode === "student" && !inviteStudentId) {
      toast.error("Select a student first.");
      return;
    }
    if (inviteTargetMode === "class" && !inviteClassId) {
      toast.error("Select a class first.");
      return;
    }
    setGeneratingInvites(true);
    try {
      const payload = {
        school_id: school.id,
        origin: window.location.origin,
        ...(inviteTargetMode === "student"
          ? { student_id: inviteStudentId }
          : { class_id: inviteClassId }),
      };
      const res = await base44.functions.invoke("generateParentInvite", payload);
      const data = res?.data || res;
      if (data?.error) throw new Error(data.error);
      const list = Array.isArray(data?.invites) ? data.invites : [];
      setGeneratedInvites(list);
      qc.invalidateQueries({ queryKey: ["parent-invite-codes"] });
      toast.success(`Generated ${list.length} parent invite code${list.length !== 1 ? "s" : ""}.`);
    } catch (err) {
      toast.error(err?.message || "Could not generate invite codes.");
    } finally {
      setGeneratingInvites(false);
    }
  };

  const handlePrintSlips = (invitesToPrint) => {
    if (!invitesToPrint?.length) return;
    const schoolName = escapeHtml(school?.name || "Sqool Pilot School");
    const cardsHtml = invitesToPrint
      .map(
        (inv) => `
        <div class="slip">
          <div class="slip-header">${schoolName} — Parent Portal Invite</div>
          <div class="student-name">${escapeHtml(inv.student_name || "Student")}</div>
          <div class="meta">${escapeHtml([inv.class_name, inv.admission_number].filter(Boolean).join(" · "))}</div>
          <div class="code-box">
            <span class="label">INVITE CODE</span>
            <span class="code">${escapeHtml(inv.code)}</span>
          </div>
          <div class="url">Register directly: <strong>${escapeHtml(inv.invite_url)}</strong></div>
          <div class="footer">Single-use code · Valid for 14 days · Sign up or sign in at sqoolpilot.com</div>
        </div>`
      )
      .join("");

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      toast.error("Please allow pop-ups to print invite slips.");
      return;
    }
    win.document.write(`<!DOCTYPE html>
      <html>
        <head>
          <title>Parent Invite Slips — ${schoolName}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 16px; color: #191B23; }
            .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
            .slip { border: 1px dashed #434654; padding: 14px; page-break-inside: avoid; }
            .slip-header { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #0A52D4; margin-bottom: 6px; }
            .student-name { font-size: 15px; font-weight: 700; }
            .meta { font-size: 11px; color: #555; margin-bottom: 10px; }
            .code-box { border: 1px solid #0A52D4; background: #F4F7FC; padding: 8px 10px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
            .code-box .label { font-size: 9px; font-weight: 700; letter-spacing: 0.6px; color: #434654; }
            .code-box .code { font-family: monospace; font-size: 16px; font-weight: 700; letter-spacing: 2px; color: #0A52D4; }
            .url { font-size: 10px; word-break: break-all; margin-bottom: 6px; }
            .footer { font-size: 9px; color: #666; }
            @media print { body { margin: 8mm; } }
          </style>
        </head>
        <body>
          <div class="grid">${cardsHtml}</div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>`);
    win.document.close();
  };

  const classMap = useMemo(() => {
    const map = new Map();
    for (const c of classes) {
      if (c?.id) map.set(c.id, c.name || "");
    }
    return map;
  }, [classes]);

  const activeStudents = useMemo(
    () =>
      students
        .filter((s) => s && s.status !== "deleted" && !s.is_archived)
        .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "")),
    [students]
  );

  // Build student-centric roster matching the Stitch UI
  const roster = useMemo(() => {
    const linksByStudent = new Map();
    for (const l of links) {
      if (!l?.student_id) continue;
      if (!linksByStudent.has(l.student_id)) linksByStudent.set(l.student_id, []);
      linksByStudent.get(l.student_id).push(l);
    }

    return activeStudents.map((student) => {
      const studentLinks = (linksByStudent.get(student.id) || []).filter((l) => l.status !== "rejected");
      const approvedCount = studentLinks.filter((l) => !l.status || l.status === "approved").length;
      const isLinked = studentLinks.length > 0;
      const className = classMap.get(student.class_id) || "";
      return {
        student,
        className,
        links: studentLinks,
        approvedCount,
        isLinked,
      };
    });
  }, [activeStudents, links, classMap]);

  const totalCount = roster.length;
  const linkedCount = useMemo(() => roster.filter((r) => r.isLinked).length, [roster]);
  const unlinkedCount = totalCount - linkedCount;

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((entry) => {
      if (statusFilter === "linked" && !entry.isLinked) return false;
      if (statusFilter === "unlinked" && entry.isLinked) return false;
      if (!q) return true;
      const hay = [
        entry.student.full_name,
        entry.student.admission_number,
        entry.className,
        entry.student.parent_name,
        entry.student.parent_email,
        entry.student.parent_phone,
        entry.student.guardian2_name,
        entry.student.guardian2_email,
        ...entry.links.map((l) => `${l.parent_email || ""} ${l.relationship || ""}`),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [roster, statusFilter, search]);

  const pendingLinks = useMemo(() => links.filter((l) => l.status === "pending"), [links]);
  const activeInviteCodes = useMemo(
    () =>
      inviteCodes.filter(
        (c) => !c.used && (!c.expires_at || new Date(c.expires_at).getTime() > Date.now())
      ),
    [inviteCodes]
  );

  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";

  const openAssignForStudent = (student) => {
    setForm({
      parent_email: student?.parent_email || "",
      student_id: student?.id || "",
      relationship: "Guardian",
    });
    setStudentQuery(student?.full_name || "");
    setStudentListOpen(false);
    setShowDialog(true);
  };

  const modalFilteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return activeStudents.slice(0, 40);
    return activeStudents
      .filter((s) => {
        const cls = classMap.get(s.class_id) || "";
        return `${s.full_name || ""} ${s.admission_number || ""} ${cls}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 40);
  }, [activeStudents, studentQuery, classMap]);

  const selectedModalStudent = useMemo(
    () => activeStudents.find((s) => s.id === form.student_id) || null,
    [activeStudents, form.student_id]
  );

  const isLoading = loadingLinks || loadingStudents;
  const displayedRoster = filteredRoster.slice(0, visibleLimit);

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Administrative Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="hidden lg:flex flex-col min-w-0">
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                {school?.name || "SQOOL PILOT"}
              </span>
              <span className="text-[14px] leading-[20px] font-normal text-white/95 truncate">
                Administration
              </span>
            </div>
            <BackLink
              to="/admin/students"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
            >
              <MatIcon name="arrow_back" style={{ fontSize: "16px" }} />
              <span>Back</span>
            </BackLink>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[12px] leading-[16px] text-white/90 tabular-nums">
              {linkedCount.toLocaleString()} linked · {unlinkedCount.toLocaleString()} unlinked
            </span>
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] lg:text-[32px] leading-[34px] lg:leading-[38px] tracking-[-0.25px] font-bold text-white text-balance"
            >
              Parent–student links
            </h1>
          </div>
        </header>

        <main className="flex-1 flex flex-col gap-3 lg:px-6 lg:pt-4">
          {/* Search, Status Filter & Primary Actions */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] rounded-none focus-within:border-[#0A52D4]">
              <MatIcon
                name="search"
                className="text-[#434654] dark:text-[#C3C6D7] pl-3 shrink-0"
                style={{ fontSize: "20px" }}
              />
              <input
                type="search"
                aria-label="Search students or linked parents"
                placeholder="Search student, ID, or guardian..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleLimit(50);
                }}
                className="w-full bg-transparent border-0 px-2.5 py-2.5 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none focus:ring-0 rounded-none"
              />
            </div>

            <div
              className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
              role="tablist"
              aria-label="Filter by link status"
            >
              {[
                { key: "all", label: `All (${totalCount})` },
                { key: "linked", label: `Linked (${linkedCount})` },
                { key: "unlinked", label: `Unlinked (${unlinkedCount})` },
              ].map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setStatusFilter(tab.key);
                      setVisibleLimit(50);
                    }}
                    className={`py-2 text-center text-[11px] leading-[14px] tracking-[0.6px] font-semibold transition-colors duration-100 rounded-none ${
                      active
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setForm({ parent_email: "", student_id: "", relationship: "Guardian" });
                  setStudentQuery("");
                  setStudentListOpen(false);
                  setShowDialog(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
              >
                <MatIcon name="add_link" style={{ fontSize: "18px" }} />
                <span>Link parent to student</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!canParentInviteCodes) {
                    setShowInviteUpgrade(true);
                    return;
                  }
                  setGeneratedInvites([]);
                  setShowInviteDialog(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 border border-[#0A52D4] bg-white dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#D9E2FF]/35 dark:hover:bg-[#0A52D4]/15 transition-colors duration-100"
              >
                <MatIcon name={canParentInviteCodes ? "vpn_key" : "lock"} style={{ fontSize: "18px" }} />
                <span>Generate invite codes</span>
              </button>
            </div>
          </section>

          {/* Pending Approval Queue */}
          {pendingLinks.length > 0 && (
            <section className="bg-[#FEF3C7]/60 dark:bg-amber-950/30 border-t border-b lg:border border-[#D97706]/50 px-4 lg:px-5 py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MatIcon name="hourglass_top" className="text-[#78350F] dark:text-amber-300" style={{ fontSize: "18px" }} />
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[16px] leading-[22px] font-bold text-[#78350F] dark:text-amber-200"
                  >
                    {pendingLinks.length} link request{pendingLinks.length !== 1 ? "s" : ""} awaiting approval
                  </h2>
                </div>
              </div>
              <p className="text-[12px] leading-[16px] text-[#78350F]/90 dark:text-amber-200/80">
                These parents matched a child via admission number and date of birth. Approve only verified guardians.
              </p>
              <div className="divide-y divide-[#D97706]/30 border border-[#D97706]/40 bg-white dark:bg-[#1D1F27]">
                {pendingLinks.map((link) => (
                  <div
                    key={link.id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                        {getStudentName(link.student_id)}
                      </p>
                      <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] truncate">
                        {link.parent_email} · {link.relationship || "Guardian"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={reviewMutation.isPending}
                        onClick={() => reviewMutation.mutate({ link, action: "approve" })}
                        className="px-3 py-1.5 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={reviewMutation.isPending}
                        onClick={() => reviewMutation.mutate({ link, action: "reject" })}
                        className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE] disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Active Unused Invite Codes */}
          {activeInviteCodes.length > 0 && (
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  style={FONT_HEADLINE}
                  className="text-[16px] leading-[22px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Active invite codes
                </h2>
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                  {activeInviteCodes.length} active
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {activeInviteCodes.slice(0, 6).map((inv) => {
                  const inviteUrl = `${window.location.origin}/parent-register?code=${encodeURIComponent(inv.code)}`;
                  return (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 rounded-none"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                          {inv.student_name || getStudentName(inv.student_id)}
                        </p>
                        <p
                          style={FONT_MONO}
                          className="text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]"
                        >
                          {inv.code}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(inviteUrl);
                          toast.success("Invite link copied");
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[11px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#EDEDF8] rounded-none shrink-0"
                      >
                        <Copy className="h-3 w-3" /> Link
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Student & Linked Parents Roster */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                style={FONT_HEADLINE}
                className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Students &amp; guardians
              </h2>
              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums">
                {filteredRoster.length} shown
              </span>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                Loading student &amp; guardian roster…
              </div>
            ) : displayedRoster.length === 0 ? (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-4 py-8 text-center flex flex-col items-center gap-2">
                <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  No matching students found
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  Try clearing your search or switching the status filter above.
                </p>
              </div>
            ) : (
              <>
                <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {displayedRoster.map(({ student, className, links: studentLinks, isLinked }) => (
                    <li
                      key={student.id}
                      className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] rounded-none flex flex-col"
                    >
                      {/* Student Card Header */}
                      <div className="p-3 bg-[#F3F3FE] dark:bg-[#191B23] flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <Link
                            to={`/admin/students/${student.id}`}
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:text-[#0A52D4] dark:hover:text-[#B4C5FF] truncate"
                          >
                            {student.full_name}
                          </Link>
                          <span
                            style={FONT_MONO}
                            className="text-[13px] leading-[18px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums truncate"
                          >
                            {[student.admission_number || "No ID", className || "Unassigned"].join(" · ")}
                          </span>
                        </div>

                        {isLinked ? (
                          <span className="px-2 py-1 bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none shrink-0">
                            {studentLinks.length} linked
                          </span>
                        ) : (
                          <span className="px-2 py-1 bg-[#FEF3C7] dark:bg-amber-900/40 text-[#78350F] dark:text-amber-200 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none shrink-0">
                            Unlinked
                          </span>
                        )}
                      </div>

                      {/* Linked Guardians List OR Unlinked Action Row */}
                      {isLinked ? (
                        <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-[#C3C6D7] dark:border-[#434654] flex-1">
                          {studentLinks.map((link) => {
                            const matchesPrimary =
                              student.parent_email &&
                              link.parent_email &&
                              student.parent_email.toLowerCase().trim() ===
                                link.parent_email.toLowerCase().trim();
                            const matchesSecondary =
                              student.guardian2_email &&
                              link.parent_email &&
                              student.guardian2_email.toLowerCase().trim() ===
                                link.parent_email.toLowerCase().trim();
                            const displayName = matchesPrimary
                              ? student.parent_name || link.parent_email
                              : matchesSecondary
                              ? student.guardian2_name || link.parent_email
                              : link.parent_email;
                            const contactRight = matchesPrimary
                              ? student.parent_phone || link.parent_email
                              : matchesSecondary
                              ? student.guardian2_phone || link.parent_email
                              : link.parent_email;

                            return (
                              <li
                                key={link.id}
                                className="px-3 py-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="flex flex-col min-w-0 flex-1">
                                  <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                                    {displayName}
                                  </span>
                                  <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                                    {link.relationship || "Guardian"} ·{" "}
                                    {link.status === "pending"
                                      ? "Pending approval"
                                      : linkMethodLabel(link)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    style={FONT_MONO}
                                    className="text-[12px] leading-[18px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums max-w-[140px] sm:max-w-[180px] truncate"
                                    title={contactRight}
                                  >
                                    {contactRight}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Unlink ${displayName}`}
                                    onClick={() => setConfirmDelete(link.id)}
                                    className="p-1 text-[#737686] hover:text-[#BA1A1A] transition-colors rounded-none"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="px-3 py-2.5 border-t border-[#C3C6D7] dark:border-[#434654] flex items-center justify-between gap-2">
                          <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                            No parent or guardian linked
                          </span>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => setQuickInviteStudent(student)}
                              className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] uppercase"
                            >
                              Invite
                            </button>
                            <button
                              type="button"
                              onClick={() => openAssignForStudent(student)}
                              className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:text-[#003CA4]"
                            >
                              Assign guardian
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>

                {filteredRoster.length > visibleLimit && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 50)}
                    className="w-full py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[12px] font-semibold uppercase tracking-[0.5px] text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#EDEDF8] rounded-none"
                  >
                    Load more ({filteredRoster.length - visibleLimit} remaining)
                  </button>
                )}
              </>
            )}
          </section>

          {/* Parent Feedback Inbox */}
          <div className="px-4 lg:px-0">
            <ParentFeedbackInbox schoolId={school?.id} />
          </div>
        </main>

        <ConfirmDeleteDialog
          open={!!confirmDelete}
          onOpenChange={(o) => {
            if (!o) setConfirmDelete(null);
          }}
          onConfirm={() => {
            deleteMutation.mutate(confirmDelete);
            setConfirmDelete(null);
          }}
          loading={deleteMutation.isPending}
        />

        {/* Quick Single-Student Parent Invite Modal */}
        <ParentInviteModal
          open={!!quickInviteStudent}
          onClose={() => setQuickInviteStudent(null)}
          student={quickInviteStudent}
          schoolId={school?.id}
        />

        {/* Link Parent to Student Pop-Up Modal (Stitch Royal Blue Sharp-Edge UI) */}
        {showDialog && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="link-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#191B23]/55"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowDialog(false);
            }}
          >
            <div className="w-full max-w-[400px] bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] rounded-none flex flex-col shadow-none">
              {/* Modal Royal Blue Header */}
              <div className="px-4 py-3 bg-[#0A52D4] text-white flex items-center justify-between gap-3">
                <div className="flex flex-col min-w-0">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white">
                    NEW LINK
                  </span>
                  <h2
                    id="link-modal-title"
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-white truncate"
                  >
                    Link parent to student
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDialog(false)}
                  aria-label="Close pop-up"
                  className="inline-flex items-center justify-center w-9 h-9 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
                >
                  <MatIcon name="close" style={{ fontSize: "20px" }} />
                </button>
              </div>

              {/* Modal Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createMutation.mutate(form);
                }}
                className="p-4 flex flex-col gap-3"
              >
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="guardian-email"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                  >
                    PARENT / GUARDIAN EMAIL
                  </label>
                  <input
                    id="guardian-email"
                    type="email"
                    required
                    placeholder="parent@email.com"
                    value={form.parent_email}
                    onChange={(e) => setForm((f) => ({ ...f, parent_email: e.target.value }))}
                    className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  />
                </div>

                <div className="flex flex-col gap-1 relative">
                  <label
                    htmlFor="link-student-search"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                  >
                    STUDENT
                  </label>
                  <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] focus-within:border-[#0A52D4] rounded-none">
                    <MatIcon
                      name="search"
                      className="text-[#434654] dark:text-[#C3C6D7] pl-2.5 shrink-0"
                      style={{ fontSize: "18px" }}
                    />
                    <input
                      id="link-student-search"
                      type="text"
                      autoComplete="off"
                      placeholder="Search student by name, ID, or class..."
                      value={studentQuery}
                      onFocus={() => setStudentListOpen(true)}
                      onChange={(e) => {
                        setStudentQuery(e.target.value);
                        setStudentListOpen(true);
                        if (form.student_id) {
                          setForm((f) => ({ ...f, student_id: "" }));
                        }
                      }}
                      className="w-full bg-transparent border-0 px-2.5 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:outline-none focus:ring-0 rounded-none"
                    />
                    {(studentQuery || form.student_id) && (
                      <button
                        type="button"
                        aria-label="Clear student"
                        onClick={() => {
                          setStudentQuery("");
                          setForm((f) => ({ ...f, student_id: "" }));
                          setStudentListOpen(true);
                        }}
                        className="px-2 py-1 text-[#737686] hover:text-[#191B23] dark:hover:text-white shrink-0"
                      >
                        <MatIcon name="close" style={{ fontSize: "16px" }} />
                      </button>
                    )}
                  </div>

                  {selectedModalStudent && !studentListOpen && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#0A52D4]/30 bg-[#DBE1FF]/40 dark:bg-[#0A52D4]/15 text-[12px]">
                      <span className="font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate">
                        {selectedModalStudent.full_name}
                      </span>
                      <span
                        style={FONT_MONO}
                        className="text-[11px] text-[#0A52D4] dark:text-[#B4C5FF] shrink-0"
                      >
                        {[selectedModalStudent.admission_number, classMap.get(selectedModalStudent.class_id)]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}

                  {studentListOpen && (
                    <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] max-h-48 overflow-y-auto divide-y divide-[#C3C6D7] dark:divide-[#434654] rounded-none">
                      {modalFilteredStudents.length === 0 ? (
                        <div className="px-3 py-3 text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                          No students match "{studentQuery}".
                        </div>
                      ) : (
                        modalFilteredStudents.map((s) => {
                          const cls = classMap.get(s.class_id) || "";
                          const meta = [s.admission_number, cls].filter(Boolean).join(" · ");
                          const isSelected = form.student_id === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setForm((f) => ({ ...f, student_id: s.id }));
                                setStudentQuery(s.full_name || "");
                                setStudentListOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors rounded-none ${
                                isSelected
                                  ? "bg-[#DBE1FF]/60 dark:bg-[#0A52D4]/25 text-[#003CA4] dark:text-white"
                                  : "hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] text-[#191B23] dark:text-[#E1E2ED]"
                              }`}
                            >
                              <span className="text-[13px] font-semibold truncate">{s.full_name}</span>
                              {meta && (
                                <span
                                  style={FONT_MONO}
                                  className="text-[11px] text-[#434654] dark:text-[#C3C6D7] shrink-0"
                                >
                                  {meta}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="link-relationship-select"
                    className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                  >
                    RELATIONSHIP WITH STUDENT
                  </label>
                  <select
                    id="link-relationship-select"
                    value={form.relationship}
                    onChange={(e) => setForm((f) => ({ ...f, relationship: e.target.value }))}
                    className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none"
                  >
                    <option value="Mother">Mother</option>
                    <option value="Father">Father</option>
                    <option value="Guardian">Legal Guardian</option>
                  </select>
                </div>

                <div className="pt-2 border-t border-[#C3C6D7] dark:border-[#434654] grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDialog(false)}
                    className="inline-flex items-center justify-center px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!form.parent_email || !form.student_id || createMutation.isPending || !school}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-60"
                  >
                    {createMutation.isPending ? "Saving…" : "Save link"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Generate Parent Invite Codes Dialog (Single Student or Bulk Class) */}
        <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-none border-[#C3C6D7] dark:border-[#434654]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#0A52D4]" />
                Generate Parent Invite Codes
              </DialogTitle>
              <DialogDescription className="text-xs">
                Issue single-use, 14-day invite codes &amp; WhatsApp links for instant parent-student linking.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654]">
                <button
                  type="button"
                  onClick={() => {
                    setInviteTargetMode("student");
                    setGeneratedInvites([]);
                  }}
                  className={`py-2 text-xs font-semibold uppercase tracking-wide rounded-none ${
                    inviteTargetMode === "student"
                      ? "bg-[#0A52D4] text-white"
                      : "bg-[#F3F3FE] dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7]"
                  }`}
                >
                  Single Student
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInviteTargetMode("class");
                    setGeneratedInvites([]);
                  }}
                  className={`py-2 text-xs font-semibold uppercase tracking-wide border-l border-[#C3C6D7] dark:border-[#434654] rounded-none ${
                    inviteTargetMode === "class"
                      ? "bg-[#0A52D4] text-white"
                      : "bg-[#F3F3FE] dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7]"
                  }`}
                >
                  Whole Class (Bulk)
                </button>
              </div>

              {inviteTargetMode === "student" ? (
                <div>
                  <Label>Select Student</Label>
                  <Select value={inviteStudentId} onValueChange={setInviteStudentId}>
                    <SelectTrigger className="mt-1.5 rounded-none">
                      <SelectValue placeholder="Choose a student..." />
                    </SelectTrigger>
                    <SelectContent>
                      {activeStudents.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.full_name} {s.admission_number ? `(${s.admission_number})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div>
                  <Label>Select Class</Label>
                  <Select value={inviteClassId} onValueChange={setInviteClassId}>
                    <SelectTrigger className="mt-1.5 rounded-none">
                      <SelectValue placeholder="Choose a class..." />
                    </SelectTrigger>
                    <SelectContent>
                      {classes.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Generates a unique invite code for every active student in the selected class, ready to print as cut-out slips.
                  </p>
                </div>
              )}

              <Button
                type="button"
                onClick={handleGenerateInvites}
                disabled={generatingInvites}
                className="w-full rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
              >
                {generatingInvites ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  "Generate Invite Code(s)"
                )}
              </Button>

              {generatedInvites.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#C3C6D7] dark:border-[#434654]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Generated ({generatedInvites.length})
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-none"
                      onClick={() => handlePrintSlips(generatedInvites)}
                    >
                      <Printer className="h-3.5 w-3.5 mr-1.5" /> Print Invite Slips
                    </Button>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                    {generatedInvites.map((inv) => (
                      <div key={inv.code} className="p-3 flex items-center justify-between gap-2 bg-[#F3F3FE] dark:bg-[#191B23]">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{inv.student_name}</p>
                          <p style={FONT_MONO} className="text-xs font-bold text-[#0A52D4]">
                            {inv.code}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs rounded-none"
                            onClick={() => {
                              navigator.clipboard.writeText(inv.invite_url);
                              toast.success(`Link copied for ${inv.student_name}`);
                            }}
                          >
                            <Copy className="h-3 w-3 mr-1" /> Link
                          </Button>
                          <a
                            href={inv.whatsapp_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 h-7 px-2 bg-[#128C7E] hover:bg-[#075E54] text-white text-xs font-medium rounded-none"
                          >
                            <ExternalLink className="h-3 w-3" /> WhatsApp
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <UpgradeModal
        open={showInviteUpgrade}
        onClose={() => setShowInviteUpgrade(false)}
        featureKey="parentInviteCodesAutoMatch"
        currentPlan={subscription?.current_plan}
      />
    </PullToRefresh>
  );
}